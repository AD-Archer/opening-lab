// Games table: read/delete. Import lives in routes/sync.js.
// Everything is filtered on the session user; a game id is only unique per user.
import express from 'express'
import { query, rowToGame } from '../db/pg.js'
import { requireAuth } from '../lib/auth.js'
import { fail, failFrom } from '../lib/http.js'

const router = express.Router()
router.use(requireAuth)

router.get('/', async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 5000)
    const { rows } = await query(
      'SELECT * FROM games WHERE user_id = $1 ORDER BY played_at DESC LIMIT $2',
      [req.userId, limit],
    )
    res.json(rows.map(rowToGame))
  } catch (err) {
    failFrom(res, err)
  }
})

router.get('/:id', async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM games WHERE user_id = $1 AND id = $2', [
      req.userId,
      String(req.params.id),
    ])
    if (!rows[0]) return fail(res, 404, 'game not found', 'not_found')
    res.json(rowToGame(rows[0]))
  } catch (err) {
    failFrom(res, err)
  }
})

router.delete('/', async (req, res) => {
  try {
    const { rowCount } = await query('DELETE FROM games WHERE user_id = $1', [req.userId])
    res.json({ ok: true, deleted: Number(rowCount ?? 0) })
  } catch (err) {
    failFrom(res, err)
  }
})

export default router
