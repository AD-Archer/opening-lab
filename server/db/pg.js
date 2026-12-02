// PostgreSQL pool + schema bootstrap. Replaces the old node:sqlite module.
//
// Every query in the app takes a userId and scopes on it. There is deliberately
// no "find all cards" helper without a user, so a missing scope is a type/signature
// error rather than a silent data leak.
import pg from 'pg'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ?? 'postgres://opening_lab:devpassword@127.0.0.1:5432/opening_lab',
  max: Number(process.env.PGPOOL_MAX ?? 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  // managed providers (and the docker image) usually need TLS
  ssl: process.env.PGSSL === 'require' ? { rejectUnauthorized: false } : undefined,
})

pool.on('error', (err) => console.error('[pg] idle client error', err.message))

export const query = (text, params) => pool.query(text, params)

/** Run a function inside a transaction. */
export async function tx(fn) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const out = await fn(client)
    await client.query('COMMIT')
    return out
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

export async function migrate() {
  const sql = readFileSync(resolve(here, 'schema.sql'), 'utf8')
  await pool.query(sql)
  // an admin exists so someone can triage opening requests
  if (process.env.ADMIN_EMAIL) {
    await pool.query(
      `UPDATE users SET role = 'admin' WHERE email_lower = lower($1)`,
      [process.env.ADMIN_EMAIL],
    )
  }
  return true
}

export async function healthCheck() {
  const { rows } = await pool.query('SELECT 1 AS ok')
  return rows[0]?.ok === 1
}

/* ------------------------------------------------------------ row mapping */

/** cards row -> CardState shape used by the client */
export const rowToCard = (r) => ({
  key: r.key,
  openingId: r.opening_id,
  fen: r.fen,
  expectedSan: r.expected_san,
  dueAt: Number(r.due_at),
  intervalDays: r.interval_days,
  ease: r.ease,
  reps: r.reps,
  lapses: r.lapses,
  lastGrade: r.last_grade,
  lastReviewedAt: r.last_reviewed_at === null ? null : Number(r.last_reviewed_at),
})

/** games row -> GameRecord shape used by the client */
export const rowToGame = (r) => ({
  id: r.id,
  source: r.source,
  url: r.url,
  playedAt: Number(r.played_at),
  white: r.white,
  black: r.black,
  result: r.result,
  userColor: r.user_color,
  userResult: r.user_result,
  eco: r.eco,
  openingName: r.opening_name,
  moves: r.moves ?? [],
  timeClass: r.time_class,
  userRating: r.user_rating,
  opponentRating: r.opponent_rating,
})

export const rowToUser = (r) => ({
  id: Number(r.id),
  email: r.email,
  displayName: r.display_name,
  role: r.role,
  createdAt: r.created_at,
  hasPassword: !!r.password_hash,
  termsAcceptedAt: r.terms_accepted_at ?? null,
  hasAcceptedTerms: !!r.terms_accepted_at,
})
