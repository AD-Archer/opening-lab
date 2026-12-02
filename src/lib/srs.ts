// Lightweight SM-2 style scheduler, tuned for chess openings.
//
// Opening cards are cheap to review (a few seconds), so intervals ramp faster
// than textbook SM-2 and a lapse doesn't reset you to zero — losing a 3-week
// card shouldn't feel like starting over.
import type { CardState, Grade } from './types'

export const DAY = 86_400_000
export const MINUTE = 60_000

export function newCard(partial: Pick<CardState, 'key' | 'openingId' | 'fen' | 'expectedSan'>): CardState {
  return {
    ...partial,
    dueAt: Date.now(),
    intervalDays: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    lastGrade: null,
    lastReviewedAt: null,
  }
}

/**
 * Apply a grade and return the next state. Pure — used identically on the
 * server and (optimistically) in the client.
 */
export function review(card: CardState, grade: Grade, now = Date.now()): CardState {
  const next: CardState = { ...card, reps: card.reps + 1, lastGrade: grade, lastReviewedAt: now }
  let ease = card.ease
  let interval = card.intervalDays

  if (grade === 1) {
    // Lapse: come back in a minute, keep a floor under your ease, and don't
    // wipe progress — shrink to 40% of what it was (min 1 day) instead.
    next.lapses = card.lapses + 1
    ease = clamp(ease - 0.2, 1.3, 2.8)
    interval = card.intervalDays === 0 ? 0 : Math.max(1, card.intervalDays * 0.4)
    next.intervalDays = interval
    next.ease = ease
    next.dueAt = now + MINUTE
    return next
  }

  if (grade === 2) ease = clamp(ease - 0.15, 1.3, 2.8)
  if (grade === 4) ease = clamp(ease + 0.1, 1.3, 3.0)

  const mult = grade === 2 ? 1.25 : grade === 4 ? 2.1 : 1.7
  if (card.reps === 0) interval = grade === 2 ? 0.5 : grade === 4 ? 2 : 1
  else if (card.reps === 1 && grade !== 2) interval = grade === 4 ? 5 : 3
  else interval = Math.max(1, card.intervalDays * mult * (ease / 2.5))

  // cap the blowup: 180 days is plenty for an opening line
  interval = Math.min(interval, 180)
  next.intervalDays = round(interval)
  next.ease = round(ease)
  next.dueAt = now + Math.round(interval * DAY)
  return next
}

const round = (n: number) => Math.round(n * 100) / 100
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** A card counts as "learned" once it has survived two successful reviews. */
export function isLearned(card: CardState) {
  return card.reps >= 2 && card.intervalDays >= 1
}

/** "Mature" = we trust it. Drives the mastery %. */
export function isMature(card: CardState) {
  return card.intervalDays >= 7
}

/**
 * Grade a user's answer from what actually happened, so the drill UI doesn't
 * have to think about it. A wrong move is always a 1; a right move's grade
 * depends on how long it took relative to how automatic the card already is.
 */
export function gradeAnswer(
  card: CardState,
  correct: boolean,
  ms: number,
  hinted = false,
): Grade {
  if (!correct) return 1
  if (hinted) return 2
  // Budget scales with how well you already know it: brand new lines get 9s,
  // mature ones should be near-instant.
  const budget = card.reps >= 3 ? 3500 : card.reps >= 1 ? 6000 : 9000
  if (ms <= budget * 0.5) return 4
  if (ms <= budget) return 3
  return 2
}

/** Cards due right now, soonest first. */
export function dueCards(cards: CardState[], now = Date.now()) {
  return cards.filter((c) => c.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt)
}

/** Human interval, e.g. "12m", "3d", "2mo". */
export function humanInterval(days: number) {
  if (days <= 0) return 'now'
  if (days < 1 / 24) return '<1m'
  if (days < 1) return `${Math.round(days * 24 * 60)}m`
  if (days < 30) return `${Math.round(days)}d`
  return `${Math.round(days / 30)}mo`
}
