// PGN parsing: headers + canonical move list.
// chess.js is used to walk the moves, so SAN comes back canonical (checks,
// disambiguation, and promotions all normalised) and illegal PGN is rejected
// instead of silently imported.
import { Chess } from 'chess.js'

const HEADER_RE = /^\s*\[\s*([A-Za-z0-9_]+)\s+"([^"]*)"\s*\]\s*$/
// Longest first so `1/2-1/2` wins over `1-0`. These are skipped in movetext.
const RESULT_RE = /^(1\/2-1\/2|½-½|1-0|0-1|\*)/

/**
 * Split a multigame PGN into blocks. Headers and movetext are separated by a
 * blank line, and a new game starts at the first `[Tag ...]` line that comes
 * after movetext.
 */
function splitGames(text) {
  const games = []
  let headers = []
  let moves = []

  const flush = () => {
    if (headers.length || moves.length) games.push({ headerLines: headers, moveLines: moves })
    headers = []
    moves = []
  }

  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    if (HEADER_RE.test(line)) {
      if (moves.length) flush()
      headers.push(line)
      continue
    }
    if (line.trim() === '') continue
    moves.push(line)
  }
  flush()
  return games
}

function parseHeaders(lines) {
  const headers = {}
  for (const line of lines) {
    const m = HEADER_RE.exec(line)
    if (!m) continue
    headers[m[1]] = m[2]
  }
  return headers
}

/**
 * Strip comments (`{...}`), variations (`(...)`, nested), NAGs (`$12`) and
 * move numbers, leaving plain SAN tokens plus the result token.
 */
export function movetextToSan(movetext) {
  const out = []
  let i = 0
  const s = String(movetext ?? '')

  while (i < s.length) {
    const ch = s[i]

    // Result tokens must be checked before the move-number/digit branch,
    // otherwise `1-0` is eaten as a move number plus `-0`.
    if (ch === '1' || ch === '0' || ch === '½' || ch === '*') {
      const resultMatch = RESULT_RE.exec(s.slice(i, i + 8))
      if (resultMatch) {
        i += resultMatch[1].length
        continue
      }
    }

    // comment — runs to the matching brace, never nests in practice
    if (ch === '{') {
      const end = s.indexOf('}', i + 1)
      i = end === -1 ? s.length : end + 1
      continue
    }

    // variation — nested parens, so track depth
    if (ch === '(') {
      let depth = 0
      while (i < s.length) {
        if (s[i] === '(') depth++
        else if (s[i] === ')') {
          depth--
          if (depth === 0) {
            i++
            break
          }
        }
        i++
      }
      continue
    }

    // line comment / semicolon comment to end of line
    if (ch === ';') {
      while (i < s.length && s[i] !== '\n') i++
      continue
    }

    // NAG
    if (ch === '$') {
      i++
      while (i < s.length && /[0-9]/.test(s[i])) i++
      continue
    }

    // whitespace, move numbers ("1.", "1...", "12.") and result markers
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (/[0-9]/.test(ch)) {
      while (i < s.length && /[0-9]/.test(s[i])) i++
      while (i < s.length && s[i] === '.') i++
      continue
    }
    if (ch === '.' || ch === '*' || ch === '!') {
      i++
      continue
    }

    // a token: read until whitespace / comment / variation / move number
    let token = ''
    while (i < s.length && !/[\s{}();$]/.test(s[i])) {
      token += s[i]
      i++
    }
    token = token.replace(/[!?]+$/, '').replace(/e\.p\.$/i, '')
    if (token) out.push(token)
  }

  return out
}

function resultOf(headers, san) {
  const headerResult = headers.Result
  if (headerResult === '1-0' || headerResult === '0-1' || headerResult === '1/2-1/2') {
    return headerResult
  }
  if (headerResult === '*') return '*'
  // fall back to the trailing movetext token, which movetextToSan dropped
  if (/\b1\/2-1\/2\b/.test(san)) return '1/2-1/2'
  if (/\b1-0\b/.test(san)) return '1-0'
  if (/\b0-1\b/.test(san)) return '0-1'
  return '*'
}

/**
 * Parse one PGN game. Returns null when the game is unusable (illegal move,
 * no moves at all) so callers can skip it and keep going.
 */
function parseOne(block) {
  const headers = parseHeaders(block.headerLines)
  const movetext = block.moveLines.join(' ')
  const tokens = movetextToSan(movetext)
  if (tokens.length === 0) return null

  let chess
  try {
    chess = headers.FEN ? new Chess(headers.FEN) : new Chess()
  } catch {
    return null
  }

  const movesSan = []
  for (const token of tokens) {
    let move
    try {
      move = chess.move(token, { strict: false })
    } catch {
      move = null
    }
    if (!move) return null // illegal/unparseable move: drop the whole game
    movesSan.push(move.san)
  }

  const result = resultOf(headers, movetext)
  if (result === '*') return null // unfinished game, nothing to learn from

  return { headers, movesSan, result }
}

/**
 * Parse a (possibly multigame) PGN document.
 * @returns {{headers: Record<string,string>, movesSan: string[], result: '1-0'|'0-1'|'1/2-1/2'}[]}
 */
export function parsePgnGames(text) {
  const games = []
  for (const block of splitGames(text)) {
    try {
      const game = parseOne(block)
      if (game) games.push(game)
    } catch {
      // malformed game: skip it, never break the import
    }
  }
  return games
}

/**
 * ECO code + human opening name from PGN headers.
 * chess.com: `[ECO "B13"]` + `[ECOUrl .../Caro-Kann-Defense-Exchange-Variation...]`
 * lichess:   `[ECO "A43"]` + `[Opening "Benoni Defense: Benoni Gambit Accepted"]`
 */
export function ecoFromHeaders(headers = {}) {
  const eco = String(headers.ECO ?? headers.Eco ?? '').trim()
  let openingName = String(headers.Opening ?? headers.opening ?? '').trim()

  if (!openingName) {
    const url = headers.ECOUrl ?? headers.EcoUrl ?? headers.ECOURL ?? ''
    openingName = openingNameFromEcoUrl(url)
  }

  return { eco: eco.toUpperCase(), openingName }
}

/** `.../Caro-Kann-Defense-Exchange-Variation...4.Bd3-Nc6` -> `Caro Kann Defense ...` */
export function openingNameFromEcoUrl(url) {
  const raw = String(url ?? '').trim()
  if (!raw) return ''
  const slug = raw.split('?')[0].split('#')[0].replace(/\/+$/, '').split('/').pop() ?? ''
  if (!slug) return ''
  let decoded = slug
  try {
    decoded = decodeURIComponent(slug)
  } catch {
    /* keep the raw slug */
  }
  return decoded.replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * chess.com / lichess game URL -> stable id for the db primary key.
 * chess.com keeps the `live/79390233637` tail so live+960 ids can't collide.
 */
export function sourceGameId(source, url) {
  const path = String(url ?? '').split('?')[0].replace(/\/+$/, '')
  const parts = path.split('/').filter(Boolean)
  const last = parts[parts.length - 1] ?? ''
  if (!last) return `${source}:unknown`
  if (source === 'chess.com' && /^\d+$/.test(last) && parts.length >= 2) {
    return `${source}:${parts[parts.length - 2]}/${last}`
  }
  return `${source}:${last}`
}
