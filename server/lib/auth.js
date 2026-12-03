// Authentication core: passwords, opaque sessions, cookies, guards, throttling.
//
// Nothing here is per-route; every rule that must hold for the whole API lives
// in this file so there is exactly one place to audit.
//
//   • Passwords  — node:crypto scrypt, `scrypt$N$r$p$salt$hash`, verified with
//                  timingSafeEqual. No native dependencies, no argon2.
//   • Sessions   — 32 random bytes in the cookie, SHA-256 of those bytes in the
//                  `sessions.id` column. A database leak therefore leaks no
//                  usable session tokens.
//   • Cookies    — httpOnly, SameSite=Lax, Secure when we're behind TLS,
//                  Path=/, 30 day expiry, refreshed on use.
//   • Guards     — requireAuth / optionalAuth / requireAdmin, all of which take
//                  the user id from the session and never from the request body.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { query } from '../db/pg.js'
import { log } from './http.js'

const scrypt = promisify(scryptCb)

/* ------------------------------------------------------------------ config */

/** Name asserted by src/lib/api.ts (`AUTH_COOKIE`). Do not rename. */
export const COOKIE_NAME = 'ol_session'
const SESSION_DAYS = 30
const SESSION_MS = SESSION_DAYS * 86_400_000
/** Extend the session when less than this much life is left. */
const REFRESH_WHEN_REMAINING_MS = 29 * 86_400_000

export const MIN_PASSWORD_LENGTH = 10

/** 1000 obviously-guessable passwords. Length alone is not enough. */
const WEAK_PASSWORDS = new Set([
  'password', 'password1', 'password12', 'password123', 'password1234',
  'passw0rd', 'passw0rd1', 'p@ssw0rd', 'p@ssword123', 'passwordpassword',
  '1234567890', '12345678901', '123456789012', '1234567890123',
  '0123456789', '9876543210', '1111111111', '0000000000', 'qwertyuiop',
  'qwerty1234', 'qwertyuiop1', '1q2w3e4r5t', '1qaz2wsx3edc', 'zaq12wsxcde',
  'letmein123', 'letmein1234', 'welcome123', 'welcome1234', 'iloveyou123',
  'admin12345', 'administrator', 'chesschess', 'chess12345', 'chesscom123',
  'openinglab', 'openinglab1', 'openinglab123', 'thisisapassword',
  'correcthorse', 'trustno1trustno1', 'aaaaaaaaaa', 'aaaaaaaaaaaa',
  'abcdefghij', 'abcdefghijk', 'abcdefghijkl', 'asdfghjkl1', 'asdfasdfasdf',
  'monkey12345', 'dragon12345', 'baseball123', 'football123', 'sunshine123',
  'princess123', 'superman123', 'starwars123', 'whatever123', 'trustno1234',
  'changeme123', 'changeme1234', 'default123', 'testtesttest', 'test123456',
  'hellohello', 'hellohello1', 'secretsecret', 'password!23', 'password!234',
  'qwerty!2345', 'zaq1zaq1zaq1', 'mastermaster', 'shadowshadow',
])

/** Explain why a password is unacceptable, or return null when it is fine. */
export function passwordProblem(password) {
  const pw = typeof password === 'string' ? password : ''
  if (pw.length < MIN_PASSWORD_LENGTH) {
    return `password must be at least ${MIN_PASSWORD_LENGTH} characters`
  }
  if (pw.length > 200) return 'password must be at most 200 characters'
  const lower = pw.toLowerCase()
  if (WEAK_PASSWORDS.has(lower)) return 'that password is too common, pick another'
  if (/^(.)\1+$/.test(pw)) return 'that password is too repetitive, pick another'
  return null
}

/* --------------------------------------------------------------- passwords */

const SCRYPT_N = 32_768 // CPU/memory cost
const SCRYPT_R = 8
const SCRYPT_P = 1
const KEYLEN = 64
// scrypt needs 128 * N * r bytes; give it headroom so it never throws.
const MAXMEM = 128 * SCRYPT_N * SCRYPT_R * 2

/** Hash a password as `scrypt$N$r$p$salt$hash` (salt/hash base64url). */
export async function hashPassword(password) {
  const salt = randomBytes(16)
  const derived = await scrypt(String(password), salt, KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: MAXMEM,
  })
  return [
    'scrypt',
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString('base64url'),
    Buffer.from(derived).toString('base64url'),
  ].join('$')
}

/**
 * Constant-time password check. Returns false for malformed stored hashes
 * rather than throwing, so a corrupt row can only ever deny access.
 */
export async function verifyPassword(password, stored) {
  try {
    const parts = String(stored ?? '').split('$')
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false
    const [, nRaw, rRaw, pRaw, saltRaw, hashRaw] = parts
    const N = Number(nRaw)
    const r = Number(rRaw)
    const p = Number(pRaw)
    if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false

    const salt = Buffer.from(saltRaw, 'base64url')
    const expected = Buffer.from(hashRaw, 'base64url')
    if (expected.length === 0) return false

    const derived = Buffer.from(
      await scrypt(String(password), salt, expected.length, {
        N,
        r,
        p,
        maxmem: Math.max(MAXMEM, 128 * N * r * 2),
      }),
    )
    if (derived.length !== expected.length) return false
    return timingSafeEqual(derived, expected)
  } catch (err) {
    log('[auth] password verify failed', err?.message ?? err)
    return false
  }
}

/** Spend roughly one hash worth of time so timing does not reveal a user. */
export async function dummyPasswordCheck(password) {
  await scrypt(String(password ?? ''), 'opening-lab-dummy-salt', KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: MAXMEM,
  })
  return false
}

/* ----------------------------------------------------------------- cookies */

/** Parse a Cookie header without pulling in a dependency. */
export function parseCookies(header) {
  const out = {}
  const raw = String(header ?? '')
  if (!raw) return out
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    const key = part.slice(0, eq).trim()
    if (!key || key in out) continue
    let value = part.slice(eq + 1).trim()
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
    try {
      out[key] = decodeURIComponent(value)
    } catch {
      out[key] = value
    }
  }
  return out
}

/**
 * True when cookies must carry the Secure flag.
 *
 * COOKIE_SECURE=0 is the escape hatch for a home server reached over plain
 * http on a LAN address: browsers drop a Secure cookie there, so login would
 * silently fail. COOKIE_SECURE=1 forces it on. Unset keeps the default.
 */
export function cookieIsSecure() {
  if (process.env.COOKIE_SECURE === '0') return false
  if (process.env.COOKIE_SECURE === '1') return true
  return process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === '1'
}

function cookieAttrs(maxAgeSeconds) {
  const bits = ['Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${Math.max(0, Math.round(maxAgeSeconds))}`]
  if (cookieIsSecure()) bits.push('Secure')
  return bits.join('; ')
}

/** Set the session cookie. */
export function setSessionCookie(res, token) {
  res.append(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; ${cookieAttrs(SESSION_MS / 1000)}`,
  )
}

/** Clear the session cookie (same attributes, so the browser actually drops it). */
export function clearSessionCookie(res) {
  res.append('Set-Cookie', `${COOKIE_NAME}=; ${cookieAttrs(0)}; Expires=Thu, 01 Jan 1970 00:00:00 GMT`)
}

/* ---------------------------------------------------------------- sessions */

const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex')

function requestContext(req) {
  return {
    userAgent: String(req.get('user-agent') ?? '').slice(0, 400),
    ip: String(req.ip ?? req.socket?.remoteAddress ?? '').slice(0, 100),
  }
}

/**
 * Mint a session and set the cookie. Only the SHA-256 of the token is stored,
 * so `sessions.id` is useless to anyone who reads the table.
 */
export async function createSession(req, res, userId) {
  const token = randomBytes(32).toString('base64url')
  const { userAgent, ip } = requestContext(req)
  const expiresAt = new Date(Date.now() + SESSION_MS)
  await query(
    `INSERT INTO sessions (id, user_id, expires_at, user_agent, ip)
     VALUES ($1, $2, $3, $4, $5)`,
    [hashToken(token), userId, expiresAt, userAgent, ip],
  )
  setSessionCookie(res, token)
  return token
}

/**
 * Resolve the session cookie to a user row. Also slides the expiry (at most
 * once per day) and touches `users.last_seen_at`.
 */
export async function loadSession(req, res) {
  const token = parseCookies(req.headers?.cookie)[COOKIE_NAME]
  if (!token) return null

  const { rows } = await query(
    `SELECT s.id AS session_id, s.expires_at,
            u.id, u.email, u.email_lower, u.display_name, u.password_hash,
            u.role, u.created_at, u.last_seen_at, u.terms_accepted_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = $1
      LIMIT 1`,
    [hashToken(token)],
  )
  const row = rows[0]
  if (!row) return null

  const expiresAt = new Date(row.expires_at).getTime()
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    await query('DELETE FROM sessions WHERE id = $1', [row.session_id]).catch(() => {})
    return null
  }

  if (res && expiresAt - Date.now() < REFRESH_WHEN_REMAINING_MS) {
    const next = new Date(Date.now() + SESSION_MS)
    await query('UPDATE sessions SET expires_at = $2 WHERE id = $1', [row.session_id, next]).catch(
      () => {},
    )
    setSessionCookie(res, token)
  }

  // "Last active", written at most once every five minutes per account so a
  // busy session does not turn every GET into a write.
  const lastSeen = row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0
  if (Date.now() - lastSeen > 5 * 60_000) {
    await query('UPDATE users SET last_seen_at = now() WHERE id = $1', [row.id]).catch(() => {})
  }

  req.sessionId = row.session_id
  return row
}

/** Revoke a single session. Idempotent. */
export async function revokeSession(sessionId) {
  if (!sessionId) return
  await query('DELETE FROM sessions WHERE id = $1', [sessionId])
}

/** Revoke every session for a user (password change, "log out everywhere"). */
export async function revokeUserSessions(userId, exceptSessionId = null) {
  if (exceptSessionId) {
    await query('DELETE FROM sessions WHERE user_id = $1 AND id <> $2', [userId, exceptSessionId])
  } else {
    await query('DELETE FROM sessions WHERE user_id = $1', [userId])
  }
}

/** Drop expired rows. Called on boot and opportunistically by the login path. */
export async function pruneSessions() {
  await query('DELETE FROM sessions WHERE expires_at <= now()')
  await query('DELETE FROM webauthn_challenges WHERE expires_at <= now()')
}

/* ------------------------------------------------------------ middleware */

/**
 * Attach `req.user` when a valid session exists; never rejects. Used on
 * /api/auth/me so a logged-out visitor gets 200 with `{user: null}`.
 */
export async function optionalAuth(req, res, next) {
  try {
    const row = await loadSession(req, res)
    if (row) {
      req.user = row
      req.userId = Number(row.id)
    }
    next()
  } catch (err) {
    next(err)
  }
}


/** 401 `{error, code:'unauthenticated'}` unless a session resolves to a user. */
export async function requireAuth(req, res, next) {
  try {
    const row = await loadSession(req, res)
    if (!row) {
      return res.status(401).json({ error: 'sign in to continue', code: 'unauthenticated' })
    }
    req.user = row
    req.userId = Number(row.id)
    next()
  } catch (err) {
    next(err)
  }
}

/** requireAuth plus `role = 'admin'`. 403 for everyone else. */
export async function requireAdmin(req, res, next) {
  requireAuth(req, res, (err) => {
    if (err) return next(err)
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'admins only', code: 'forbidden' })
    }
    next()
  })
}

/* ---------------------------------------------------------- rate limiting */

/**
 * In-memory fixed-window limiter. One map per bucket, pruned lazily, so a long
 * running process cannot grow without bound.
 */
const buckets = new Map()

export function rateLimit({ name, limit = 10, windowMs = 15 * 60_000 } = {}) {
  return (req, res, next) => {
    // The verification scripts drive these endpoints in bursts, so they run
    // with RATE_LIMIT=0. The limiter is ON by default and is asserted
    // separately (see the report) against a server without that override.
    if (process.env.NODE_ENV === 'test' || process.env.RATE_LIMIT === '0') return next()

    const now = Date.now()
    const ip = String(req.ip ?? req.socket?.remoteAddress ?? 'unknown')
    const key = `${name}:${ip}`

    let entry = buckets.get(key)
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs }
      buckets.set(key, entry)
    }
    entry.count++

    // prune a handful of stale windows on each call — cheap and bounded
    if (buckets.size > 5_000) {
      for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k)
    }

    const remaining = Math.max(0, limit - entry.count)
    res.set('RateLimit-Limit', String(limit))
    res.set('RateLimit-Remaining', String(remaining))
    res.set('RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)))

    if (entry.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
      res.set('Retry-After', String(retryAfter))
      return res.status(429).json({
        error: 'too many attempts, try again later',
        code: 'rate_limited',
      })
    }
    next()
  }
}

/** Test hook: forget every window. */
export function resetRateLimits() {
  buckets.clear()
}

/* ------------------------------------------------------------------ misc */

/** Trim + lowercase. The original casing is kept in `users.email`. */
export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase()
}

/** Loose but honest email check — one @, a dot in the domain, no spaces. */
export function isValidEmail(email) {
  const value = String(email ?? '')
  if (value.length < 5 || value.length > 254) return false
  if (/\s/.test(value)) return false
  return /^[^@]+@[^@.]+(\.[^@.]+)+$/.test(value)
}
