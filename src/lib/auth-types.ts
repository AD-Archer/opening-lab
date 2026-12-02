// Auth + user types shared by the client and the API layer.

export interface User {
  id: number
  email: string
  displayName: string
  role: 'user' | 'admin'
  createdAt: string
  hasPassword: boolean
  /** ISO timestamp of the last terms/privacy acceptance; null when never. */
  termsAcceptedAt: string | null
  /** Drives the consent gate. False until the documents have been accepted. */
  hasAcceptedTerms: boolean
}

export interface PasskeyInfo {
  id: string
  name: string
  deviceType: string
  backedUp: boolean
  createdAt: string
  lastUsedAt: string | null
}

export interface OpeningRequest {
  id: number
  email: string
  opening: string
  /** ECO code the request is about; '' when the requester did not say. */
  eco: string
  side: 'white' | 'black'
  reason: string
  /** how many of the requester's own games were in this opening when they asked */
  gameCount: number
  /** the requester's win rate in it then, 0..100, null when unknown */
  winRate: number | null
  status: 'pending' | 'accepted' | 'declined' | 'shipped'
  adminNote: string
  createdAt: string
  updatedAt: string
}

/** One aggregated row of admin demand: requests for an ECO across every user. */
export interface DemandRow {
  eco: string
  openingName: string
  requestCount: number
  distinctUsers: number
  /** sum, over distinct requesters, of that person's games in the ECO */
  totalGames: number
  /** mean of the requesters' win rates, or null when nobody supplied one */
  avgWinRate: number | null
}

/** An ECO that is played a lot, has no prep, and has never been requested. */
export interface HeavyRow {
  eco: string
  openingName: string
  games: number
  players: number
}

export interface DemandReport {
  demand: DemandRow[]
  unrequestedHeavy: HeavyRow[]
  /** how many prep ECO codes the client supplied (diagnostic only) */
  prepEcosSupplied: number
}

/** One column of the 30-day practice grid. */
export interface StreakDay {
  /** YYYY-MM-DD in the reader's own time zone */
  date: string
  reviews: number
  correct: number
  goal: number
  goalMet: boolean
}

/** GET /api/stats/streak — what the streak surfaces render from. */
export interface StreakSnapshot {
  streak: number
  longestStreak: number
  /** yesterday was practiced and today has not been yet */
  streakAtRisk: boolean
  todayCount: number
  goal: number
  goalMet: boolean
  /** last 30 days, oldest first, zero-filled */
  history: StreakDay[]
}

/** What the home page needs to decide what to put in front of you. */
export interface TrainingSuggestion {
  openingId: string
  /** why we picked it, shown under the board */
  reason: 'last-trained' | 'weakest-from-games' | 'most-due' | 'starter'
  /** a sentence explaining the pick in plain English */
  why: string
  lastTrainedAt: number | null
  dueCount: number
}
