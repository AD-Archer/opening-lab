// lichess game export client.
//
// Per RESEARCH.md §3:
//   - `Accept: application/x-ndjson` is what makes the response NDJSON.
//   - `pgnInJson=true` only works together with that Accept header.
//   - `opening=true` is required or there is no ECO/opening data at all.
//   - The body is genuinely streamed line by line: never `await res.json()`.
import { parsePgnGames, ecoFromHeaders, sourceGameId } from './pgn.js'

const BASE = 'https://lichess.org/api'
const UA = 'opening-lab/0.1 (self-hosted chess opening trainer)'

const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function normalizeUser(username) {
  const user = String(username ?? '').trim().toLowerCase()
  if (!user) throw new Error('lichess username is required')
  return user
}

/**
 * Read a fetch Response body as NDJSON, yielding one parsed object per line.
 * A trailing partial line (no newline yet) is held until the stream ends.
 */
async function* readNdjson(res) {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true })
    let nl
    while ((nl = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line) continue
      try {
        yield JSON.parse(line)
      } catch {
        /* tolerate a corrupt line rather than abort the stream */
      }
    }
  }
  buffer += decoder.decode()
  const tail = buffer.trim()
  if (tail) {
    try {
      yield JSON.parse(tail)
    } catch {
      /* trailing partial line */
    }
  }
}

function userResultOf(game, userColor) {
  if (!game.winner) return 'draw'
  return game.winner === userColor ? 'win' : 'loss'
}

/**
 * Normalise one lichess NDJSON game. Returns null for anything unusable.
 * `opening.eco`/`opening.name` win; PGN headers are the fallback.
 */
function normalizeGame(raw, user) {
  if (!raw || raw.variant !== 'standard') return null
  if (raw.status === 'noStart' || raw.status === 'aborted') return null

  const white = String(raw.players?.white?.user?.name ?? '').trim()
  const black = String(raw.players?.black?.user?.name ?? '').trim()
  if (!white || !black) return null // bot / anonymous game

  const userColor =
    white.toLowerCase() === user ? 'white' : black.toLowerCase() === user ? 'black' : null
  if (!userColor) return null

  // Prefer the parsed PGN for canonical SAN; the JSON `moves` string is SAN-ish
  // already but PGN gives us the headers for free.
  const parsed = raw.pgn ? parsePgnGames(raw.pgn)[0] : null
  let moves = parsed?.movesSan ?? []
  if (moves.length === 0 && typeof raw.moves === 'string') {
    // Fall back to the JSON move string. The placeholder result is only there so
    // parsePgnGames has a finished game to walk; the real result is derived
    // from `winner` below.
    moves = parsePgnGames(`[Result "1/2-1/2"]\n\n${raw.moves} 1/2-1/2`)[0]?.movesSan ?? []
  }
  if (moves.length === 0) return null

  const fromHeaders = ecoFromHeaders(parsed?.headers ?? {})
  const eco = String(raw.opening?.eco ?? fromHeaders.eco ?? '').toUpperCase()
  const openingName = String(raw.opening?.name ?? fromHeaders.openingName ?? '').trim()

  const result =
    raw.winner === 'white' ? '1-0' : raw.winner === 'black' ? '0-1' : '1/2-1/2'
  const url = `https://lichess.org/${raw.id}`
  const id = sourceGameId('lichess', raw.id)

  return {
    id,
    source: 'lichess',
    url,
    playedAt: Number(raw.createdAt ?? 0),
    white,
    black,
    result,
    userColor,
    userResult: userResultOf(raw, userColor),
    eco,
    openingName,
    moves,
    timeClass: String(raw.speed ?? raw.perf ?? ''),
    userRating: numOrNull(raw.players?.[userColor]?.rating),
    opponentRating: numOrNull(raw.players?.[userColor === 'white' ? 'black' : 'white']?.rating),
  }
}

/**
 * Stream a player's recent lichess games.
 * @param {string} username
 * @param {{max?: number, rated?: boolean, perfType?: string, since?: number, until?: number}} opts
 * @returns {Promise<import('../../src/lib/types.ts').GameRecord[]>}
 */
export async function fetchLichessGames(
  username,
  {
    max = 100,
    rated = true,
    perfType = 'blitz,rapid,classical,correspondence',
    since,
    until,
  } = {},
) {
  const user = normalizeUser(username)

  const params = new URLSearchParams({
    max: String(Math.max(1, Number(max) || 1)),
    pgnInJson: 'true',
    opening: 'true',
    rated: String(Boolean(rated)),
    perfType,
  })
  // since/until are unix MILLISECONDS
  if (since) params.set('since', String(since))
  if (until) params.set('until', String(until))

  const url = `${BASE}/games/user/${encodeURIComponent(user)}?${params}`
  const res = await fetch(url, {
    headers: { Accept: 'application/x-ndjson', 'User-Agent': UA },
  })

  if (res.status === 404) {
    const err = new Error(`lichess user "${user}" not found`)
    err.status = 400
    throw err
  }
  if (res.status === 429) {
    const err = new Error('lichess rate limit hit (429) — wait a minute and retry')
    err.status = 502
    throw err
  }
  if (!res.ok) {
    throw new Error(`lichess ${res.status} ${res.statusText}`)
  }
  if (!res.body) throw new Error('lichess returned an empty body')

  const games = []
  for await (const raw of readNdjson(res)) {
    try {
      const game = normalizeGame(raw, user)
      if (game) games.push(game)
    } catch {
      /* skip one bad game, keep the stream alive */
    }
  }
  return games
}
