// Shared types — the contract between the opening library, the SRS engine, the
// API and the UI. Everything else in this app imports from here.

export type Color = 'white' | 'black'

/**
 * An opening repertoire entry.
 *
 * `lines` is the single source of truth: an array of complete SAN move
 * sequences, always starting from the initial position. Authoring openings as
 * flat lines (instead of a nested tree) makes them easy to write, easy to
 * validate with chess.js, and trivial to diff. The drill engine folds all of
 * them into a trie at load time.
 *
 * A line MAY be truncated ("we stop studying here") — the drill will simply
 * end the rep at the last move.
 */
export interface Opening {
  /** url-safe slug, unique */
  id: string
  name: string
  /** ECO code of the main line, e.g. "C50" */
  eco: string
  /** the side the *user* plays in this opening */
  side: Color
  /** grouping shown in the library, e.g. "King's Pawn" */
  family: string
  /** one sentence: why this opening, in plain English */
  summary: string
  /** the actual idea, 2-3 sentences, no jargon. "Why would I play this?" */
  idea: string
  /** the feel of the positions it leads to. "closed, slow" vs "open, tactical" */
  character: string
  /** the typical pawn skeleton, described in words */
  structure: string
  /** what each side is trying to do, in plain English */
  plans: { white: string; black: string }
  /** 3-4 short takeaways a learner should walk away with */
  keyIdeas: string[]
  /** opening moves the user is expected to know, in SAN */
  lines: string[]
  /** rough learning order within the library */
  difficulty: 1 | 2 | 3
  /** short labels for display, e.g. ["sharp", "gambit"] */
  tags: string[]
  /**
   * Structured classification for filtering. Every opening must declare one
   * value in each dimension — freeform tags are for display, facets are for
   * narrowing. See scripts/verify-openings.mjs, which enforces the vocabulary.
   */
  facets: Facets
  /** optional per-move coaching notes, keyed by the move's index in the line */
  notes?: Record<string, string>
}

/** 1 = again (forgot), 2 = hard (slow/wrong-ish), 3 = good, 4 = easy */
export type Grade = 1 | 2 | 3 | 4

export interface CardState {
  /** stable identity for a "position -> expected move" pair */
  key: string
  openingId: string
  fen: string
  expectedSan: string
  dueAt: number
  intervalDays: number
  ease: number
  reps: number
  lapses: number
  lastGrade: Grade | null
  lastReviewedAt: number | null
}

export interface ReviewResult {
  key: string
  grade: Grade
  /** milliseconds the user took to answer */
  ms: number
}

export interface RepStats {
  totalCards: number
  dueNow: number
  learned: number
  mature: number
  /** 0..100 — share of this opening's cards that are "mature" (interval >= 7d) */
  mastery: Record<string, number>
  streak: number
  reviewedToday: number
  accuracy7d: number
  history: { date: string; reviews: number; correct: number }[]
}

export interface GameRecord {
  id: string
  source: 'chess.com' | 'lichess'
  url: string
  playedAt: number
  white: string
  black: string
  result: string
  userColor: Color
  userResult: 'win' | 'loss' | 'draw'
  eco: string
  openingName: string
  /** first N plies of the game in SAN, JSON array in the db */
  moves: string[]
  timeClass: string
  userRating: number | null
  opponentRating: number | null
}

/** One row of "your openings, in your real games" aggregation. */
export interface OpeningStat {
  eco: string
  openingName: string
  games: number
  wins: number
  losses: number
  draws: number
  winRate: number
  /** opening id in the local library, if we cover this line */
  coveredBy: string | null
}

/** Where one of your real games left your repertoire. */
export interface Deviation {
  gameId: string
  openingId: string
  openingName: string
  /** how many plies matched your book before you or the opponent left it */
  matchedPlies: number
  fen: string
  playedSan: string
  bookSan: string[]
  userColor: Color
  result: 'win' | 'loss' | 'draw'
  opponent: string
  playedAt: number
  url: string
}

export interface Settings {
  chesscomUsername: string
  lichessUsername: string
  /** show "blitz" style countdown in drill mode */
  soundOn: boolean
  boardTheme: 'slate' | 'green' | 'walnut'
  showCoordinates: boolean
}

/* ------------------------------------------------------------------ facets */

/**
 * How the position actually behaves. This is the axis players care about most
 * and the one the old `tags` array handled worst (one "open" out of 14).
 */
export type Structure =
  | 'open' // centre gets cleared early, pieces fly
  | 'semi-open' // one central pawn traded, files open
  | 'closed' // locked pawn chain, slow maneuvering
  | 'semi-closed' // cramped but not locked
  | 'asymmetrical' // unbalanced pawn skeletons by design

/** What kind of player it rewards. */
export type Style =
  | 'tactical' // concrete calculation, forcing lines
  | 'positional' // slow improvement, prophylaxis
  | 'solid' // low risk, equalize and grind
  | 'aggressive' // aims for the attack
  | 'universal' // works either way

/** How the opening is built, not how it feels. */
export type Method =
  | 'gambit' // offers material for time/space
  | 'system' // same setup regardless of opponent
  | 'mainline' // the classical, heavily analyzed tries
  | 'hypermodern' // concedes the centre, attacks it later
  | 'counterattack' // invites overextension, then hits back

/** How much memorization it demands at club level. */
export type TheoryLoad = 'light' | 'moderate' | 'heavy'

/** Pawn skeletons you will actually have to play. */
export type PawnStructure =
  | 'fixed-center'
  | 'tension'
  | 'iqp' // isolated queen's pawn
  | 'hanging-pawns'
  | 'fianchetto'
  | 'doubled-pawns'
  | 'space-grab'
  | 'symmetrical'

export interface Facets {
  structure: Structure
  style: Style
  method: Method
  theory: TheoryLoad
  pawns: PawnStructure[]
  /** true when both sides get the same kind of position */
  symmetrical: boolean
}
