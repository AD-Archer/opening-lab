// Card state + review log, scoped to the authenticated user.
//
// The client reviews optimistically and pushes either whole-card upserts
// (PUT /:openingId) or grade events (POST /review); the server recomputes the
// scheduler from the stored row so it stays authoritative.
//
// Every statement carries `user_id = $n`. There is no query in this file that
// can read or write another account's cards.
import express from 'express'
import { query, rowToCard, tx } from '../db/pg.js'
import { requireAuth } from '../lib/auth.js'
import { fail, failFrom } from '../lib/http.js'
import { review as applyReview } from '../lib/srs.js'

const router = express.Router()
router.use(requireAuth)

const nowMs = () => Date.now()

router.get('/', async (req, res) => {
  try {
    const { rows } = await query(
      'SELECT * FROM cards WHERE user_id = $1 ORDER BY opening_id, key',
      [req.userId],
    )
    res.json(rows.map(rowToCard))
  } catch (err) {
    failFrom(res, err)
  }
})

// Idempotent upsert of one opening's cards. Never touches other openings:
// the openingId from the URL is stamped on every row.
router.put('/:openingId', async (req, res) => {
  try {
    const openingId = String(req.params.openingId ?? '')
    if (!openingId) return fail(res, 400, 'openingId is required', 'invalid_request')

    const cards = Array.isArray(req.body?.cards) ? req.body.cards : []
    if (cards.length === 0) return res.json({ ok: true, count: 0 })

    const usable = cards.filter((c) => c?.key && c?.fen && c?.expectedSan)
    if (usable.length === 0) return res.json({ ok: true, count: 0 })

    const count = await tx(async (client) => {
      let n = 0
      for (const c of usable) {
        await client.query(
          `INSERT INTO cards
             (user_id, key, opening_id, fen, expected_san, due_at, interval_days,
              ease, reps, lapses, last_grade, last_reviewed_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           ON CONFLICT (user_id, key) DO UPDATE SET
             opening_id       = excluded.opening_id,
             fen              = excluded.fen,
             expected_san     = excluded.expected_san,
             due_at           = excluded.due_at,
             interval_days    = excluded.interval_days,
             ease             = excluded.ease,
             reps             = excluded.reps,
             lapses           = excluded.lapses,
             last_grade       = excluded.last_grade,
             last_reviewed_at = excluded.last_reviewed_at`,
          [
            req.userId,
            String(c.key),
            openingId, // URL wins so a client bug can't write into another opening
            String(c.fen),
            String(c.expectedSan),
            toInt(c.dueAt, nowMs()),
            Number(c.intervalDays ?? 0),
            Number(c.ease ?? 2.5),
            toInt(c.reps, 0),
            toInt(c.lapses, 0),
            c.lastGrade == null ? null : toInt(c.lastGrade, 0),
            c.lastReviewedAt == null ? null : toInt(c.lastReviewedAt, 0),
          ],
        )
        n++
      }
      return n
    })

    res.json({ ok: true, count })
  } catch (err) {
    failFrom(res, err)
  }
})

// Apply grades to existing cards and append to the review log.
// Unknown keys are skipped (never fabricate a stub card for another user).
router.post('/review', async (req, res) => {
  try {
    const results = Array.isArray(req.body?.results) ? req.body.results : []
    if (results.length === 0) return res.json({ ok: true, reviewed: 0, skipped: 0 })

    const now = nowMs()
    const outcome = await tx(async (client) => {
      let reviewed = 0
      let skipped = 0
      for (const r of results) {
        const key = String(r?.key ?? '')
        const grade = toInt(r?.grade, 0)
        if (!key || grade < 1 || grade > 4) {
          skipped++
          continue
        }

        const { rows } = await client.query(
          'SELECT * FROM cards WHERE user_id = $1 AND key = $2',
          [req.userId, key],
        )
        const row = rows[0]
        if (!row) {
          skipped++
          continue
        }

        const next = applyReview(rowToCard(row), grade, now)
        await client.query(
          `UPDATE cards SET
             due_at = $3, interval_days = $4, ease = $5, reps = $6, lapses = $7,
             last_grade = $8, last_reviewed_at = $9
           WHERE user_id = $1 AND key = $2`,
          [
            req.userId,
            key,
            next.dueAt,
            next.intervalDays,
            next.ease,
            next.reps,
            next.lapses,
            next.lastGrade,
            next.lastReviewedAt,
          ],
        )
        await client.query(
          `INSERT INTO reviews (user_id, card_key, opening_id, grade, ms, reviewed_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [req.userId, key, next.openingId, grade, toInt(r?.ms, 0), now],
        )
        reviewed++
      }
      return { reviewed, skipped }
    })

    res.json({ ok: true, ...outcome })
  } catch (err) {
    failFrom(res, err)
  }
})

// Wipe card progress for one opening, or everything when openingId is null.
// The reviews table is a historical log — deliberately left alone.
router.post('/reset', async (req, res) => {
  try {
    const openingId = req.body?.openingId ?? null
    if (openingId == null) {
      await query('DELETE FROM cards WHERE user_id = $1', [req.userId])
      await query('DELETE FROM training_state WHERE user_id = $1', [req.userId])
    } else {
      await query('DELETE FROM cards WHERE user_id = $1 AND opening_id = $2', [
        req.userId,
        String(openingId),
      ])
    }
    res.json({ ok: true })
  } catch (err) {
    failFrom(res, err)
  }
})

function toInt(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n) : fallback
}

export default router
