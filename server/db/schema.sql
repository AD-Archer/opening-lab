-- Opening Lab — production schema (PostgreSQL).
--
-- Everything is scoped to a user. The opening *content* (the repertoire) lives
-- in the frontend bundle, so the database only stores what is per-person:
-- review state, imported games, settings — plus accounts and feature requests.
--
-- This file is idempotent: it is applied on every boot by server/db/pg.js.

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL,
  -- citext would be nicer, but normalising in app code keeps the migration simple
  email_lower   TEXT NOT NULL UNIQUE,
  display_name  TEXT NOT NULL DEFAULT '',
  -- NULL for passkey-only accounts; argon2id hash otherwise
  password_hash TEXT,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ
);

-- Consent gate. When the account holder last agreed to the terms of service and
-- privacy policy. Nullable on purpose: accounts created before the gate existed
-- are asked once, the next time they sign in. ALTER … IF NOT EXISTS because this
-- file is applied on every boot.
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,             -- opaque random token id, hashed at rest
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL,
  user_agent  TEXT NOT NULL DEFAULT '',
  ip          TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

-- WebAuthn credentials. One row per registered authenticator.
CREATE TABLE IF NOT EXISTS passkeys (
  id            TEXT PRIMARY KEY,           -- base64url credential id
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key    BYTEA NOT NULL,
  counter       BIGINT NOT NULL DEFAULT 0,
  transports    TEXT NOT NULL DEFAULT '',
  device_type   TEXT NOT NULL DEFAULT '',
  backed_up     BOOLEAN NOT NULL DEFAULT false,
  name          TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_passkeys_user ON passkeys(user_id);

-- Short-lived challenge storage for WebAuthn ceremonies.
CREATE TABLE IF NOT EXISTS webauthn_challenges (
  id          TEXT PRIMARY KEY,
  user_id     BIGINT REFERENCES users(id) ON DELETE CASCADE,
  challenge   TEXT NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('register', 'authenticate')),
  expires_at  TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key     TEXT NOT NULL,
  value   JSONB NOT NULL,
  PRIMARY KEY (user_id, key)
);

-- one row per "position -> expected move" card
CREATE TABLE IF NOT EXISTS cards (
  user_id          BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key              TEXT NOT NULL,
  opening_id       TEXT NOT NULL,
  fen              TEXT NOT NULL,
  expected_san     TEXT NOT NULL,
  due_at           BIGINT NOT NULL,
  interval_days    DOUBLE PRECISION NOT NULL DEFAULT 0,
  ease             DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  reps             INTEGER NOT NULL DEFAULT 0,
  lapses           INTEGER NOT NULL DEFAULT 0,
  last_grade       INTEGER,
  last_reviewed_at BIGINT,
  PRIMARY KEY (user_id, key)
);
CREATE INDEX IF NOT EXISTS idx_cards_due ON cards(user_id, due_at);
CREATE INDEX IF NOT EXISTS idx_cards_opening ON cards(user_id, opening_id);

-- append-only review log
CREATE TABLE IF NOT EXISTS reviews (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_key    TEXT NOT NULL,
  opening_id  TEXT NOT NULL,
  grade       INTEGER NOT NULL,
  ms          INTEGER NOT NULL DEFAULT 0,
  reviewed_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reviews_time ON reviews(user_id, reviewed_at);
CREATE INDEX IF NOT EXISTS idx_reviews_opening ON reviews(user_id, opening_id);

CREATE TABLE IF NOT EXISTS games (
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id              TEXT NOT NULL,
  source          TEXT NOT NULL,
  url             TEXT NOT NULL DEFAULT '',
  played_at       BIGINT NOT NULL,
  white           TEXT NOT NULL,
  black           TEXT NOT NULL,
  result          TEXT NOT NULL,
  user_color      TEXT NOT NULL,
  user_result     TEXT NOT NULL,
  eco             TEXT NOT NULL DEFAULT '',
  opening_name    TEXT NOT NULL DEFAULT '',
  moves           JSONB NOT NULL DEFAULT '[]'::jsonb,
  time_class      TEXT NOT NULL DEFAULT '',
  user_rating     INTEGER,
  opponent_rating INTEGER,
  imported_at     BIGINT NOT NULL,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_games_time ON games(user_id, played_at);
CREATE INDEX IF NOT EXISTS idx_games_eco ON games(user_id, eco);

CREATE TABLE IF NOT EXISTS imports (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source      TEXT NOT NULL,
  username    TEXT NOT NULL,
  games       INTEGER NOT NULL,
  imported_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_imports_user ON imports(user_id, imported_at DESC);

-- "please add this opening" queue
CREATE TABLE IF NOT EXISTS opening_requests (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  email       TEXT NOT NULL DEFAULT '',
  opening     TEXT NOT NULL,
  side        TEXT NOT NULL DEFAULT 'white',
  reason      TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'accepted', 'declined', 'shipped')),
  admin_note  TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_requests_status ON opening_requests(status, created_at DESC);

-- Demand analytics: a request used to carry only a free-text opening name, which
-- made it impossible to answer "which openings do people actually play that
-- nobody has prep for?". These three columns add the joining key (eco) and the
-- requester's own evidence at the moment they asked.
--   eco         the ECO code the request is about, '' when the requester did not say
--   game_count  how many of the requester's games were in this opening then
--   win_rate    the requester's win rate in it then, NULL when unknown
ALTER TABLE opening_requests ADD COLUMN IF NOT EXISTS eco TEXT NOT NULL DEFAULT '';
ALTER TABLE opening_requests ADD COLUMN IF NOT EXISTS game_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE opening_requests ADD COLUMN IF NOT EXISTS win_rate INTEGER;
CREATE INDEX IF NOT EXISTS idx_requests_eco ON opening_requests(eco);
-- One open request per user per ECO. Partial so a declined request can be made
-- again, and so the empty-string bucket (no ECO given) stays free-form.
CREATE UNIQUE INDEX IF NOT EXISTS uq_requests_pending_eco
  ON opening_requests(user_id, eco)
  WHERE status = 'pending' AND eco <> '';

-- which opening the user last drilled + what we recommend — powers the home page
CREATE TABLE IF NOT EXISTS training_state (
  user_id        BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_opening_id TEXT,
  last_mode      TEXT NOT NULL DEFAULT 'guided',
  last_trained_at BIGINT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Grouped triage queue (GET /requests/groups) and the bulk routes. The grouped
-- query scans pending + accepted rows by ECO and falls back to the lowercased
-- opening name when there is no ECO; by-eco updates filter on (eco, status).
-- idx_requests_eco alone cannot narrow by status, and the name fallback has no
-- index at all.
CREATE INDEX IF NOT EXISTS idx_requests_eco_status ON opening_requests(eco, status);
CREATE INDEX IF NOT EXISTS idx_requests_open_name
  ON opening_requests (lower(trim(opening)))
  WHERE eco = '' AND status IN ('pending', 'accepted');

-- The practice queue. Starring an opening is how a person says "this is one of
-- mine, put it in front of me". Deliberately not a column on `settings`: the
-- home page reads it on every load, the library writes one row per click, and a
-- JSONB blob would make both an unpack-and-rewrite.
--
-- `created_at` is the recency key GET /api/starred orders by, so the queue reads
-- in the order it was built. `opening_id` is the same slug the frontend bundle
-- and `cards.opening_id` use; the server validates its shape but not its
-- existence, because the library only exists client-side.
CREATE TABLE IF NOT EXISTS starred_openings (
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opening_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, opening_id)
);
-- Newest-first listing for one user. The PK already covers (user_id, opening_id)
-- lookups, but not the sort GET /api/starred does.
CREATE INDEX IF NOT EXISTS idx_starred_user_recent
  ON starred_openings(user_id, created_at DESC);
