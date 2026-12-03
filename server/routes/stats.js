// Dashboard aggregates: card/review rep stats, real-game opening table, the
// home-page training suggestion, and the last-trained marker.
//
// Every query is scoped to `req.userId`, which comes from the session cookie and
// never from the request body.
import express from 'express'
import { query } from '../db/pg.js'
import { requireAuth } from '../lib/auth.js'
import { fail, failFrom } from '../lib/http.js'

const router = express.Router()
router.use(requireAuth)

const DAY = 86_400_000

/**
 * The library only exists in the frontend bundle, so the server keeps the ids
 * in library order purely as a fallback list for "you haven't started anything
 * yet". If the library grows, the only effect of a missing id here is that the
 * starter pick falls back to the most-due opening.
 */
const LIBRARY_OPENING_IDS = [
  'italian-game',
  'scotch-game',
  'vienna-game',
  'london-system',
  'queens-gambit',
  'english-opening',
  'ruy-lopez',
  'caro-kann',
  'french-defense',
  'sicilian-najdorf',
  'scandinavian-defense',
  'kings-indian-defense',
  'nimzo-indian',
  'slav-defense',
]

/**
 * Day buckets.
 *
 * The server has no idea where the reader is, so every endpoint that reports a
 * "day" accepts an optional `?tzOffsetMinutes=` — exactly what
 * `new Date().getTimezoneOffset()` returns (minutes to ADD to local time to get
 * UTC; UTC-5 is 300). Default is 0, i.e. UTC.
 *
 * Nothing here subtracts 24h from a millisecond timestamp to step a day: that
 * breaks twice a year. Day keys are shifted into the reader's wall clock once,
 * then stepped with UTC calendar arithmetic, which has no DST at all.
 */
const OFFSET_LIMIT = 14 * 60

const DEFAULT_GOAL = 20
const GOAL_MIN = 1
const GOAL_MAX = 500

const pad2 = (n) => String(n).padStart(2, '0')

/** Requested offset in minutes, clamped to the range real time zones use. */
function readOffset(req) {
  const raw = Number(req.query?.tzOffsetMinutes)
  if (!Number.isFinite(raw)) return 0
  return Math.min(Math.max(Math.trunc(raw), -OFFSET_LIMIT), OFFSET_LIMIT)
}

/** The calendar day (YYYY-MM-DD) that `ms` falls on, in the reader's offset. */
function localDay(ms, offset = 0) {
  const d = new Date(ms - offset * 60_000)
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

/** Step a day key by `n` calendar days. Pure calendar arithmetic. */
function shiftDay(key, n) {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  t.setUTCDate(t.getUTCDate() + n)
  return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`
}

/** Start of the calendar day, in real milliseconds, for a reader offset. */
function startOfDay(ms, offset = 0) {
  const d = new Date(ms - offset * 60_000)
  d.setUTCHours(0, 0, 0, 0)
  return d.getTime() + offset * 60_000
}

/**
 * `reviewed_at` (unix ms) -> the reader's calendar day, as YYYY-MM-DD.
 *
 * Shifting the instant by the offset and then reading it in UTC is the same
 * arithmetic `localDay()` does in JS, so the two can never disagree. UTC has no
 * DST, so a fixed offset cannot introduce a phantom 23- or 25-hour day.
 */
const SQL_DAY = (param) =>
  `to_char(((to_timestamp(reviewed_at / 1000.0) - make_interval(mins => ${param})) AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`

/* --------------------------------------------------------------- the runs */

/** Consecutive days with at least one review, ending today or yesterday. */
function currentRun(days, today) {
  let cursor = days.has(today) ? today : days.has(shiftDay(today, -1)) ? shiftDay(today, -1) : null
  let n = 0
  while (cursor && days.has(cursor)) {
    n += 1
    cursor = shiftDay(cursor, -1)
  }
  return n
}

/** Best run ever, over every day this person has ever reviewed. */
function longestRun(days) {
  const sorted = [...days].sort()
  let best = 0
  let run = 0
  let prev = null
  for (const day of sorted) {
    run = prev !== null && shiftDay(prev, 1) === day ? run + 1 : 1
    if (run > best) best = run
    prev = day
  }
  return best
}

/** The reader's daily goal, stored in `settings` under `dailyGoal`. */
async function readGoal(userId) {
  const { rows } = await query(
    "SELECT value FROM settings WHERE user_id = $1 AND key = 'dailyGoal'",
    [userId],
  )
  const n = Number(rows[0]?.value)
  if (!Number.isFinite(n)) return DEFAULT_GOAL
  return Math.min(Math.max(Math.trunc(n), GOAL_MIN), GOAL_MAX)
}

/**
 * Everything the streak UI needs, from one pass over the review log.
 *
 * `streakAtRisk` is true when yesterday was practiced and today has not been yet
 * — the run is still alive, but only until the day flips.
 */
async function readStreak(userId, offset, now = Date.now()) {
  const today = localDay(now, offset)
  const yesterday = shiftDay(today, -1)

  const [dayRows, goal] = await Promise.all([
    query(
      `SELECT ${SQL_DAY('$2')} AS day, COUNT(*)::int AS reviews
         FROM reviews WHERE user_id = $1
        GROUP BY day ORDER BY day DESC`,
      [userId, offset],
    ),
    readGoal(userId),
  ])

  const counts = new Map(dayRows.rows.map((r) => [r.day, Number(r.reviews)]))
  const days = new Set(counts.keys())

  const todayCount = counts.get(today) ?? 0
  const streak = currentRun(days, today)
  const streakAtRisk = todayCount === 0 && days.has(yesterday) && streak > 0

  // Last 30 days, oldest first, zero-filled. The calendar walk is the only
  // place ordering comes from, so a gap can never shift the columns.
  const history = []
  for (let i = 29; i >= 0; i--) {
    const date = shiftDay(today, -i)
    const reviews = counts.get(date) ?? 0
    history.push({ date, reviews, goal, goalMet: reviews >= goal })
  }

  return {
    today,
    streak,
    longestStreak: longestRun(days),
    streakAtRisk,
    todayCount,
    goal,
    goalMet: todayCount >= goal,
    history,
    totalDays: days.size,
  }
}

/* ------------------------------------------------------------------- stats */

router.get('/', async (req, res) => {
  try {
    const now = Date.now()
    const userId = req.userId
    const offset = readOffset(req)
    const today = localDay(now, offset)

    const cardAgg = await query(
      `SELECT
         COUNT(*)::int                                                     AS total,
         COALESCE(SUM(CASE WHEN due_at <= $2 THEN 1 ELSE 0 END), 0)::int    AS due_now,
         COALESCE(SUM(CASE WHEN reps >= 2 AND interval_days >= 1 THEN 1 ELSE 0 END), 0)::int AS learned,
         COALESCE(SUM(CASE WHEN interval_days >= 7 THEN 1 ELSE 0 END), 0)::int AS mature,
         COUNT(DISTINCT opening_id)::int                                   AS covered
       FROM cards WHERE user_id = $1`,
      [userId, now],
    )

    // mastery per opening: % of its cards with interval_days >= 7
    const masteryRows = await query(
      `SELECT opening_id,
              COUNT(*)::int AS total,
              COALESCE(SUM(CASE WHEN interval_days >= 7 THEN 1 ELSE 0 END), 0)::int AS mature
         FROM cards WHERE user_id = $1 GROUP BY opening_id`,
      [userId],
    )
    const mastery = {}
    for (const r of masteryRows.rows) {
      mastery[r.opening_id] = r.total > 0 ? Math.round((r.mature / r.total) * 100) : 0
    }

    const reviewedToday = await query(
      `SELECT COUNT(*)::int AS n FROM reviews
        WHERE user_id = $1 AND ${SQL_DAY('$2')} = $3`,
      [userId, offset, today],
    )

    const acc7 = await query(
      `SELECT COUNT(*)::int AS n,
              COALESCE(SUM(CASE WHEN grade >= 2 THEN 1 ELSE 0 END), 0)::int AS correct
         FROM reviews WHERE user_id = $1 AND reviewed_at >= $2`,
      [userId, now - 7 * DAY],
    )

    // 30 days of history plus every streak figure, from one pass.
    const score = await readStreak(userId, offset, now)

    const correctRows = await query(
      `SELECT ${SQL_DAY('$2')} AS day,
              COALESCE(SUM(CASE WHEN grade >= 2 THEN 1 ELSE 0 END), 0)::int AS correct
         FROM reviews WHERE user_id = $1 AND reviewed_at >= $3
        GROUP BY day`,
      [userId, offset, startOfDay(now - 30 * DAY, offset)],
    )
    const correctByDay = new Map(correctRows.rows.map((r) => [r.day, Number(r.correct)]))
    const history = score.history.map((d) => ({
      ...d,
      correct: correctByDay.get(d.date) ?? 0,
    }))

    const agg = cardAgg.rows[0] ?? {}
    const acc = acc7.rows[0] ?? {}
    res.json({
      totalCards: agg.total ?? 0,
      dueNow: agg.due_now ?? 0,
      learned: agg.learned ?? 0,
      mature: agg.mature ?? 0,
      mastery,
      streak: score.streak,
      longestStreak: score.longestStreak,
      streakAtRisk: score.streakAtRisk,
      todayCount: score.todayCount,
      // kept for the older callers: same number as todayCount
      reviewedToday: reviewedToday.rows[0]?.n ?? score.todayCount,
      goal: score.goal,
      goalMet: score.goalMet,
      accuracy7d: acc.n > 0 ? Math.round((acc.correct / acc.n) * 100) : 0,
      history,
      covered: agg.covered ?? 0,
    })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * Just the streak. Cheap enough for the UI to re-ask after every session, and
 * narrow on purpose: no card aggregation, no accuracy, one query for the days.
 */
router.get('/streak', async (req, res) => {
  try {
    const { history, today, totalDays, ...rest } = await readStreak(
      req.userId,
      readOffset(req),
    )
    res.json({ ...rest, history })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * Change the daily goal.
 *
 * It is persisted in `settings` under `dailyGoal`, the same row `GET /stats`
 * reads, so it travels with the account. Written here rather than through
 * `PUT /settings`, which whitelists keys and would drop an unknown one.
 */
router.put('/goal', async (req, res) => {
  try {
    const raw = Number(req.body?.goal)
    if (!Number.isFinite(raw)) {
      return fail(res, 400, 'goal must be a number', 'invalid_request')
    }
    const goal = Math.min(Math.max(Math.trunc(raw), GOAL_MIN), GOAL_MAX)

    await query(
      `INSERT INTO settings (user_id, key, value)
       VALUES ($1, 'dailyGoal', $2::jsonb)
       ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`,
      [req.userId, JSON.stringify(goal)],
    )

    const { rows } = await query(
      `SELECT COUNT(*)::int AS n FROM reviews
        WHERE user_id = $1 AND ${SQL_DAY('$2')} = $3`,
      [req.userId, readOffset(req), localDay(Date.now(), readOffset(req))],
    )
    const todayCount = rows[0]?.n ?? 0
    res.json({ goal, todayCount, goalMet: todayCount >= goal })
  } catch (err) {
    failFrom(res, err)
  }
})

// Real games, grouped by ECO + opening name. `coveredBy` is filled in by the
// client, which owns the opening library.
router.get('/openings', async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT eco, opening_name,
              COUNT(*)::int                                           AS games,
              COALESCE(SUM(CASE WHEN user_result = 'win'  THEN 1 ELSE 0 END), 0)::int AS wins,
              COALESCE(SUM(CASE WHEN user_result = 'loss' THEN 1 ELSE 0 END), 0)::int AS losses,
              COALESCE(SUM(CASE WHEN user_result = 'draw' THEN 1 ELSE 0 END), 0)::int AS draws
         FROM games
        WHERE user_id = $1 AND eco IS NOT NULL AND TRIM(eco) <> ''
        GROUP BY eco, opening_name
        ORDER BY games DESC`,
      [req.userId],
    )

    res.json(
      rows.map((r) => ({
        eco: r.eco,
        openingName: r.opening_name,
        games: r.games,
        wins: r.wins,
        losses: r.losses,
        draws: r.draws,
        winRate: r.games > 0 ? Math.round((r.wins / r.games) * 100) : 0,
        coveredBy: null,
      })),
    )
  } catch (err) {
    failFrom(res, err)
  }
})

/* -------------------------------------------------------------- suggestion */

/** Plural helper for the `why` sentence. */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** "today" / "yesterday" / "3 days ago" from a timestamp. */
function whenText(ms) {
  if (!ms) return 'a while ago'
  const days = Math.round((startOfDay(Date.now()) - startOfDay(ms)) / DAY)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  if (days < 30) return `${Math.floor(days / 7)} week${days < 14 ? '' : 's'} ago`
  return `${Math.floor(days / 30)} month${days < 60 ? '' : 's'} ago`
}

/**
 * The home page asks "what should I do right now?".
 *
 *   1. a starred opening with cards due, most due first            -> starred
 *   2. otherwise the opening you drilled last, if cards are due     -> last-trained
 *   3. otherwise the opening with the most due cards                -> most-due
 *   4. otherwise an opening you have not started yet                -> starter
 *   5. otherwise keep the last opening warm (nothing is due)        -> last-trained
 *
 * Stars come first because they are the practice queue the reader built by
 * hand: pinning an opening is a statement that they want it in front of them,
 * and it outranks both the biggest queue elsewhere and the line they happened
 * to touch most recently. A starred opening with nothing due does *not*
 * qualify — the queue decides which due opening wins, it does not invent work —
 * so a queue that is fully up to date falls straight through to step 2.
 */
router.get('/suggestion', async (req, res) => {
  try {
    const userId = req.userId
    const now = Date.now()

    const [dueRows, totalRows, stateRows, starRows] = await Promise.all([
      query(
        `SELECT opening_id, COUNT(*)::int AS due
           FROM cards WHERE user_id = $1 AND due_at <= $2
          GROUP BY opening_id ORDER BY due DESC, opening_id ASC`,
        [userId, now],
      ),
      query(
        `SELECT opening_id, COUNT(*)::int AS total
           FROM cards WHERE user_id = $1 GROUP BY opening_id`,
        [userId],
      ),
      query(
        'SELECT last_opening_id, last_trained_at FROM training_state WHERE user_id = $1',
        [userId],
      ),
      query('SELECT opening_id FROM starred_openings WHERE user_id = $1', [userId]),
    ])

    const dueByOpening = new Map(dueRows.rows.map((r) => [r.opening_id, r.due]))
    const totalByOpening = new Map(totalRows.rows.map((r) => [r.opening_id, r.total]))
    const starred = new Set(starRows.rows.map((r) => r.opening_id))
    const state = stateRows.rows[0] ?? null
    const lastTrainedAt = state?.last_trained_at == null ? null : Number(state.last_trained_at)

    let openingId = null
    let reason = null
    let why = ''

    // 1. the queue you starred, most due first. `dueRows` is already sorted by
    //    due desc then id asc, so the first starred row wins and ties stay
    //    alphabetical — the same tie-break the unstarred fallback uses.
    const pinned = dueRows.rows.find((r) => starred.has(r.opening_id) && r.due > 0)
    if (pinned) {
      openingId = pinned.opening_id
      reason = 'starred'
      why = `You starred this one, and ${plural(pinned.due, 'position is', 'positions are')} due here.`
    }

    // 2. keep the streak: the opening you were just working on
    const lastId = state?.last_opening_id ?? null
    const lastDue = lastId ? dueByOpening.get(lastId) ?? 0 : 0
    if (!openingId && lastId && lastDue > 0) {
      openingId = lastId
      reason = 'last-trained'
      why = `You drilled this ${whenText(lastTrainedAt)} and ${plural(lastDue, 'position is', 'positions are')} waiting.`
    }

    // 3. the biggest queue anywhere
    if (!openingId) {
      const top = dueRows.rows[0]
      if (top && top.due > 0) {
        openingId = top.opening_id
        reason = 'most-due'
        why = `${plural(top.due, 'position is', 'positions are')} due here — more than any other opening.`
      }
    }

    // 4. something brand new
    if (!openingId) {
      const untouched = LIBRARY_OPENING_IDS.find((id) => !totalByOpening.has(id))
      if (untouched) {
        openingId = untouched
        reason = 'starter'
        why =
          totalByOpening.size === 0
            ? 'Nothing scheduled yet — this is a good first opening to learn.'
            : 'Everything else is up to date, so this one is new to you.'
      }
    }

    // 5. everything is scheduled and nothing is due: keep the last opening warm
    if (!openingId) {
      openingId = lastId ?? LIBRARY_OPENING_IDS[0]
      reason = 'last-trained'
      why = 'Nothing is due right now — re-drill this one to keep it sharp.'
    }

    res.json({
      openingId,
      reason,
      why,
      lastTrainedAt,
      dueCount: dueByOpening.get(openingId) ?? 0,
    })
  } catch (err) {
    failFrom(res, err)
  }
})

/** Remember which opening (and mode) the user last drilled. Upsert per user. */
router.post('/training', async (req, res) => {
  try {
    const openingId = String(req.body?.openingId ?? '').trim()
    const mode = String(req.body?.mode ?? 'guided').trim() || 'guided'
    if (!openingId) return fail(res, 400, 'openingId is required', 'invalid_request')

    await query(
      `INSERT INTO training_state (user_id, last_opening_id, last_mode, last_trained_at, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (user_id) DO UPDATE SET
         last_opening_id = excluded.last_opening_id,
         last_mode       = excluded.last_mode,
         last_trained_at = excluded.last_trained_at,
         updated_at      = now()`,
      [req.userId, openingId, mode.slice(0, 40), Date.now()],
    )
    res.json({ ok: true })
  } catch (err) {
    failFrom(res, err)
  }
})

// Deviations are computed client-side (Insights.tsx): the opening library only
// exists in the frontend, so the server has no book to diff a game against.
// This endpoint answers honestly — an empty, valid result — instead of a 501.
router.get('/deviations', (_req, res) => {
  res.json({ deviations: [], coverage: 0 })
})

export default router
