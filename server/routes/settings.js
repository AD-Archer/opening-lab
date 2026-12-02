// Per-user settings. Stored as one JSONB row per key so a partial update from
// the client never has to send the whole object.
import express from 'express'
import { query, tx } from '../db/pg.js'
import { requireAuth } from '../lib/auth.js'
import { fail, failFrom } from '../lib/http.js'

const router = express.Router()

/** Keys the client knows about. Anything else is ignored, not rejected. */
const KNOWN_KEYS = new Set([
  'chesscomUsername',
  'lichessUsername',
  'soundOn',
  'boardTheme',
  'showCoordinates',
])

async function readSettings(userId) {
  const { rows } = await query('SELECT key, value FROM settings WHERE user_id = $1', [userId])
  const out = {}
  for (const row of rows) out[row.key] = row.value
  return out
}

router.get('/', requireAuth, async (req, res) => {
  try {
    res.json(await readSettings(req.userId))
  } catch (err) {
    failFrom(res, err)
  }
})

router.put('/', requireAuth, async (req, res) => {
  try {
    const patch = req.body
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      return fail(res, 400, 'a settings object is required', 'invalid_request')
    }

    const entries = Object.entries(patch).filter(([key, value]) => {
      if (!KNOWN_KEYS.has(key)) return false
      if (value === null) return true
      const t = typeof value
      return t === 'string' || t === 'number' || t === 'boolean' || t === 'object'
    })
    if (entries.length === 0) return res.json(await readSettings(req.userId))

    await tx(async (client) => {
      for (const [key, value] of entries) {
        await client.query(
          `INSERT INTO settings (user_id, key, value)
           VALUES ($1, $2, $3::jsonb)
           ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`,
          [req.userId, key, JSON.stringify(value)],
        )
      }
    })

    res.json(await readSettings(req.userId))
  } catch (err) {
    failFrom(res, err)
  }
})

export default router
