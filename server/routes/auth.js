// Auth routes: password register/login, opaque sessions, profile, password
// change, and the full WebAuthn passkey surface.
//
// Shape notes for the client:
//   • POST /auth/register        {email, password, displayName?} -> {user}
//   • POST /auth/login           {email, password}               -> {user}
//   • POST /auth/logout                                          -> {ok:true}
//   • GET  /auth/me                                              -> {user|null}
//   • PUT  /auth/profile         {displayName?, email?}           -> {user}
//   • POST /auth/password        {currentPassword?, newPassword}  -> {ok:true}
//   • POST /auth/accept-terms                                    -> {user}
//
// Registration takes an optional `acceptedTerms` flag: when the sign-up form
// carried a ticked consent box, the timestamp is written in the same INSERT so
// the new account never has to pass through the consent gate.
//
// Passkey option endpoints answer with the WebAuthn options object itself, and
// additionally nest a copy under `options` plus a `challengeId`. The ceremony
// result must be posted back with that `challengeId` (or it is matched to the
// newest outstanding challenge), which is how the challenge is consumed
// exactly once.
import express from 'express'
import { randomBytes } from 'node:crypto'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { query, rowToUser, tx } from '../db/pg.js'
import {
  COOKIE_NAME,
  createSession,
  clearSessionCookie,
  dummyPasswordCheck,
  hashPassword,
  isValidEmail,
  loadSession,
  normalizeEmail,
  passwordProblem,
  pruneSessions,
  rateLimit,
  requireAuth,
  revokeSession,
  revokeUserSessions,
  verifyPassword,
} from '../lib/auth.js'
import { fail, failFrom, log } from '../lib/http.js'

const router = express.Router()

const CHALLENGE_TTL_MS = 5 * 60_000
const RP_NAME = 'Opening Lab'
const RP_ID = process.env.WEBAUTHN_RP_ID || 'localhost'
const ORIGIN = process.env.WEBAUTHN_ORIGIN || 'http://localhost:8787'
const ORIGINS = ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)

const limiter = (name, limit, windowMs) => rateLimit({ name, limit, windowMs })
const loginLimit = limiter('login', 10, 15 * 60_000)
const registerLimit = limiter('register', 10, 15 * 60_000)
const passkeyLimit = limiter('passkey', 20, 15 * 60_000)

/* --------------------------------------------------------------- helpers */

const USER_COLUMNS =
  'id, email, email_lower, display_name, password_hash, role, created_at, last_seen_at, terms_accepted_at'

async function findUserByEmail(emailLower) {
  const { rows } = await query(`SELECT ${USER_COLUMNS} FROM users WHERE email_lower = $1 LIMIT 1`, [
    emailLower,
  ])
  return rows[0] ?? null
}

async function findUserById(id) {
  const { rows } = await query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1 LIMIT 1`, [id])
  return rows[0] ?? null
}

/** Persist a WebAuthn challenge, returning the row id the client echoes back. */
async function storeChallenge(userId, challenge, kind) {
  const id = randomBytes(16).toString('base64url')
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS)
  await query(
    `INSERT INTO webauthn_challenges (id, user_id, challenge, kind, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, userId ?? null, challenge, kind, expiresAt],
  )
  // Opportunistic cleanup; this table is only ever a few rows.
  await query('DELETE FROM webauthn_challenges WHERE expires_at <= now()').catch(() => {})
  return id
}

/**
 * Take (and delete, i.e. consume exactly once) one outstanding challenge.
 *
 * When the client echoes a `challengeId` we honour it and check ownership;
 * otherwise we fall back to the newest unexpired challenge of that kind, which
 * keeps a browser that does not send the id working.
 */
async function takeChallenge({ challengeId, userId, kind }) {
  const scope = userId ?? null
  // A registration challenge belongs to exactly one account. A login challenge
  // issued for a discoverable (usernameless) request has no user_id at all, so
  // it may be claimed by whoever proves the credential — or by that account.
  const ownerClause =
    kind === 'register' ? 'user_id = $2' : '(user_id IS NULL OR user_id = $2)'

  if (challengeId) {
    const { rows } = await query(
      `DELETE FROM webauthn_challenges
        WHERE id = $1 AND kind = $3 AND expires_at > now() AND ${ownerClause}
        RETURNING challenge`,
      [String(challengeId), scope, kind],
    )
    // An explicit id that does not match is a stale or forged handle: fail
    // closed instead of quietly using some other row.
    return rows[0]?.challenge ?? null
  }

  const { rows } = await query(
    `DELETE FROM webauthn_challenges
      WHERE id = (
        SELECT id FROM webauthn_challenges
         WHERE kind = $2 AND expires_at > now() AND ${ownerClause.replaceAll('$2', '$1')}
         ORDER BY expires_at DESC LIMIT 1)
      RETURNING challenge`,
    [scope, kind],
  )
  return rows[0]?.challenge ?? null
}

/** Accept either the raw assertion/attestation JSON or `{response|credential}`. */
function credentialFromBody(body) {
  if (body && typeof body === 'object' && body.id && (body.rawId || body.response)) return body
  const inner = body?.response ?? body?.credential ?? body?.attestation ?? null
  if (inner && typeof inner === 'object' && inner.id) return inner
  return null
}

const asString = (v, max = 200) => String(v ?? '').trim().slice(0, max)

/* ------------------------------------------------------------ registration */

router.post('/register', registerLimit, async (req, res) => {
  try {
    // Validated before any truncation, so a 300-character "email" is rejected
    // instead of being silently cut down into a valid one.
    const email = String(req.body?.email ?? '').trim()
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    const displayName = asString(req.body?.displayName, 80)
    // Only a literal true counts, so a stray truthy string cannot imply consent.
    const acceptedTerms = req.body?.acceptedTerms === true

    if (!isValidEmail(email)) {
      return fail(res, 400, 'a valid email address is required', 'invalid_email')
    }
    const problem = passwordProblem(password)
    if (problem) return fail(res, 400, problem, 'weak_password')

    const emailLower = normalizeEmail(email)
    const existing = await findUserByEmail(emailLower)
    if (existing) {
      return fail(res, 409, 'that email cannot be used to register', 'email_taken')
    }

    const passwordHash = await hashPassword(password)

    // The very first account on an empty instance becomes the admin.
    // `ADMIN_EMAIL` (handled by migrate()) can promote others later.
    //
    // The advisory lock serialises concurrent registrations so two people
    // racing on a fresh database cannot both become "the first user".
    const user = await tx(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(919191)')
      const { rows } = await client.query(
        `INSERT INTO users
           (email, email_lower, display_name, password_hash, role, terms_accepted_at)
         VALUES ($1, $2, $3, $4,
                 CASE WHEN (SELECT COUNT(*) FROM users) = 0 THEN 'admin' ELSE 'user' END,
                 CASE WHEN $5 THEN now() ELSE NULL END)
         RETURNING ${USER_COLUMNS}`,
        [email, emailLower, displayName, passwordHash, acceptedTerms],
      )
      return rows[0]
    })

    await createSession(req, res, user.id)
    req.userId = Number(user.id)
    res.status(201).json({ user: rowToUser(user) })
  } catch (err) {
    if (err?.code === '23505') {
      return fail(res, 409, 'that email cannot be used to register', 'email_taken')
    }
    failFrom(res, err)
  }
})

router.post('/login', loginLimit, async (req, res) => {
  try {
    const email = asString(req.body?.email, 254)
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    if (!email || !password) {
      return fail(res, 400, 'email and password are required', 'invalid_credentials')
    }

    const user = await findUserByEmail(normalizeEmail(email))
    if (!user?.password_hash) {
      // Spend the same time as a real check so a missing account is not obvious.
      await dummyPasswordCheck(password)
      return fail(res, 401, 'email or password is incorrect', 'invalid_credentials')
    }

    const ok = await verifyPassword(password, user.password_hash)
    if (!ok) return fail(res, 401, 'email or password is incorrect', 'invalid_credentials')

    await pruneSessions().catch(() => {})
    await createSession(req, res, user.id)
    res.json({ user: rowToUser(user) })
  } catch (err) {
    failFrom(res, err)
  }
})

router.post('/logout', async (req, res) => {
  try {
    // No guard: logging out must work with a dead or missing session too.
    const row = await loadSession(req, res)
    if (row) await revokeSession(row.session_id)
    clearSessionCookie(res)
    res.json({ ok: true })
  } catch (err) {
    failFrom(res, err)
  }
})

/** 200 with `{user: null}` when logged out — the shell polls this on boot. */
router.get('/me', async (req, res, next) => {
  try {
    const row = await loadSession(req, res)
    res.json({ user: row ? rowToUser(row) : null })
  } catch (err) {
    next(err)
  }
})

/**
 * The consent gate. Idempotent by design: agreeing twice keeps the first
 * timestamp, so a double-submit or a refresh cannot rewrite the record.
 */
router.post('/accept-terms', requireAuth, async (req, res) => {
  try {
    const { rows } = await query(
      `UPDATE users SET terms_accepted_at = COALESCE(terms_accepted_at, now())
        WHERE id = $1 RETURNING ${USER_COLUMNS}`,
      [req.userId],
    )
    if (!rows[0]) return fail(res, 401, 'sign in to continue', 'unauthenticated')
    res.json({ user: rowToUser(rows[0]) })
  } catch (err) {
    failFrom(res, err)
  }
})

router.put('/profile', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.userId)
    if (!user) return fail(res, 401, 'sign in to continue', 'unauthenticated')

    let displayName = user.display_name
    let email = user.email
    let emailLower = user.email_lower

    if (req.body?.displayName !== undefined) {
      displayName = asString(req.body.displayName, 80)
    }
    if (req.body?.email !== undefined) {
      const nextEmail = String(req.body.email ?? '').trim()
      if (!isValidEmail(nextEmail)) {
        return fail(res, 400, 'a valid email address is required', 'invalid_email')
      }
      email = nextEmail
      emailLower = normalizeEmail(nextEmail)
      if (emailLower !== user.email_lower) {
        const clash = await findUserByEmail(emailLower)
        if (clash && Number(clash.id) !== Number(user.id)) {
          return fail(res, 409, 'that email is already in use', 'email_taken')
        }
      }
    }

    const { rows } = await query(
      `UPDATE users SET display_name = $2, email = $3, email_lower = $4
        WHERE id = $1 RETURNING ${USER_COLUMNS}`,
      [user.id, displayName, email, emailLower],
    )
    res.json({ user: rowToUser(rows[0]) })
  } catch (err) {
    if (err?.code === '23505') return fail(res, 409, 'that email is already in use', 'email_taken')
    failFrom(res, err)
  }
})

/**
 * Set or change the password. A passkey-only account has no current password
 * to prove, so `currentPassword` is only required when one already exists.
 * Every other session is revoked on success.
 */
router.post('/password', requireAuth, async (req, res) => {
  try {
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : ''
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : ''

    const problem = passwordProblem(newPassword)
    if (problem) return fail(res, 400, problem, 'weak_password')

    const user = await findUserById(req.userId)
    if (!user) return fail(res, 401, 'sign in to continue', 'unauthenticated')

    if (user.password_hash) {
      if (!currentPassword) {
        return fail(res, 400, 'current password is required', 'current_password_required')
      }
      const ok = await verifyPassword(currentPassword, user.password_hash)
      if (!ok) return fail(res, 403, 'current password is incorrect', 'invalid_password')
    }

    const hash = await hashPassword(newPassword)
    await query('UPDATE users SET password_hash = $2 WHERE id = $1', [user.id, hash])
    await revokeUserSessions(user.id, req.sessionId)
    res.json({ ok: true })
  } catch (err) {
    failFrom(res, err)
  }
})

/* --------------------------------------------------------------- passkeys */

router.get('/passkeys', requireAuth, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, name, device_type, backed_up, created_at, last_used_at, transports
         FROM passkeys WHERE user_id = $1 ORDER BY created_at ASC`,
      [req.userId],
    )
    res.json({
      passkeys: rows.map((r) => ({
        id: r.id,
        name: r.name,
        deviceType: r.device_type,
        backedUp: r.backed_up,
        createdAt: r.created_at,
        lastUsedAt: r.last_used_at,
        transports: r.transports ? r.transports.split(',').filter(Boolean) : [],
      })),
    })
  } catch (err) {
    failFrom(res, err)
  }
})

/** Registration options: resident keys preferred, existing credentials excluded. */
router.post('/passkeys/register/options', requireAuth, passkeyLimit, async (req, res) => {
  try {
    const user = await findUserById(req.userId)
    if (!user) return fail(res, 401, 'sign in to continue', 'unauthenticated')

    const { rows: existing } = await query(
      'SELECT id, transports FROM passkeys WHERE user_id = $1',
      [user.id],
    )

    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: RP_ID,
      userID: Buffer.from(String(user.id)),
      userName: user.email,
      userDisplayName: user.display_name || user.email,
      attestationType: 'none',
      excludeCredentials: existing.map((r) => ({
        id: r.id,
        transports: r.transports ? r.transports.split(',').filter(Boolean) : undefined,
      })),
      // Discoverable: the credential has to be findable without a username.
      authenticatorSelection: {
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'preferred',
      },
    })

    const challengeId = await storeChallenge(user.id, options.challenge, 'register')
    res.json({ ...options, options, challengeId })
  } catch (err) {
    failFrom(res, err)
  }
})

router.post('/passkeys/register/verify', requireAuth, passkeyLimit, async (req, res) => {
  try {
    const user = await findUserById(req.userId)
    if (!user) return fail(res, 401, 'sign in to continue', 'unauthenticated')

    const response = credentialFromBody(req.body)
    if (!response) return fail(res, 400, 'a WebAuthn registration response is required', 'invalid_request')

    const expectedChallenge = await takeChallenge({
      challengeId: req.body?.challengeId,
      userId: user.id,
      kind: 'register',
    })
    if (!expectedChallenge) {
      return fail(res, 400, 'registration challenge expired, try again', 'challenge_expired')
    }

    // Any throw out of the library is a bad attestation, not a server fault.
    let verification
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge,
        expectedOrigin: ORIGINS,
        expectedRPID: RP_ID,
        requireUserVerification: false,
      })
    } catch (err) {
      log('[auth] passkey registration rejected:', err?.message ?? err)
      return fail(res, 400, 'passkey registration failed verification', 'verification_failed')
    }
    if (!verification.verified || !verification.registrationInfo) {
      return fail(res, 400, 'passkey registration failed verification', 'verification_failed')
    }

    const info = verification.registrationInfo
    const credentialId = info.credential.id
    const transports = Array.isArray(response?.response?.transports)
      ? response.response.transports.filter((t) => typeof t === 'string')
      : info.credential.transports ?? []
    const name =
      asString(req.body?.deviceLabel ?? req.body?.name, 60) ||
      (info.credentialDeviceType === 'multiDevice' ? 'Passkey' : 'This device')

    const { rows } = await query(
      `INSERT INTO passkeys
         (id, user_id, public_key, counter, transports, device_type, backed_up, name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE
         SET public_key = excluded.public_key,
             counter = excluded.counter,
             transports = excluded.transports,
             device_type = excluded.device_type,
             backed_up = excluded.backed_up,
             name = excluded.name
       WHERE passkeys.user_id = excluded.user_id
       RETURNING id, name, device_type, backed_up, created_at, last_used_at`,
      [
        credentialId,
        user.id,
        Buffer.from(info.credential.publicKey),
        Number(info.credential.counter ?? 0),
        transports.join(','),
        info.credentialDeviceType,
        Boolean(info.credentialBackedUp),
        name,
      ],
    )
    if (!rows[0]) return fail(res, 409, 'that passkey is already registered', 'passkey_exists')

    res.status(201).json({
      ok: true,
      passkey: {
        id: rows[0].id,
        name: rows[0].name,
        deviceType: rows[0].device_type,
        backedUp: rows[0].backed_up,
        createdAt: rows[0].created_at,
        lastUsedAt: rows[0].last_used_at,
      },
    })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * Discoverable login: `allowCredentials` is empty so the authenticator offers
 * whatever passkey it holds. An optional email narrows the list.
 */
router.post('/passkeys/login/options', passkeyLimit, async (req, res) => {
  try {
    const email = asString(req.body?.email, 254)
    let user = null
    let allowCredentials

    if (email) {
      user = await findUserByEmail(normalizeEmail(email))
      if (user) {
        const { rows } = await query(
          'SELECT id, transports FROM passkeys WHERE user_id = $1',
          [user.id],
        )
        allowCredentials = rows.map((r) => ({
          id: r.id,
          transports: r.transports ? r.transports.split(',').filter(Boolean) : undefined,
        }))
      } else {
        // Unknown email: still hand back valid options so we don't leak accounts.
        allowCredentials = []
      }
    }

    const options = await generateAuthenticationOptions({
      rpID: RP_ID,
      // Empty array = discoverable: let the authenticator offer its passkeys.
      allowCredentials: allowCredentials ?? [],
      userVerification: 'preferred',
    })

    const challengeId = await storeChallenge(user?.id ?? null, options.challenge, 'authenticate')
    res.json({ ...options, options, challengeId })
  } catch (err) {
    failFrom(res, err)
  }
})

/** Verify an assertion, bump the counter, mint a session. */
router.post('/passkeys/login/verify', passkeyLimit, async (req, res) => {
  try {
    const response = credentialFromBody(req.body)
    if (!response?.id) {
      return fail(res, 400, 'a WebAuthn authentication response is required', 'invalid_request')
    }

    const { rows } = await query(
      `SELECT p.id, p.user_id, p.public_key, p.counter, p.transports
         FROM passkeys p WHERE p.id = $1 LIMIT 1`,
      [String(response.id)],
    )
    const passkey = rows[0]
    if (!passkey) return fail(res, 401, 'that passkey is not registered', 'unknown_credential')

    const expectedChallenge = await takeChallenge({
      challengeId: req.body?.challengeId,
      userId: passkey.user_id,
      kind: 'authenticate',
    })
    if (!expectedChallenge) {
      return fail(res, 400, 'login challenge expired, try again', 'challenge_expired')
    }

    let verification
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge,
        expectedOrigin: ORIGINS,
        expectedRPID: RP_ID,
        requireUserVerification: false,
        credential: {
          id: passkey.id,
          publicKey: new Uint8Array(passkey.public_key),
          counter: Number(passkey.counter),
          transports: passkey.transports ? passkey.transports.split(',').filter(Boolean) : undefined,
        },
      })
    } catch (err) {
      log('[auth] passkey login rejected:', err?.message ?? err)
      return fail(res, 401, 'passkey verification failed', 'verification_failed')
    }
    if (!verification.verified) {
      return fail(res, 401, 'passkey verification failed', 'verification_failed')
    }

    const info = verification.authenticationInfo
    await query(
      `UPDATE passkeys
          SET counter = $2, last_used_at = now(),
              device_type = COALESCE(NULLIF($3, ''), device_type),
              backed_up = $4
        WHERE id = $1`,
      [passkey.id, Number(info.newCounter ?? passkey.counter), info.credentialDeviceType ?? '', Boolean(info.credentialBackedUp)],
    )

    const user = await findUserById(passkey.user_id)
    if (!user) return fail(res, 401, 'account no longer exists', 'unknown_user')

    await createSession(req, res, user.id)
    res.json({ user: rowToUser(user), verified: true })
  } catch (err) {
    failFrom(res, err)
  }
})

router.put('/passkeys/:id', requireAuth, async (req, res) => {
  try {
    const name = asString(req.body?.name, 60)
    if (!name) return fail(res, 400, 'a name is required', 'invalid_request')
    const { rowCount } = await query(
      'UPDATE passkeys SET name = $3 WHERE id = $1 AND user_id = $2',
      [String(req.params.id), req.userId, name],
    )
    if (!rowCount) return fail(res, 404, 'passkey not found', 'not_found')
    res.json({ ok: true })
  } catch (err) {
    failFrom(res, err)
  }
})

/**
 * Remove a passkey — but never the last credential of a passwordless account,
 * which would lock the user out of their own data.
 */
router.delete('/passkeys/:id', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.userId)
    if (!user) return fail(res, 401, 'sign in to continue', 'unauthenticated')

    const { rows } = await query('SELECT COUNT(*)::int AS n FROM passkeys WHERE user_id = $1', [
      user.id,
    ])
    const count = rows[0]?.n ?? 0
    if (!user.password_hash && count <= 1) {
      return fail(
        res,
        409,
        'set a password before removing your only passkey, or you will lose access',
        'last_credential',
      )
    }

    const { rowCount } = await query('DELETE FROM passkeys WHERE id = $1 AND user_id = $2', [
      String(req.params.id),
      user.id,
    ])
    if (!rowCount) return fail(res, 404, 'passkey not found', 'not_found')
    res.json({ ok: true })
  } catch (err) {
    failFrom(res, err)
  }
})

/* ------------------------------------------------------------------ misc */

/** Handy for debugging a deployment: what RP/origin did we actually bind to? */
router.get('/passkeys/config', (_req, res) => {
  res.json({ rpID: RP_ID, origin: ORIGINS, cookieName: COOKIE_NAME })
})

router.use((_req, res) => fail(res, 404, 'no such auth endpoint', 'not_found'))

export default router
