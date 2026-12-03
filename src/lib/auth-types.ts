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
  /**
   * why we picked it, shown under the board. `starred` is the practice queue
   * winning: a starred opening with cards due outranks one that merely has
   * more of them (see server/routes/stats.js).
   */
  reason: 'last-trained' | 'weakest-from-games' | 'most-due' | 'starred' | 'starter'
  /** a sentence explaining the pick in plain English */
  why: string
  lastTrainedAt: number | null
  dueCount: number
}

/** What an admin can do to a request in bulk; each maps to one status. */
export type RequestBulkAction = 'accept' | 'decline' | 'ship' | 'reset'

/** Counts of every status among the requests sharing a group key, history included. */
export interface RequestGroupStatuses {
  pending: number
  accepted: number
  declined: number
  shipped: number
}

/**
 * One row of the grouped triage queue: everyone asking for the same opening.
 * Aggregate only — no user id, email or per-person game count, same promise as
 * DemandRow. `count`, the dates and `requestIds` cover the actionable
 * (pending + accepted) rows; `statuses` covers all of them.
 */
export interface RequestGroup {
  /** the ECO code, or the lowercased opening name when there is none */
  key: string
  /** '' for a group keyed by opening name */
  eco: string
  openingName: string
  side: 'white' | 'black'
  count: number
  distinctUsers: number
  /** sum over distinct requesters of their own games in the ECO; 0 without an ECO */
  totalGames: number
  avgWinRate: number | null
  statuses: RequestGroupStatuses
  firstRequestedAt: string
  lastRequestedAt: string
  /** every actionable request id in the group, oldest first, never truncated */
  requestIds: number[]
}

/** What a bulk-by-id call changed. `skipped` = ids that matched no request. */
export interface RequestBulkResult {
  updated: number
  skipped: number
  requests: OpeningRequest[]
}

/** Same, for the by-ECO call; `skipped` = rows the onlyPending filter left alone. */
export interface RequestEcoBulkResult extends RequestBulkResult {
  eco: string
}
