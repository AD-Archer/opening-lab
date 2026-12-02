// One-shot SQLite -> PostgreSQL migration for a single account.
//
//   node server/db/migrate-sqlite.js --user=you@example.com [--db=path] [--dry-run]
//
// The old dev database (data/opening-lab.db, node:sqlite) was single-user, so
// every row belongs to the account named by --user. Nothing here runs on boot —
// this script is only ever invoked by hand, and it is safe to re-run: cards and
// games upsert, settings overwrite, and imports are appended once per run.
//
// The user must already exist (register first, then run this).
import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool, tx } from './pg.js'

const here = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(here, '../..')

function arg(name, fallback = null) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}
const hasFlag = (name) => process.argv.includes(`--${name}`)

const email = String(arg('user', '')).trim().toLowerCase()
const dbPath = resolve(projectRoot, arg('db', 'data/opening-lab.db'))
const dryRun = hasFlag('dry-run')

// `inserted` counts rows actually written; `seen` counts source rows read.
const counts = { settings: 0, cards: 0, reviews: 0, games: 0, imports: 0 }
const seen = { settings: 0, cards: 0, reviews: 0, games: 0, imports: 0 }
const skipped = []

function log(...args) {
  console.log(...args)
}

/** Read every row of a table, tolerating a table that does not exist. */
function readAll(db, table) {
  try {
    return db.prepare(`SELECT * FROM ${table}`).all()
  } catch {
    skipped.push(`${table} (no such table)`)
    return []
  }
}

async function main() {
  if (!email) {
    console.error('usage: node server/db/migrate-sqlite.js --user=you@example.com [--db=path] [--dry-run]')
    process.exit(2)
  }
  if (!existsSync(dbPath)) {
    console.error(`no SQLite database at ${dbPath} — nothing to migrate`)
    process.exit(2)
  }

  const { rows: userRows } = await pool.query(
    'SELECT id, email FROM users WHERE email_lower = $1',
    [email],
  )
  const user = userRows[0]
  if (!user) {
    console.error(`no account for ${email} — register it first, then re-run this script`)
    process.exit(2)
  }
  const userId = Number(user.id)
  log(`migrating ${dbPath}\n  -> postgres user ${userId} <${user.email}>${dryRun ? '  [dry run]' : ''}\n`)

  const db = new DatabaseSync(dbPath, { readOnly: true })
  const settings = readAll(db, 'settings')
  const cards = readAll(db, 'cards')
  const reviews = readAll(db, 'reviews')
  const games = readAll(db, 'games')
  const imports = readAll(db, 'imports')
  db.close()

  seen.settings = settings.length
  seen.cards = cards.length
  seen.reviews = reviews.length
  seen.games = games.length
  seen.imports = imports.length

  log(
    `found: ${settings.length} settings, ${cards.length} cards, ${reviews.length} reviews, ` +
      `${games.length} games, ${imports.length} imports`,
  )

  if (dryRun) {
    skipped.length && log(`skipped: ${skipped.join(', ')}`)
    log('\ndry run — nothing written')
    await pool.end()
    return
  }

  await tx(async (client) => {
    // ---- settings ---------------------------------------------------------
    for (const row of settings) {
      let value = row.value
      try {
        value = JSON.parse(row.value)
      } catch {
        /* stored as a bare string */
      }
      // Internal bookkeeping keys from the old boot path are not settings.
      if (String(row.key).startsWith('__')) continue
      await client.query(
        `INSERT INTO settings (user_id, key, value) VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`,
        [userId, row.key, JSON.stringify(value)],
      )
      counts.settings++
    }

    // ---- cards ------------------------------------------------------------
    for (const row of cards) {
      await client.query(
        `INSERT INTO cards
           (user_id, key, opening_id, fen, expected_san, due_at, interval_days, ease,
            reps, lapses, last_grade, last_reviewed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (user_id, key) DO UPDATE SET
           opening_id = excluded.opening_id,
           fen = excluded.fen,
           expected_san = excluded.expected_san,
           due_at = excluded.due_at,
           interval_days = excluded.interval_days,
           ease = excluded.ease,
           reps = excluded.reps,
           lapses = excluded.lapses,
           last_grade = excluded.last_grade,
           last_reviewed_at = excluded.last_reviewed_at`,
        [
          userId,
          row.key,
          row.opening_id,
          row.fen,
          row.expected_san,
          Number(row.due_at ?? 0),
          Number(row.interval_days ?? 0),
          Number(row.ease ?? 2.5),
          Number(row.reps ?? 0),
          Number(row.lapses ?? 0),
          row.last_grade == null ? null : Number(row.last_grade),
          row.last_reviewed_at == null ? null : Number(row.last_reviewed_at),
        ],
      )
      counts.cards++
    }

    // ---- reviews (append-only log) ---------------------------------------
    // The log has no natural key, but a re-run must not duplicate history, so
    // the insert is guarded by an equivalent-row lookup.
    for (const row of reviews) {
      const { rowCount } = await client.query(
        `INSERT INTO reviews (user_id, card_key, opening_id, grade, ms, reviewed_at)
         SELECT $1,$2,$3,$4,$5,$6
          WHERE NOT EXISTS (
            SELECT 1 FROM reviews
             WHERE user_id = $1 AND card_key = $2 AND reviewed_at = $6 AND grade = $4
          )`,
        [
          userId,
          row.card_key,
          row.opening_id,
          Number(row.grade ?? 0),
          Number(row.ms ?? 0),
          Number(row.reviewed_at ?? 0),
        ],
      )
      counts.reviews += Number(rowCount ?? 0)
    }

    // ---- games ------------------------------------------------------------
    for (const row of games) {
      let moves = row.moves
      if (typeof moves === 'string') {
        try {
          moves = JSON.parse(moves)
        } catch {
          moves = []
        }
      }
      const { rowCount } = await client.query(
        `INSERT INTO games
           (user_id, id, source, url, played_at, white, black, result, user_color,
            user_result, eco, opening_name, moves, time_class, user_rating,
            opponent_rating, imported_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,$16,$17)
         ON CONFLICT (user_id, id) DO NOTHING`,
        [
          userId,
          row.id,
          row.source,
          row.url ?? '',
          Number(row.played_at ?? 0),
          row.white ?? '',
          row.black ?? '',
          row.result ?? '*',
          row.user_color ?? 'white',
          row.user_result ?? 'draw',
          row.eco ?? '',
          row.opening_name ?? '',
          JSON.stringify(Array.isArray(moves) ? moves : []),
          row.time_class ?? '',
          row.user_rating == null ? null : Number(row.user_rating),
          row.opponent_rating == null ? null : Number(row.opponent_rating),
          Number(row.imported_at ?? Date.now()),
        ],
      )
      // ON CONFLICT DO NOTHING: a game already present is not "imported".
      if (Number(rowCount) > 0) counts.games++
    }

    // ---- imports (history) -----------------------------------------------
    for (const row of imports) {
      const { rowCount } = await client.query(
        `INSERT INTO imports (user_id, source, username, games, imported_at)
         SELECT $1,$2,$3,$4,$5
          WHERE NOT EXISTS (
            SELECT 1 FROM imports
             WHERE user_id = $1 AND source = $2 AND username = $3 AND imported_at = $5
          )`,
        [
          userId,
          row.source,
          row.username,
          Number(row.games ?? 0),
          Number(row.imported_at ?? Date.now()),
        ],
      )
      counts.imports += Number(rowCount ?? 0)
    }
  })

  // The newest import tells us which opening was last drilled, approximately.
  const { rows: lastReview } = await pool.query(
    'SELECT opening_id, reviewed_at FROM reviews WHERE user_id = $1 ORDER BY reviewed_at DESC LIMIT 1',
    [userId],
  )
  if (lastReview[0]) {
    await pool.query(
      `INSERT INTO training_state (user_id, last_opening_id, last_mode, last_trained_at, updated_at)
       VALUES ($1, $2, 'guided', $3, now())
       ON CONFLICT (user_id) DO UPDATE SET
         last_opening_id = excluded.last_opening_id,
         last_trained_at = excluded.last_trained_at,
         updated_at = now()`,
      [userId, lastReview[0].opening_id, Number(lastReview[0].reviewed_at)],
    )
  }

  log('\nimported (written / read from SQLite):')
  for (const table of Object.keys(counts)) {
    log(`  ${table.padEnd(8)} ${String(counts[table]).padEnd(6)} / ${seen[table]}`)
  }
  if (skipped.length) log(`\nskipped: ${skipped.join(', ')}`)
  log('\ndone')

  await pool.end()
}

main().catch(async (err) => {
  console.error('[migrate-sqlite]', err)
  await pool.end().catch(() => {})
  process.exit(1)
})
