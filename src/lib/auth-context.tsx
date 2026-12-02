// Who is signed in. The session is an httpOnly `ol_session` cookie, so the
// client never sees a token: it asks /api/auth/me on mount and believes the
// answer. Logged out is `{ user: null }` with a 200, not a 401. A 401 later on
// means the session died mid-use, and the user is cleared so the router can
// send you back to /login.
//
// Passkey ceremonies live here rather than in api.ts: they are two round
// trips with the authenticator in between, and nothing else needs them.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser'
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser'
import { api, ApiError, setUnauthorizedHandler } from './api'
import type { PasskeyInfo, User } from './auth-types'

export interface AuthContextValue {
  user: User | null
  loading: boolean
  refresh: () => Promise<User | null>
  logout: () => Promise<void>
  setUser: (user: User | null) => void
  login: (email: string, password: string) => Promise<User>
  register: (input: { email: string; password: string; displayName?: string }) => Promise<User>
  loginWithPasskey: (email?: string) => Promise<User>
  addPasskey: (name?: string) => Promise<PasskeyInfo>
  webauthnSupported: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

// Asked once. Some embedded browsers throw on the feature probe itself.
const WEBAUTHN_SUPPORTED = (() => {
  try {
    return browserSupportsWebAuthn()
  } catch {
    return false
  }
})()

/* ------------------------------------------------------------- transport */

// Same error shape as api.ts, minus the unauthorized hook: a 401 from a
// login ceremony is a wrong passkey, not a dead session.
async function postJson<T>(path: string, body: unknown = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    let code = 'error'
    try {
      const data: unknown = await res.json()
      if (data && typeof data === 'object') {
        const { error, code: c } = data as { error?: unknown; code?: unknown }
        if (typeof error === 'string' && error) msg = error
        if (typeof c === 'string' && c) code = c
      }
    } catch {
      /* non-json error body */
    }
    throw new ApiError(res.status, msg, code)
  }
  return res.json() as Promise<T>
}

type RegisterOptions = { options: PublicKeyCredentialCreationOptionsJSON; challengeId: string }
type LoginOptions = { options: PublicKeyCredentialRequestOptionsJSON; challengeId: string }

/* -------------------------------------------------------------- provider */

export function AuthProvider({ children }: { children: ReactNode }): JSX.Element {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // StrictMode mounts twice; the first fetch is discarded, not raced.
  useEffect(() => {
    let cancelled = false
    api
      .me()
      .then((res) => {
        if (!cancelled) setUser(res.user ?? null)
      })
      .catch(() => {
        if (!cancelled) setUser(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null))
    return () => setUnauthorizedHandler(null)
  }, [])

  const refresh = useCallback(async () => {
    const res = await api.me()
    const next = res.user ?? null
    setUser(next)
    return next
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      /* a dead session still signs you out here */
    } finally {
      setUser(null)
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password })
    setUser(res.user)
    return res.user
  }, [])

  const register = useCallback(
    async (input: { email: string; password: string; displayName?: string }) => {
      const res = await api.register(input)
      setUser(res.user)
      return res.user
    },
    [],
  )

  const loginWithPasskey = useCallback(async (email?: string) => {
    const trimmed = email?.trim()
    const { options, challengeId } = await postJson<LoginOptions>(
      '/auth/passkeys/login/options',
      trimmed ? { email: trimmed } : {},
    )
    const response: AuthenticationResponseJSON = await startAuthentication({
      optionsJSON: options,
    })
    const res = await postJson<{ user: User; verified: true }>('/auth/passkeys/login/verify', {
      response,
      challengeId,
    })
    setUser(res.user)
    return res.user
  }, [])

  const addPasskey = useCallback(async (name?: string) => {
    try {
      const { options, challengeId } = await postJson<RegisterOptions>(
        '/auth/passkeys/register/options',
      )
      const response: RegistrationResponseJSON = await startRegistration({
        optionsJSON: options,
      })
      const label = name?.trim()
      const res = await postJson<{ ok: true; passkey: PasskeyInfo }>(
        '/auth/passkeys/register/verify',
        label ? { response, challengeId, name: label } : { response, challengeId },
      )
      return res.passkey
    } catch (err) {
      // This one needs a session, so a 401 means it is gone.
      if (err instanceof ApiError && err.status === 401) setUser(null)
      throw err
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refresh,
      logout,
      setUser,
      login,
      register,
      loginWithPasskey,
      addPasskey,
      webauthnSupported: WEBAUTHN_SUPPORTED,
    }),
    [user, loading, refresh, logout, login, register, loginWithPasskey, addPasskey],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/* ---------------------------------------------------------------- errors */

const API_MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match an account.",
  unknown_credential: 'No passkey is registered for that account.',
  verification_failed: "That passkey couldn't be verified. Try again, or use your password.",
  email_taken: 'An account with that email already exists.',
  last_credential: "Add a password or another passkey first, or you'll lose access to your account.",
}

// SimpleWebAuthn rethrows the browser's DOMException as a WebAuthnError that
// keeps the original name, so match on name rather than class.
const CEREMONY_MESSAGES: Record<string, string> = {
  NotAllowedError: "That was cancelled, or the device didn't respond. Try again.",
  AbortError: "That was cancelled, or the device didn't respond. Try again.",
  InvalidStateError: 'That passkey is already registered on this account.',
  SecurityError: 'Passkeys need a secure connection (https or localhost).',
}

function errorName(err: unknown): string | null {
  if (err instanceof DOMException || err instanceof Error) return err.name
  return null
}

/** Turn whatever an auth call threw into a sentence fit for the form. */
export function describeAuthError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) return 'Too many attempts — try again in a few minutes.'
    const known = API_MESSAGES[err.code]
    if (known) return known
    if (err.status === 401 || err.status === 403) return API_MESSAGES.invalid_credentials
  }
  const name = errorName(err)
  if (name && CEREMONY_MESSAGES[name]) return CEREMONY_MESSAGES[name]
  if (err instanceof Error && err.message) return err.message
  return 'Something went wrong. Try again.'
}
