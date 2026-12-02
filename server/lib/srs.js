// SRS scheduler — plain-JS twin of src/lib/srs.ts.
// IMPORTANT: this file and src/lib/srs.ts must stay in sync. The client schedules
// optimistically, the server recomputes authoritatively on POST /api/cards/review.
// If you touch one, touch the other.

export const DAY = 86_400_000
export const MINUTE = 60_000

export function newCard(partial) {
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
 * Apply a grade (1 again, 2 hard, 3 good, 4 easy) and return the next state.
 * Pure function of (card, grade, now) — same inputs, same output on both sides.
 */
export function review(card, grade, now = Date.now()) {
  const next = { ...card, reps: card.reps + 1, lastGrade: grade, lastReviewedAt: now }
  let ease = card.ease
  let interval = card.intervalDays

  if (grade === 1) {
    // Lapse: back in a minute, ease floor, and don't wipe progress.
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

  interval = Math.min(interval, 180)
  next.intervalDays = round(interval)
  next.ease = round(ease)
  next.dueAt = now + Math.round(interval * DAY)
  return next
}

const round = (n) => Math.round(n * 100) / 100
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

/** A card counts as "learned" once it has survived two successful reviews. */
export function isLearned(card) {
  return card.reps >= 2 && card.intervalDays >= 1
}

/** "Mature" = we trust it. Drives the mastery %. */
export function isMature(card) {
  return card.intervalDays >= 7
}

/** Grade a user's answer from what actually happened. */
export function gradeAnswer(card, correct, ms, hinted = false) {
  if (!correct) return 1
  if (hinted) return 2
  const budget = card.reps >= 3 ? 3500 : card.reps >= 1 ? 6000 : 9000
  if (ms <= budget * 0.5) return 4
  if (ms <= budget) return 3
  return 2
}

/** Cards due right now, soonest first. */
export function dueCards(cards, now = Date.now()) {
  return cards.filter((c) => c.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt)
}

/** Human interval, e.g. "12m", "3d", "2mo". */
export function humanInterval(days) {
  if (days <= 0) return 'now'
  if (days < 1 / 24) return '<1m'
  if (days < 1) return `${Math.round(days * 24 * 60)}m`
  if (days < 30) return `${Math.round(days)}d`
  return `${Math.round(days / 30)}mo`
}
