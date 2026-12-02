// chess.com public API client.
//
// Two hard requirements from RESEARCH.md §2:
//   1. Send a User-Agent that looks like an app. A browser UA gets a
//      Cloudflare 403; a distinctive app UA gets 200.
//   2. Requests are sequential. One month at a time, small delay between them.
import { parsePgnGames, ecoFromHeaders, sourceGameId } from './pgn.js'

const BASE = 'https://api.chess.com/pub'
const UA = 'opening-lab/0.1 (self-hosted chess opening trainer)'
const MONTH_DELAY_MS = 250

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

async function getJson(url, retried = false) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })

  if (res.status === 429 && !retried) {
    // One polite retry; sequential access should never hit this.
    await sleep(2000)
    return getJson(url, true)
  }
  if (res.status === 404) {
    let message = 'chess.com user not found'
    try {
      const j = await res.json()
      if (j?.message) message = `chess.com: ${j.message}`
    } catch {
      /* html error page */
    }
    const err = new Error(message)
    err.status = 400
    throw err
  }
  if (!res.ok) throw new Error(`chess.com ${res.status} ${res.statusText} for ${url}`)
  return res.json()
}

function normalizeUser(username) {
  const user = String(username ?? '').trim().toLowerCase()
  if (!user) throw new Error('chess.com username is required')
  return user
}

/** Raw archive list: fully-qualified monthly URLs, oldest first. */
export async function fetchChesscomArchives(username) {
  const user = normalizeUser(username)
  const json = await getJson(`${BASE}/player/${encodeURIComponent(user)}/games/archives`)
  return Array.isArray(json?.archives) ? json.archives : []
}

/**
 * Preview helper for "how much can I import": the archive count plus the
 * months that a sync with `months` would actually pull.
 */
export async function fetchChesscomImportPreview(username, { months = 3 } = {}) {
  const user = normalizeUser(username)
  const archives = await fetchChesscomArchives(user)
  return {
    username: user,
    archives: archives.length,
    months: archives.slice(-Math.max(1, months)).map((url) => {
      const [, year, month] = String(url).match(/\/(\d{4})\/(\d{2})$/) ?? []
      return { year: year ?? '', month: month ?? '', url }
    }),
  }
}

function userResultFrom(result, userColor) {
  if (result === '1-0') return userColor === 'white' ? 'win' : 'loss'
  if (result === '0-1') return userColor === 'black' ? 'win' : 'loss'
  return 'draw'
}

/**
 * Normalise one chess.com archive game into a GameRecord.
 * PGN is the source of truth for result + ECO + moves; the JSON gives ratings,
 * time class and rules without having to align PGN blocks.
 */
function normalizeGame(raw, user, parsed) {
  if (!raw || typeof raw !== 'object') return null
  if (raw.rules && raw.rules !== 'chess') return null // chess960, crazyhouse, ...

  const white = String(raw.white?.username ?? parsed.headers.White ?? '').trim()
  const black = String(raw.black?.username ?? parsed.headers.Black ?? '').trim()
  if (!white || !black) return null

  const userColor =
    white.toLowerCase() === user ? 'white' : black.toLowerCase() === user ? 'black' : null
  if (!userColor) return null

  const result = parsed.result
  const { eco, openingName } = ecoFromHeaders(parsed.headers)
  const url = String(raw.url ?? '')

  return {
    id: sourceGameId('chess.com', url || String(raw.uuid ?? '')),
    source: 'chess.com',
    url,
    playedAt: Number(raw.end_time ?? 0) * 1000,
    white,
    black,
    result,
    userColor,
    userResult: userResultFrom(result, userColor),
    eco,
    openingName,
    moves: parsed.movesSan,
    timeClass: String(raw.time_class ?? ''),
    userRating: numOrNull(userColor === 'white' ? raw.white?.rating : raw.black?.rating),
    opponentRating: numOrNull(userColor === 'white' ? raw.black?.rating : raw.white?.rating),
  }
}

/**
 * Fetch and normalise a player's most recent `months` months of chess.com games.
 * @returns {Promise<import('../../src/lib/types.ts').GameRecord[]>}
 */
export async function fetchChesscomGames(username, { months = 3 } = {}) {
  const user = normalizeUser(username)
  const archives = await fetchChesscomArchives(user)
  const picked = archives.slice(-Math.max(1, months))
  const games = []

  for (let i = 0; i < picked.length; i++) {
    if (i > 0) await sleep(MONTH_DELAY_MS)
    let payload
    try {
      payload = await getJson(picked[i])
    } catch (err) {
      // One bad month shouldn't sink the whole import.
      console.error('[chess.com] archive failed', picked[i], err?.message ?? err)
      continue
    }

    // An empty month is 200 {games: []}, not 404.
    for (const raw of Array.isArray(payload?.games) ? payload.games : []) {
      try {
        if (!raw?.pgn) continue
        const parsed = parsePgnGames(raw.pgn)[0]
        if (!parsed) continue // aborted / illegal / unfinished
        const game = normalizeGame(raw, user, parsed)
        if (game) games.push(game)
      } catch {
        /* skip this game, keep the import alive */
      }
    }
  }

  return games
}
