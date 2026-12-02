// SQLite storage. Uses node:sqlite (built into Node 22+, no native build step,
// no better-sqlite3, nothing to compile). One file, portable, copyable.
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.OPENING_LAB_DB ?? resolve(here, '../data/opening-lab.db')

mkdirSync(dirname(DB_PATH), { recursive: true })

export const db = new DatabaseSync(DB_PATH)
export const dbPath = DB_PATH

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- one row per "position -> expected move" card, mirroring src/lib/types CardState
CREATE TABLE IF NOT EXISTS cards (
  key             TEXT PRIMARY KEY,
  opening_id      TEXT NOT NULL,
  fen             TEXT NOT NULL,
  expected_san    TEXT NOT NULL,
  due_at          INTEGER NOT NULL,
  interval_days   REAL    NOT NULL DEFAULT 0,
  ease            REAL    NOT NULL DEFAULT 2.5,
  reps            INTEGER NOT NULL DEFAULT 0,
  lapses          INTEGER NOT NULL DEFAULT 0,
  last_grade      INTEGER,
  last_reviewed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_cards_due ON cards(due_at);
CREATE INDEX IF NOT EXISTS idx_cards_opening ON cards(opening_id);

-- append-only review log, used for streaks / accuracy / history
CREATE TABLE IF NOT EXISTS reviews (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  card_key    TEXT NOT NULL,
  opening_id  TEXT NOT NULL,
  grade       INTEGER NOT NULL,
  ms          INTEGER NOT NULL DEFAULT 0,
  reviewed_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reviews_time ON reviews(reviewed_at);
CREATE INDEX IF NOT EXISTS idx_reviews_opening ON reviews(opening_id);

CREATE TABLE IF NOT EXISTS games (
  id              TEXT PRIMARY KEY,
  source          TEXT NOT NULL,
  url             TEXT NOT NULL DEFAULT '',
  played_at       INTEGER NOT NULL,
  white           TEXT NOT NULL,
  black           TEXT NOT NULL,
  result          TEXT NOT NULL,
  user_color      TEXT NOT NULL,
  user_result     TEXT NOT NULL,
  eco             TEXT NOT NULL DEFAULT '',
  opening_name    TEXT NOT NULL DEFAULT '',
  moves           TEXT NOT NULL DEFAULT '[]',
  time_class      TEXT NOT NULL DEFAULT '',
  user_rating     INTEGER,
  opponent_rating INTEGER,
  imported_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_games_time ON games(played_at);
CREATE INDEX IF NOT EXISTS idx_games_eco ON games(eco);
CREATE INDEX IF NOT EXISTS idx_games_user_result ON games(user_result);

CREATE TABLE IF NOT EXISTS imports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  source     TEXT NOT NULL,
  username   TEXT NOT NULL,
  games      INTEGER NOT NULL,
  imported_at INTEGER NOT NULL
);
`)

export function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
  if (!row) return fallback
  try {
    return JSON.parse(row.value)
  } catch {
    return row.value
  }
}

export function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, JSON.stringify(value))
  return value
}

export function allSettings() {
  const out = {}
  for (const row of db.prepare('SELECT key, value FROM settings').all()) {
    try {
      out[row.key] = JSON.parse(row.value)
    } catch {
      out[row.key] = row.value
    }
  }
  return out
}

/** CardState row -> camelCase object expected by the client. */
export function rowToCard(r) {
  return {
    key: r.key,
    openingId: r.opening_id,
    fen: r.fen,
    expectedSan: r.expected_san,
    dueAt: r.due_at,
    intervalDays: r.interval_days,
    ease: r.ease,
    reps: r.reps,
    lapses: r.lapses,
    lastGrade: r.last_grade,
    lastReviewedAt: r.last_reviewed_at,
  }
}

export function rowToGame(r) {
  return {
    id: r.id,
    source: r.source,
    url: r.url,
    playedAt: r.played_at,
    white: r.white,
    black: r.black,
    result: r.result,
    userColor: r.user_color,
    userResult: r.user_result,
    eco: r.eco,
    openingName: r.opening_name,
    moves: JSON.parse(r.moves || '[]'),
    timeClass: r.time_class,
    userRating: r.user_rating,
    opponentRating: r.opponent_rating,
  }
}
