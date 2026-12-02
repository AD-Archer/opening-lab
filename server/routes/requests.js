// "Please add this opening" — a submission queue for users, a demand report for
// admins.
//
//   POST /requests               auth required — submit one
//   GET  /requests/mine          auth required — your submissions, newest first
//   GET  /requests               admin only    — the whole queue, `?status=` filter
//   PUT  /requests/:id           admin only    — set status / admin note
//   GET  /requests/demand        admin only    — which un-prepped openings get played
//   PUT  /requests/demand/:eco/accept  admin only — mark every request for an ECO planned
//
// The owner's email is snapshotted onto the request so the queue still reads
// correctly if an account is later deleted.
//
// Demand is aggregate only. It deliberately never returns a user id, email or
// per-person game count: the admin sees "9 games across 3 people", not who.
import express from 'express'
import { query, tx } from '../db/pg.js'
import { requireAdmin, requireAuth } from '../lib/auth.js'
import { fail, failFrom } from '../lib/http.js'

const router = express.Router()

const STATUSES = new Set(['pending', 'accepted', 'declined', 'shipped'])

const rowToRequest = (r) => ({
  id: Number(r.id),
  email: r.email,
  opening: r.opening,
  eco: r.eco ?? '',
  side: r.side,
  reason: r.reason,
  gameCount: Number(r.game_count ?? 0),
  winRate: r.win_rate === null || r.win_rate === undefined ? null : Number(r.win_rate),
  status: r.status,
  adminNote: r.admin_note,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

const COLUMNS =
  'id, email, opening, eco, side, reason, game_count, win_rate, status, admin_note, created_at, updated_at'

/** Postgres unique-violation on our pending-per-ECO index. */
const isDuplicatePending = (err) =>
  err?.code === '23505' && String(err?.constraint ?? '').includes('uq_requests_pending_eco')

/* ------------------------------------------------------------- user routes */

router.post('/', requireAuth, async (req, res) => {
  try {
    const opening = String(req.body?.opening ?? '').trim().slice(0, 160)
    const side = req.body?.side === 'black' ? 'black' : 'white'
    const reason = String(req.body?.reason ?? '').trim().slice(0, 2000)
    const eco = String(req.body?.eco ?? '').trim().toUpperCase().slice(0, 8)

    // Optional evidence, sent by the Insights request panel. Clamped, never
    // trusted: a win rate outside 0..100 or a negative game count is nonsense.
    const rawCount = Number(req.body?.gameCount ?? 0)
    const gameCount = Number.isFinite(rawCount) ? Math.min(Math.max(Math.trunc(rawCount), 0), 1_000_000) : 0
    const rawRate = req.body?.winRate
    const winRate =
      rawRate === null || rawRate === undefined || rawRate === '' || !Number.isFinite(Number(rawRate))
        ? null
        : Math.min(Math.max(Math.round(Number(rawRate)), 0), 100)

    if (opening.length < 2) {
      return fail(res, 400, 'tell us which opening you want', 'invalid_request')
    }

    // Duplicate guard: one open request per opening per person. Checked before
    // the rate limit so the honest message wins.
    if (eco) {
      const dupe = await query(
        `SELECT 1 FROM opening_requests
          WHERE user_id = $1 AND eco = $2 AND status = 'pending'
          LIMIT 1`,
        [req.userId, eco],
      )
      if (dupe.rows.length > 0) {
        return fail(
          res,
          409,
          `you already have an open request for ${eco}. It is in the queue — no need to send it twice.`,
          'duplicate_request',
        )
      }
    }

    const { rows } = await query(
      `SELECT COUNT(*)::int AS n FROM opening_requests
        WHERE user_id = $1 AND status = 'pending' AND created_at > now() - interval '1 day'`,
      [req.userId],
    )
    if ((rows[0]?.n ?? 0) >= 20) {
      return fail(res, 429, 'you already have plenty of requests pending', 'rate_limited')
    }

    const inserted = await tx(async (client) => {
      const { rows: userRows } = await client.query('SELECT email FROM users WHERE id = $1', [
        req.userId,
      ])
      const email = userRows[0]?.email ?? ''
      const out = await client.query(
        `INSERT INTO opening_requests (user_id, email, opening, eco, side, reason, game_count, win_rate)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING ${COLUMNS}`,
        [req.userId, email, opening, eco, side, reason, gameCount, winRate],
      )
      return out.rows[0]
    })

    res.status(201).json({ request: rowToRequest(inserted) })
  } catch (err) {
    if (isDuplicatePending(err)) {
      return fail(
        res,
        409,
        'you already have an open request for that opening. No need to send it twice.',
        'duplicate_request',
      )
    }
    failFrom(res, err)
  }
})

router.get('/mine', requireAuth, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT ${COLUMNS} FROM opening_requests
        WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.userId],
    )
    res.json({ requests: rows.map(rowToRequest) })
  } catch (err) {
    failFrom(res, err)
  }
})

/* ------------------------------------------------------------ admin routes */

/**
 * Demand across all users.
 *
 * `?prepEcos=C50,C45` — optional, comma-separated. The opening library lives in
 * the frontend bundle, so the server cannot know which ECO codes have a prep
 * repertoire. The client computes that set locally (from OPENINGS) and passes
 * it in; we use it only to exclude in-book openings from `unrequestedHeavy`.
 * Omit it and every requested ECO is still reported.
 *
 * Returns:
 *   demand[]           requested openings, aggregated across every user
 *   unrequestedHeavy[] top ECO codes played by users with no request and no prep
 *
 * `totalGames` is the sum over each distinct requester of that person's games in
 * the ECO, so a game is never counted twice for one user.
 */
router.get('/demand', requireAdmin, async (req, res) => {
  try {
    const prepEcos = String(req.query.prepEcos ?? '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s.length > 0 && s.length <= 8)
      .slice(0, 400)

    // One row per (eco, user) with that user's own game count in the ECO, then
    // summed in SQL. The join is on the *requester's* games, so a request with
    // no imported games still appears with totalGames 0.
    const demandRows = await query(
      `WITH per_user AS (
         SELECT r.eco,
                r.user_id,
                COUNT(DISTINCT g.id)::int AS games
           FROM opening_requests r
           LEFT JOIN games g
             ON g.user_id = r.user_id
            AND upper(trim(g.eco)) = r.eco
          WHERE r.eco <> ''
          GROUP BY r.eco, r.user_id
       )
       SELECT r.eco,
              (array_agg(r.opening ORDER BY r.created_at DESC))[1] AS opening_name,
              COUNT(*)::int                                          AS request_count,
              COUNT(DISTINCT r.user_id)::int                         AS distinct_users,
              COALESCE(MAX(pu.games), 0)::int                        AS max_user_games,
              COALESCE(SUM(pu.games), 0)::int                        AS total_games,
              ROUND(AVG(r.win_rate)::numeric, 0)::int                AS avg_win_rate
         FROM opening_requests r
         LEFT JOIN per_user pu ON pu.eco = r.eco AND pu.user_id = r.user_id
        WHERE r.eco <> ''
        GROUP BY r.eco
        ORDER BY total_games DESC, request_count DESC, r.eco ASC
        LIMIT 100`,
    )

    // Played a lot, never requested. Excludes anything already requested and
    // anything the client says it has a repertoire for.
    const heavyRows = await query(
      `SELECT upper(trim(g.eco)) AS eco,
              (array_agg(g.opening_name ORDER BY g.played_at DESC))[1] AS opening_name,
              COUNT(*)::int  AS games,
              COUNT(DISTINCT g.user_id)::int AS players
         FROM games g
        WHERE trim(g.eco) <> ''
          AND NOT EXISTS (
                SELECT 1 FROM opening_requests r
                 WHERE upper(trim(g.eco)) = r.eco
              )
        GROUP BY upper(trim(g.eco))
        ORDER BY games DESC
        LIMIT 10`,
    )

    const prep = new Set(prepEcos)

    res.json({
      demand: demandRows.rows.map((r) => ({
        eco: r.eco,
        openingName: r.opening_name ?? '',
        requestCount: Number(r.request_count ?? 0),
        distinctUsers: Number(r.distinct_users ?? 0),
        totalGames: Number(r.total_games ?? 0),
        avgWinRate: r.avg_win_rate === null ? null : Number(r.avg_win_rate),
      })),
      unrequestedHeavy: heavyRows.rows
        .filter((r) => !prep.has(r.eco))
        .map((r) => ({
          eco: r.eco,
          openingName: r.opening_name ?? '',
          games: Number(r.games ?? 0),
          players: Number(r.players ?? 0),
        })),
      prepEcosSupplied: prep.size,
    })
  } catch (err) {
    failFrom(res, err)
  }
})

/** Mark every pending request for one ECO as planned (accepted), in one call. */
router.put('/demand/:eco/accept', requireAdmin, async (req, res) => {
  try {
    const eco = String(req.params.eco ?? '').trim().toUpperCase().slice(0, 8)
    if (!eco) return fail(res, 400, 'an ECO code is required', 'invalid_request')

    const note =
      req.body?.adminNote === undefined ? null : String(req.body.adminNote ?? '').slice(0, 2000)

    const { rows } = await query(
      `UPDATE opening_requests SET
         status     = 'accepted',
         admin_note = COALESCE($3, admin_note),
         updated_at = now()
       WHERE eco = $1 AND status = 'pending'
       RETURNING ${COLUMNS}`,
      [eco, null, note],
    )

    res.json({ ok: true, eco, accepted: rows.length, requests: rows.map(rowToRequest) })
  } catch (err) {
    failFrom(res, err)
  }
})

router.get('/', requireAdmin, async (req, res) => {
  try {
    const status = String(req.query.status ?? '').trim()
    if (status && !STATUSES.has(status)) {
      return fail(res, 400, 'unknown status filter', 'invalid_request')
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500)
    const { rows } = status
      ? await query(
          `SELECT ${COLUMNS} FROM opening_requests
            WHERE status = $1 ORDER BY created_at DESC LIMIT $2`,
          [status, limit],
        )
      : await query(
          `SELECT ${COLUMNS} FROM opening_requests ORDER BY created_at DESC LIMIT $1`,
          [limit],
        )

    res.json({ requests: rows.map(rowToRequest) })
  } catch (err) {
    failFrom(res, err)
  }
})

router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isFinite(id) || id <= 0) {
      return fail(res, 400, 'a numeric request id is required', 'invalid_request')
    }

    const hasStatus = req.body?.status !== undefined
    const hasNote = req.body?.adminNote !== undefined
    if (!hasStatus && !hasNote) {
      return fail(res, 400, 'nothing to update', 'invalid_request')
    }

    const status = hasStatus ? String(req.body.status).trim() : null
    if (hasStatus && !STATUSES.has(status)) {
      return fail(res, 400, 'status must be pending, accepted, declined or shipped', 'invalid_request')
    }
    const note = hasNote ? String(req.body.adminNote ?? '').slice(0, 2000) : null

    const { rows } = await query(
      `UPDATE opening_requests SET
         status     = COALESCE($2, status),
         admin_note = COALESCE($3, admin_note),
         updated_at = now()
       WHERE id = $1
       RETURNING ${COLUMNS}`,
      [id, status, note],
    )
    if (!rows[0]) return fail(res, 404, 'request not found', 'not_found')
    res.json({ request: rowToRequest(rows[0]) })
  } catch (err) {
    failFrom(res, err)
  }
})

export default router
