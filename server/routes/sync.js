// Import pipeline: chess.com, lichess, and pasted PGN — per user.
// Games are inserted with ON CONFLICT DO NOTHING on (user_id, id), so re-syncing
// is free and two users may hold the same game id without colliding.
//
// The fetch/parse helpers in ../lib are unchanged; only the storage layer here
// is Postgres + user scoped.
import express from 'express'
import { createHash } from 'node:crypto'
import { query, tx } from '../db/pg.js'
import { requireAuth } from '../lib/auth.js'
import { fail, failFrom, logError, statusOf } from '../lib/http.js'
import { parsePgnGames, ecoFromHeaders, sourceGameId } from '../lib/pgn.js'
import { fetchChesscomGames, fetchChesscomImportPreview } from '../lib/chesscom.js'
import { fetchLichessGames } from '../lib/lichess.js'

const router = express.Router()
router.use(requireAuth)

const MAX_PGN_BYTES = 20 * 1024 * 1024

/**
 * Insert games for one user, returning how many were new and how many were
 * already stored. Dedupe key is (user_id, id).
 */
async function saveGames(userId, games, source, username) {
  let imported = 0
  let skipped = 0
  const importedAt = Date.now()

  await tx(async (client) => {
    for (const g of games) {
      if (!g?.id) {
        skipped++
        continue
      }
      const { rowCount } = await client.query(
        `INSERT INTO games
           (user_id, id, source, url, played_at, white, black, result, user_color,
            user_result, eco, opening_name, moves, time_class, user_rating,
            opponent_rating, imported_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15, $16, $17)
         ON CONFLICT (user_id, id) DO NOTHING`,
        [
          userId,
          g.id,
          g.source ?? source,
          g.url ?? '',
          Number(g.playedAt ?? 0),
          g.white ?? '',
          g.black ?? '',
          g.result ?? '*',
          g.userColor ?? 'white',
          g.userResult ?? 'draw',
          g.eco ?? '',
          g.openingName ?? '',
          JSON.stringify(g.moves ?? []),
          g.timeClass ?? '',
          g.userRating ?? null,
          g.opponentRating ?? null,
          importedAt,
        ],
      )
      if (Number(rowCount) > 0) imported++
      else skipped++
    }

    await client.query(
      'INSERT INTO imports (user_id, source, username, games, imported_at) VALUES ($1, $2, $3, $4, $5)',
      [userId, source, username, imported, importedAt],
    )
  })

  return { imported, skipped }
}

// POST / -> pull games from a site and store them.
router.post('/', async (req, res) => {
  try {
    const { source, username } = req.body ?? {}
    const months = Number(req.body?.months ?? 3)
    const max = Number(req.body?.max ?? 100)

    if (source !== 'chess.com' && source !== 'lichess') {
      return fail(res, 400, "source must be 'chess.com' or 'lichess'", 'invalid_request')
    }
    const user = String(username ?? '').trim()
    if (!user) return fail(res, 400, 'username is required', 'invalid_request')

    const games =
      source === 'chess.com'
        ? await fetchChesscomGames(user, { months: Number.isFinite(months) ? months : 3 })
        : await fetchLichessGames(user, { max: Number.isFinite(max) ? max : 100 })

    const { imported, skipped } = await saveGames(
      req.userId,
      games,
      source,
      user.toLowerCase(),
    )
    res.json({ ok: true, imported, skipped, source, username: user })
  } catch (err) {
    const status = statusOf(err, 502)
    res.status(status).json({ error: String(err?.message ?? err), code: 'import_failed' })
  }
})

// GET / -> recent import history for this user.
router.get('/', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT source, username, games, imported_at
         FROM imports WHERE user_id = $1 ORDER BY imported_at DESC LIMIT 50`,
      [req.userId],
    )
    res.json({
      syncs: rows.map((r) => ({
        source: r.source,
        username: r.username,
        games: Number(r.games),
        importedAt: Number(r.imported_at),
      })),
    })
  } catch (err) {
    failFrom(res, err)
  }
})

// GET /preview?source=chess.com&username=erik&months=12
// "How much can I import?" — archive list for chess.com, nothing to probe on lichess.
router.get('/preview', async (req, res) => {
  try {
    const source = String(req.query.source ?? '')
    const username = String(req.query.username ?? '')
    const months = Number(req.query.months ?? 12)
    if (source !== 'chess.com') {
      return fail(res, 400, 'preview is only available for chess.com', 'invalid_request')
    }
    const preview = await fetchChesscomImportPreview(username, {
      months: Number.isFinite(months) ? months : 12,
    })
    res.json(preview)
  } catch (err) {
    res.status(statusOf(err, 502)).json({ error: String(err?.message ?? err), code: 'import_failed' })
  }
})

// POST /pgn -> universal fallback: a pasted (multi)game PGN file.
router.post('/pgn', async (req, res) => {
  try {
    const pgn = String(req.body?.pgn ?? '')
    const username = String(req.body?.username ?? '').trim()
    const source = req.body?.source === 'chess.com' ? 'chess.com' : 'lichess'

    if (!pgn.trim()) return fail(res, 400, 'pgn is required', 'invalid_request')
    if (Buffer.byteLength(pgn) > MAX_PGN_BYTES) {
      return fail(res, 413, 'pgn too large (max 20 MB)', 'too_large')
    }

    const parsed = parsePgnGames(pgn)
    if (parsed.length === 0) {
      return fail(res, 400, 'no usable games found in that PGN', 'invalid_pgn')
    }

    const user = username.toLowerCase()
    const games = []
    let notYours = 0
    let unusable = 0

    for (const game of parsed) {
      const white = String(game.headers.White ?? '').trim()
      const black = String(game.headers.Black ?? '').trim()
      if (!white || !black) {
        unusable++
        continue
      }

      // Empty username = neutral import: assume the white side's perspective.
      const userColor = !user
        ? 'white'
        : white.toLowerCase() === user
          ? 'white'
          : black.toLowerCase() === user
            ? 'black'
            : null
      if (!userColor) {
        notYours++
        continue
      }

      const { eco, openingName } = ecoFromHeaders(game.headers)
      const userResult =
        game.result === '1/2-1/2'
          ? 'draw'
          : game.result === '1-0'
            ? userColor === 'white'
              ? 'win'
              : 'loss'
            : userColor === 'black'
              ? 'win'
              : 'loss'

      const url = String(game.headers.Link ?? game.headers.Site ?? '')
      const hash = createHash('sha1')
        .update(`${white}|${black}|${game.result}|${game.movesSan.join(' ')}`)
        .digest('hex')
        .slice(0, 16)

      games.push({
        id: url ? sourceGameId(source, url) : `pgn:${hash}`,
        source,
        url,
        playedAt: playedAtFromHeaders(game.headers),
        white,
        black,
        result: game.result,
        userColor,
        userResult,
        eco,
        openingName,
        moves: game.movesSan,
        timeClass: timeClassFromHeaders(game.headers),
        userRating: numOrNull(userColor === 'white' ? game.headers.WhiteElo : game.headers.BlackElo),
        opponentRating: numOrNull(userColor === 'white' ? game.headers.BlackElo : game.headers.WhiteElo),
      })
    }

    const { imported, skipped } = await saveGames(
      req.userId,
      games,
      'pgn',
      username || 'anonymous',
    )
    res.json({
      ok: true,
      imported,
      skipped: skipped + notYours + unusable,
      parsed: parsed.length,
      notYours,
    })
  } catch (err) {
    logError('[sync] pgn import failed', err?.message ?? err)
    failFrom(res, err)
  }
})

const numOrNull = (v) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
}

/** `[UTCDate "2023.06.01"] [UTCTime "20:24:13"]` or `[Date "2023.06.01"]` */
function playedAtFromHeaders(h) {
  const date = h.UTCDate ?? h.Date ?? ''
  const m = /^(\d{4})[.\-/](\d{2})[.\-/](\d{2})$/.exec(String(date).trim())
  if (!m) return Date.now()
  const time = /^(\d{2}):(\d{2}):(\d{2})$/.exec(String(h.UTCTime ?? '').trim())
  const ts = Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(time?.[1] ?? 0),
    Number(time?.[2] ?? 0),
    Number(time?.[3] ?? 0),
  )
  return Number.isFinite(ts) ? ts : Date.now()
}

function timeClassFromHeaders(h) {
  const tc = String(h.TimeControl ?? '').trim()
  const m = /^(\d+)(?:\+(\d+))?$/.exec(tc)
  if (!m) return tc ? 'correspondence' : ''
  const base = Number(m[1])
  const inc = Number(m[2] ?? 0)
  const estimate = base + inc * 40
  if (estimate < 180) return 'bullet'
  if (estimate < 600) return 'blitz'
  if (estimate < 1800) return 'rapid'
  return 'classical'
}

export default router
