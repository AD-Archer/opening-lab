// Matching a real game to an opening in the library — the join that makes the
// whole product work.
//
// This lives in one place on purpose. Insights, the opening page, and the drill
// all need to answer "is this game my Italian Game?" and they were previously
// each doing their own approximation, which disagreed. One implementation, one
// answer.
import { Chess } from 'chess.js'
import type { Color, GameRecord, Opening } from './types'
import { getTree, OPENINGS } from './store'

/** A game matched to an opening, plus how far into the book it stayed. */
export interface MatchedGame {
  game: GameRecord
  opening: Opening
  /** how many plies of the game matched the book before it diverged */
  matchedPlies: number
  /** squares of the move actually played at the divergence, if any */
  deviation: Deviation | null
}

export interface Deviation {
  /** position before the deviation */
  fen: string
  /** the move the player actually played, in SAN */
  playedSan: string
  /** what the book offers here */
  bookSan: string[]
  /** run of moves that WERE in book, for replaying a board up to here */
  bookPrefix: string[]
}

/* ------------------------------------------------------------------ helpers */

const normSan = (s: string) => s.replace(/[+#!?]+$/g, '').replace(/0/g, 'O').trim()

/** ECO codes are coarse, so allow a family match: C5x all belong to the Italian's world. */
function ecoRelated(gameEco: string, openingEco: string): boolean {
  const a = gameEco.trim().toUpperCase()
  const b = openingEco.trim().toUpperCase()
  if (!a || !b) return false
  if (a === b) return true
  // same ECO volume letter and same two-digit family (C50 vs C54)
  return a[0] === b[0] && a.slice(1, 2) === b.slice(1, 2)
}

/** A game that never reaches the book still *names* the opening — trust the name as a weak signal. */
function nameRelated(gameName: string, openingName: string): boolean {
  const clean = (s: string) =>
    s
      .toLowerCase()
      .replace(/defense/g, 'defence')
      .replace(/defence/g, 'defense')
      .replace(/[^a-z]/g, '')
  const a = clean(gameName)
  const b = clean(openingName)
  return a.length > 6 && b.length > 6 && (a.startsWith(b) || b.startsWith(a))
}

/**
 * Walk the game through the opening's book the way a human would: a move is in
 * book if it reaches the same position as a book move. Comparing SAN alone
 * breaks on disambiguation (`Nbd2` va a site's `Nd2`), so replay and compare.
 */
function walkGame(opening: Opening, moves: string[]) {
  const tree = getTree(opening)
  let node = tree.root
  let matched = 0
  const prefix: string[] = []

  for (let i = 0; i < moves.length; i++) {
    if (node.children.size === 0) break // end of book — nothing to deviate from
    const played = moves[i]
    const child = node.children.get(normSan(played))
    if (!child) {
      // Try a positional fallback before calling it a deviation: some sites
      // emit SAN that differs only by disambiguation.
      const byPosition = [...node.children.values()].find((c) => {
        try {
          const probe = new Chess(node.fen)
          const attempt = probe.move(played)
          return attempt && probe.fen().split(' ').slice(0, 4).join(' ') ===
            c.fen.split(' ').slice(0, 4).join(' ')
        } catch {
          return false
        }
      })
      if (byPosition) {
        node = byPosition
        matched++
        prefix.push(played)
        continue
      }
      return {
        matched,
        prefix,
        deviation: {
          fen: node.fen,
          playedSan: played,
          bookSan: [...node.children.values()].map((c) => c.san),
          bookPrefix: prefix,
        } as Deviation,
      }
    }
    node = child
    matched++
    prefix.push(played)
  }
  return { matched, prefix, deviation: null }
}

/**
 * Best opening for a game, or null.
 *
 * Order of confidence: an exact book match beats an ECO-family match, which
 * beats a name match. A game that never enters any book at all is still worth
 * surfacing if its ECO matches — that is precisely "I have no prep for this".
 */
export function matchGame(game: GameRecord, openings: Opening[] = OPENINGS): MatchedGame | null {
  let best: (MatchedGame & { score: number }) | null = null

  for (const opening of openings) {
    // Only consider openings the player was actually on the given side of.
    if (opening.side !== game.userColor) continue

    const { matched, deviation } = walkGame(opening, game.moves ?? [])
    const eco = ecoRelated(game.eco, opening.eco)
    const named = nameRelated(game.openingName, opening.name)

    // A game needs SOME evidence to be attached to this opening.
    if (matched < 2 && !eco && !named) continue

    // Prefer depth of book match, then ECO, then name.
    const score = matched * 10 + (eco ? 5 : 0) + (named ? 3 : 0)
    if (!best || score > best.score) {
      best = { game, opening, matchedPlies: matched, deviation, score }
    }
  }

  if (!best) return null
  const { score, ...rest } = best
  return rest
}

/** Every game of yours that belongs to this opening, newest first. */
export function gamesForOpening(
  opening: Opening,
  games: GameRecord[],
): MatchedGame[] {
  const out: MatchedGame[] = []
  for (const game of games) {
    if (game.userColor !== opening.side) continue
    const { matched, deviation } = walkGame(opening, game.moves ?? [])
    const eco = ecoRelated(game.eco, opening.eco)
    const named = nameRelated(game.openingName, opening.name)
    if (matched < 2 && !eco && !named) continue
    out.push({ game, opening, matchedPlies: matched, deviation })
  }
  return out.sort((a, b) => b.game.playedAt - a.game.playedAt)
}

/** Group games by which opening they most resemble. Used by Insights. */
export function matchAllGames(
  games: GameRecord[],
  openings: Opening[] = OPENINGS,
): { matched: MatchedGame[]; unmatched: GameRecord[] } {
  const matched: MatchedGame[] = []
  const unmatched: GameRecord[] = []
  for (const game of games) {
    const m = matchGame(game, openings)
    if (m) matched.push(m)
    else unmatched.push(game)
  }
  return { matched, unmatched }
}

/** The moves of a game up to (not including) the deviation — for showing a board. */
export function fenAtPly(moves: string[], ply: number): string {
  const chess = new Chess()
  for (let i = 0; i < ply && i < moves.length; i++) {
    try {
      chess.move(moves[i])
    } catch {
      break
    }
  }
  return chess.fen()
}

/** W/L/D tallies for a set of matched games, from the user's point of view. */
export function record(games: { game: GameRecord }[]) {
  let wins = 0
  let losses = 0
  let draws = 0
  for (const { game } of games) {
    if (game.userResult === 'win') wins++
    else if (game.userResult === 'loss') losses++
    else draws++
  }
  const total = wins + losses + draws
  return { wins, losses, draws, total, winRate: total ? Math.round((wins / total) * 100) : 0 }
}
