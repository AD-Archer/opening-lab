// Starred openings — the practice queue, scoped to the authenticated user.
//
// A star is one row in `starred_openings` and nothing more: no ordering column,
// no weight. The queue reads in the order the stars were made (newest first),
// which is the order a person actually built it in. `PUT /` replaces the whole
// set inside one transaction so a future drag-to-reorder is a single call.
//
// Every statement carries `user_id = $n` from the session, never from the body,
// so there is no query here that can touch another account's queue.
import express from 'express'
import { query, tx } from '../db/pg.js'
import { requireAuth } from '../lib/auth.js'
import { fail, failFrom } from '../lib/http.js'

const router = express.Router()
router.use(requireAuth)

/**
 * The opening library lives in the frontend bundle, so the server cannot check
 * that an id exists — only that it is shaped like one of ours (`italian-game`,
 * `sicilian-najdorf`). Bounding the length keeps a hostile client from writing
 * a kilobyte into a text column once per row.
 */
const OPENING_ID = /^[a-z0-9-]{1,64}$/

const isOpeningId = (value) => typeof value === 'string' && OPENING_ID.test(value)

/** The user's queue, newest first, as ids. */
async function readStarred(userId) {
  const { rows } = await query(
    `SELECT opening_id FROM starred_openings
      WHERE user_id = $1
      ORDER BY created_at DESC, opening_id ASC`,
    [userId],
  )
  return rows.map((r) => r.opening_id)
}

router.get('/', async (req, res) => {
  try {
    res.json({ openingIds: await readStarred(req.userId) })
  } catch (err) {
    failFrom(res, err)
  }
})

/** Star one opening. Idempotent: starring twice is still one row. */
router.put('/:openingId', async (req, res) => {
  try {
    const openingId = String(req.params.openingId ?? '')
    if (!isOpeningId(openingId)) {
      return fail(res, 400, 'openingId must match ^[a-z0-9-]{1,64}$', 'invalid_request')
    }
    await query(
      `INSERT INTO starred_openings (user_id, opening_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, opening_id) DO NOTHING`,
      [req.userId, openingId],
    )
    res.json({ starred: true })
  } catch (err) {
    failFrom(res, err)
  }
})

/** Unstar one opening. Also idempotent: removing what is not there is fine. */
router.delete('/:openingId', async (req, res) => {
  try {
    const openingId = String(req.params.openingId ?? '')
    if (!isOpeningId(openingId)) {
      return fail(res, 400, 'openingId must match ^[a-z0-9-]{1,64}$', 'invalid_request')
    }
    await query('DELETE FROM starred_openings WHERE user_id = $1 AND opening_id = $2', [
      req.userId,
      openingId,
    ])
    res.json({ starred: false })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * Replace the whole queue.
 *
 * One transaction, so a half-applied set can never be read back: delete the
 * rows that are not in the new set, then write the rest.
 *
 * The array order *is* the queue order. `created_at` is the only ordering key,
 * and `now()` is transaction time — every row in one bulk write would share it
 * and the queue would come back alphabetical. So each row is stamped a
 * millisecond earlier than the one before it: index 0 is the newest, which is
 * exactly what the caller sent and exactly what GET returns. One millisecond is
 * far finer than any human star, so this cannot collide with the single-row
 * PUT.
 *
 * A surviving star therefore takes the position it was given rather than
 * keeping its old timestamp. That is the point of the endpoint: it exists so a
 * queue can be reordered, and an order the server silently discards is worse
 * than no order at all.
 */
router.put('/', async (req, res) => {
  try {
    const raw = req.body?.openingIds
    if (!Array.isArray(raw)) {
      return fail(res, 400, 'openingIds must be an array', 'invalid_request')
    }
    const ids = [...new Set(raw)]
    if (ids.length > 200) {
      return fail(res, 400, 'at most 200 openings', 'invalid_request')
    }
    const bad = ids.find((id) => !isOpeningId(id))
    if (bad !== undefined) {
      return fail(res, 400, 'openingId must match ^[a-z0-9-]{1,64}$', 'invalid_request')
    }

    await tx(async (client) => {
      await client.query(
        `DELETE FROM starred_openings
          WHERE user_id = $1 AND opening_id <> ALL($2::text[])`,
        [req.userId, ids],
      )
      for (const [index, openingId] of ids.entries()) {
        await client.query(
          `INSERT INTO starred_openings (user_id, opening_id, created_at)
           VALUES ($1, $2, now() - ($3::int * interval '1 millisecond'))
           ON CONFLICT (user_id, opening_id) DO UPDATE SET created_at = excluded.created_at`,
          [req.userId, openingId, index],
        )
      }
    })

    res.json({ openingIds: await readStarred(req.userId) })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * Anything left over under /starred is a malformed id, not a missing endpoint.
 *
 * `../etc` arrives as *two* path segments, so it never reaches `/:openingId` and
 * would otherwise fall through to the API's 404 — which says "this endpoint does
 * not exist" about a request that very much does. A valid opening id always
 * matches `/:openingId`, so whatever lands here is an id we would have refused.
 */
router.use((_req, res) =>
  fail(res, 400, 'openingId must match ^[a-z0-9-]{1,64}$', 'invalid_request'),
)

export default router
