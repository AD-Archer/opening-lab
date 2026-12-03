// "Please add this opening" — a submission queue for users, a demand report for
// admins.
//
//   POST /requests               auth required — submit one
//   GET  /requests/mine          auth required — your submissions, newest first
//   GET  /requests               admin only    — the whole queue, `?status=` filter
//   PUT  /requests/:id           admin only    — set status / admin note
//   GET  /requests/demand        admin only    — which un-prepped openings get played
//   PUT  /requests/demand/:eco/accept  admin only — mark every request for an ECO planned
//   GET  /requests/groups        admin only    — pending + accepted, one row per opening
//   PATCH /requests/bulk         admin only    — one action over a list of request ids
//   PATCH /requests/by-eco       admin only    — one action over every request for an ECO
//
// The owner's email is snapshotted onto the request so the queue still reads
// correctly if an account is later deleted.
//
// Demand and groups are aggregate only. They deliberately never return a user
// id, email or per-person game count: the admin sees "9 games across 3
// people", not who.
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

/** Bulk action verbs the admin UI speaks, mapped to the status each one sets. */
const ACTION_STATUS = {
  accept: 'accepted',
  decline: 'declined',
  ship: 'shipped',
  reset: 'pending',
}

/** One cap per bulk call: big enough for a real queue, small enough to stay one cheap statement. */
const MAX_BULK_IDS = 500

/**
 * Shared by both bulk routes so they can never disagree about what an action
 * means. Returns the target status, or answers 400 itself and returns null.
 */
function statusForAction(res, action) {
  if (typeof action === 'string' && Object.hasOwn(ACTION_STATUS, action)) {
    return ACTION_STATUS[action]
  }
  fail(res, 400, 'action must be accept, decline, ship or reset', 'invalid_request')
  return null
}

/**
 * Absent key leaves the note alone (null → COALESCE keeps it); present, even as
 * '', overwrites, so an admin can clear a note on purpose.
 */
const noteParam = (body) =>
  body?.adminNote === undefined ? null : String(body.adminNote ?? '').slice(0, 2000)

/** COLUMNS, table-qualified, for the one statement that joins another CTE. */
const QUALIFIED_COLUMNS = COLUMNS.split(', ')
  .map((c) => `o.${c}`)
  .join(', ')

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
         admin_note = COALESCE($2, admin_note),
         updated_at = now()
       WHERE eco = $1 AND status = 'pending'
       RETURNING ${COLUMNS}`,
      [eco, note],
    )

    res.json({ ok: true, eco, accepted: rows.length, requests: rows.map(rowToRequest) })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * The grouped triage queue: one row per opening, so the admin acts on "three
 * people asked for the Caro-Kann" once instead of three times.
 *
 * Grouping key: `eco` when the requester gave one, otherwise the lowercased,
 * trimmed opening name, so free-text requests still collapse together.
 *
 * Semantics:
 *   - A group exists only if it has at least one pending or accepted row. Once
 *     everything in it is shipped or declined it leaves the queue; that is the
 *     point of the queue.
 *   - count, distinctUsers, firstRequestedAt, lastRequestedAt, avgWinRate,
 *     openingName and side all describe the actionable (pending + accepted)
 *     rows, i.e. what an admin would be acting on.
 *   - requestIds is those same rows' ids, complete and never truncated, oldest
 *     first (created_at, then id), so the client can bulk-act on a whole group
 *     without a second query.
 *   - statuses counts all four statuses across every request sharing the key,
 *     history included, so the UI can print "3 pending, 1 accepted, 2 shipped".
 *   - openingName is the most common spelling of the group's name, ties going
 *     to the most recently requested. side is the most common side, white on a
 *     tie.
 *   - totalGames sums each distinct requester's own games in the ECO, so one
 *     game is never counted twice for one user. 0 for name-keyed groups: with
 *     no ECO there is nothing to join the games table on.
 *   - avgWinRate is a whole percent, null when nobody supplied one.
 *
 * Aggregate only: no user id, email or per-person game count leaves this route.
 * Sorted by count desc, then newest request, then key; capped at 200 groups.
 */
router.get('/groups', requireAdmin, async (_req, res) => {
  try {
    const { rows } = await query(
      `WITH keyed AS (
         SELECT id, user_id, opening, eco, side, win_rate, status, created_at,
                CASE WHEN eco <> '' THEN eco ELSE lower(trim(opening)) END AS gkey
           FROM opening_requests
       ),
       live AS (
         SELECT * FROM keyed WHERE status IN ('pending', 'accepted')
       ),
       agg AS (
         SELECT gkey,
                MAX(eco)                              AS eco,
                COUNT(*)::int                         AS count,
                COUNT(DISTINCT user_id)::int          AS distinct_users,
                ROUND(AVG(win_rate))::int             AS avg_win_rate,
                MIN(created_at)                       AS first_at,
                MAX(created_at)                       AS last_at,
                array_agg(id ORDER BY created_at, id) AS request_ids
           FROM live
          GROUP BY gkey
       ),
       hist AS (
         SELECT k.gkey,
                (COUNT(*) FILTER (WHERE k.status = 'pending'))::int  AS pending,
                (COUNT(*) FILTER (WHERE k.status = 'accepted'))::int AS accepted,
                (COUNT(*) FILTER (WHERE k.status = 'declined'))::int AS declined,
                (COUNT(*) FILTER (WHERE k.status = 'shipped'))::int  AS shipped
           FROM keyed k
          WHERE k.gkey IN (SELECT gkey FROM agg)
          GROUP BY k.gkey
       ),
       name_pick AS (
         SELECT gkey, opening,
                ROW_NUMBER() OVER (
                  PARTITION BY gkey
                  ORDER BY COUNT(*) DESC, MAX(created_at) DESC, opening ASC
                ) AS rn
           FROM live
          GROUP BY gkey, opening
       ),
       side_pick AS (
         SELECT gkey, side,
                ROW_NUMBER() OVER (
                  PARTITION BY gkey
                  ORDER BY COUNT(*) DESC, (side = 'white') DESC
                ) AS rn
           FROM live
          GROUP BY gkey, side
       ),
       per_user AS (
         SELECT a.gkey, a.user_id, COUNT(DISTINCT g.id)::int AS games
           FROM (SELECT DISTINCT gkey, user_id, eco FROM live) a
           LEFT JOIN games g
             ON a.eco <> ''
            AND g.user_id = a.user_id
            AND upper(trim(g.eco)) = a.gkey
          GROUP BY a.gkey, a.user_id
       ),
       games_by_group AS (
         SELECT gkey, SUM(games)::int AS total_games FROM per_user GROUP BY gkey
       )
       SELECT agg.gkey AS key, agg.eco, agg.count, agg.distinct_users, agg.avg_win_rate,
              agg.first_at, agg.last_at, agg.request_ids,
              hist.pending, hist.accepted, hist.declined, hist.shipped,
              np.opening AS opening_name, sp.side,
              COALESCE(gg.total_games, 0) AS total_games
         FROM agg
         JOIN hist ON hist.gkey = agg.gkey
         JOIN name_pick np ON np.gkey = agg.gkey AND np.rn = 1
         JOIN side_pick sp ON sp.gkey = agg.gkey AND sp.rn = 1
         LEFT JOIN games_by_group gg ON gg.gkey = agg.gkey
        ORDER BY agg.count DESC, agg.last_at DESC, agg.gkey ASC
        LIMIT 200`,
    )

    res.json({
      groups: rows.map((r) => ({
        key: r.key,
        eco: r.eco ?? '',
        openingName: r.opening_name ?? '',
        side: r.side === 'black' ? 'black' : 'white',
        count: Number(r.count),
        distinctUsers: Number(r.distinct_users),
        totalGames: Number(r.total_games ?? 0),
        avgWinRate: r.avg_win_rate === null ? null : Number(r.avg_win_rate),
        statuses: {
          pending: Number(r.pending),
          accepted: Number(r.accepted),
          declined: Number(r.declined),
          shipped: Number(r.shipped),
        },
        firstRequestedAt: r.first_at,
        lastRequestedAt: r.last_at,
        requestIds: (r.request_ids ?? []).map(Number),
      })),
    })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * One action over a list of request ids, all or nothing (one transaction).
 * Ids that match no row are not an error — a request may have been removed
 * since the admin loaded the page — but they are reported in `skipped` so the
 * UI can say so instead of pretending.
 */
router.patch('/bulk', requireAdmin, async (req, res) => {
  try {
    const ids = req.body?.ids
    if (!Array.isArray(ids) || ids.length === 0) {
      return fail(res, 400, 'ids must be an array of request ids', 'invalid_request')
    }
    if (ids.length > MAX_BULK_IDS) {
      return fail(res, 400, `send at most ${MAX_BULK_IDS} ids per call`, 'too_many_ids')
    }
    // Safe-integer, not just integer: 1e300 passes Number.isInteger and would
    // blow up the bigint cast as a 500 instead of a clean 400.
    if (!ids.every((n) => Number.isSafeInteger(n) && n > 0)) {
      return fail(res, 400, 'every id must be a whole number', 'invalid_request')
    }
    const status = statusForAction(res, req.body?.action)
    if (!status) return

    const unique = [...new Set(ids)]
    const note = noteParam(req.body)

    const rows = await tx(async (client) => {
      const out = await client.query(
        `WITH upd AS (
           UPDATE opening_requests SET
             status     = $2,
             admin_note = COALESCE($3, admin_note),
             updated_at = now()
           WHERE id = ANY($1::bigint[])
           RETURNING ${COLUMNS}
         )
         SELECT * FROM upd ORDER BY created_at DESC, id DESC`,
        [unique, status, note],
      )
      return out.rows
    })

    res.json({
      updated: rows.length,
      skipped: unique.length - rows.length,
      requests: rows.map(rowToRequest),
    })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * One action over every request for an ECO — "clear out the three people who
 * asked for the same opening". `onlyPending` defaults on, so re-running the call
 * can never clobber a request already accepted, shipped or declined; only a
 * literal `false` opens that up. `skipped` is what the filter left alone, so the
 * response says exactly what changed and what did not.
 */
router.patch('/by-eco', requireAdmin, async (req, res) => {
  try {
    const eco = String(req.body?.eco ?? '').trim().toUpperCase()
    if (!eco) return fail(res, 400, 'an ECO code is required', 'invalid_request')
    if (eco.length > 16) return fail(res, 400, 'that ECO code is too long', 'invalid_request')
    const status = statusForAction(res, req.body?.action)
    if (!status) return

    const onlyPending = req.body?.onlyPending !== false
    const note = noteParam(req.body)

    // Counting happens in the same statement as the write, so `updated` and
    // `skipped` describe one snapshot, not two racing queries.
    const result = await tx(async (client) => {
      const out = await client.query(
        `WITH target AS (
           SELECT id, status FROM opening_requests WHERE eco = $1
         ),
         upd AS (
           UPDATE opening_requests o SET
             status     = $2,
             admin_note = COALESCE($3, o.admin_note),
             updated_at = now()
           FROM target t
           WHERE o.id = t.id
             AND (NOT $4::boolean OR t.status = 'pending')
           RETURNING ${QUALIFIED_COLUMNS}
         )
         SELECT (SELECT COUNT(*) FROM upd)    AS updated,
                (SELECT COUNT(*) FROM target) AS matched,
                (SELECT COALESCE(json_agg(to_jsonb(u) ORDER BY u.created_at DESC, u.id DESC), '[]'::json)
                   FROM upd u)                AS requests`,
        [eco, status, note, onlyPending],
      )
      return out.rows[0]
    })

    const updated = Number(result?.updated ?? 0)
    const matched = Number(result?.matched ?? 0)
    res.json({
      updated,
      skipped: matched - updated,
      eco,
      requests: (result?.requests ?? []).map(rowToRequest),
    })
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
