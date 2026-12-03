// Create an account. Email, optional display name, password twice, and the
// consent box. Validation happens on submit; the password hint is the only
// thing that updates as you type.
//
// The consent box is required and starts unticked. The flag rides along in the
// same register request, so the server stamps `terms_accepted_at` in the INSERT
// and a new account goes straight into the app instead of being bounced to the
// consent screen it just agreed to.
import { useId, useRef, useState } from 'react'
import type { FormEvent, JSX } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { PAGE_SEO, Seo } from '../components/Seo'
import { ApiError } from '../lib/api'
import { describeAuthError, useAuth } from '../lib/auth-context'
import type { User } from '../lib/auth-types'

// The sign-up request goes out directly from here rather than through the auth
// store, because it carries one extra field — `acceptedTerms` — that the shared
// `register()` signature does not take. The response is handed to `setUser`, so
// the session behaves exactly as it does after any other sign-in.
type RegisterBody = {
  email: string
  password: string
  displayName?: string
  acceptedTerms: true
}

async function postRegister(body: RegisterBody): Promise<User> {
  const res = await fetch('/api/auth/register', {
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
  const data = (await res.json()) as { user: User }
  return data.user
}

// Only follow `?next=` to a path on this site: one leading slash, never a
// protocol-relative `//host` or the `/\host` form some browsers normalise.
function safeNext(raw: string | null): string | null {
  if (!raw) return null
  const value = raw.trim()
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  return value
}

// Loose on purpose: the server decides what an email is.
function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

const MIN_PASSWORD = 10

const COMMON_PASSWORDS = new Set([
  'password',
  'password123',
  '1234567890',
  'qwertyuiop',
  'letmein123',
  'changeme123',
  'openinglab',
  'chess12345',
  'passwordpassword',
])

function isCommon(value: string): boolean {
  if (!value) return false
  return COMMON_PASSWORDS.has(value.toLowerCase()) || /^(.)\1*$/u.test(value)
}

const ERROR_LINE = 'mt-1.5 border-l-2 border-clay pl-3 font-serif text-[13px] leading-snug text-clay'
const HINT_LINE = 'mt-1.5 font-sans text-[11.5px] leading-snug font-medium text-ink-3'

type FormError = { message: string; emailTaken: boolean }

export default function Register(): JSX.Element {
  const { user, loading, setUser } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const dest = next ?? '/dashboard'
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login'

  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  // Never pre-ticked: consent has to be an act, not a default.
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [termsError, setTermsError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  // Once the confirm field has been checked (blur or submit), it re-checks live.
  const [confirmChecked, setConfirmChecked] = useState(false)
  const [error, setError] = useState<FormError | null>(null)
  const [pending, setPending] = useState(false)

  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const termsRef = useRef<HTMLInputElement>(null)

  const uid = useId()
  const ids = {
    email: `${uid}-email`,
    emailHint: `${uid}-email-hint`,
    emailError: `${uid}-email-error`,
    name: `${uid}-name`,
    nameHint: `${uid}-name-hint`,
    password: `${uid}-password`,
    passwordReq: `${uid}-password-req`,
    passwordError: `${uid}-password-error`,
    confirm: `${uid}-confirm`,
    confirmNote: `${uid}-confirm-note`,
    terms: `${uid}-terms`,
    termsNote: `${uid}-terms-note`,
    termsError: `${uid}-terms-error`,
    formError: `${uid}-form-error`,
  }

  if (!loading && user !== null) return <Navigate to={dest} replace />

  const longEnough = password.length >= MIN_PASSWORD
  const common = isCommon(password)
  const confirmMismatch = confirmChecked && confirm !== password
  const confirmMatches = !confirmMismatch && confirm.length > 0 && confirm === password

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    if (pending) return
    setError(null)

    const trimmed = email.trim()
    const nextEmailError = !trimmed
      ? 'Enter your email.'
      : looksLikeEmail(trimmed)
        ? null
        : "That email doesn't look right."
    const nextPasswordError = password.length < MIN_PASSWORD ? 'Use at least 10 characters.' : null
    const badPassword = nextPasswordError !== null || isCommon(password)
    const badConfirm = confirm !== password

    const nextTermsError = acceptedTerms
      ? null
      : 'Tick the box to agree to the Terms of Service and Privacy Policy.'

    setEmailError(nextEmailError)
    setPasswordError(nextPasswordError)
    setPasswordInvalid(badPassword)
    setConfirmChecked(true)
    setTermsError(nextTermsError)

    if (nextEmailError) {
      emailRef.current?.focus()
      return
    }
    if (badPassword) {
      passwordRef.current?.focus()
      return
    }
    if (badConfirm) {
      confirmRef.current?.focus()
      return
    }
    if (nextTermsError) {
      termsRef.current?.focus()
      return
    }

    const displayName = name.trim()
    setPending(true)
    try {
      const created = await postRegister(
        displayName
          ? { email: trimmed, password, displayName, acceptedTerms: true }
          : { email: trimmed, password, acceptedTerms: true },
      )
      setUser(created)
      // A brand-new account has already agreed, so it never sees the gate.
      navigate(dest, { replace: true })
    } catch (err) {
      const emailTaken =
        err instanceof ApiError && (err.code === 'email_taken' || err.status === 409)
      setError({ message: describeAuthError(err), emailTaken })
      setPending(false)
    }
  }

  const describedBy = (...list: (string | false | null)[]): string | undefined =>
    list.filter(Boolean).join(' ') || undefined

  return (
    <div className="flex min-h-full flex-col">
      <Seo {...PAGE_SEO.register} />
      <header className="border-b border-rule-2">
        <div className="sheet flex items-center justify-between gap-4 py-3 md:py-4">
          <Link
            to="/"
            className="shrink-0 font-serif text-[19px] leading-tight font-semibold whitespace-nowrap text-ink"
          >
            Opening&thinsp;Lab
          </Link>
          <Link
            to={loginHref}
            className="min-w-0 py-2 text-right font-sans text-[13px] text-ink-3 hover:text-ink"
          >
            <span className="max-sm:sr-only">Already have an account? </span>
            <span className="whitespace-nowrap text-forest underline underline-offset-2">Sign in</span>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <div className="sheet pt-10 pb-16 md:pt-16">
          <div className="w-full max-w-[520px] min-w-0">
            <h1 className="text-balance text-ink">Create an account</h1>
            <p className="prose mt-3 font-serif text-[18px] leading-[1.6] text-ink-2">
              One account holds your repertoire, your review history and your imported games.
            </p>

            <form noValidate onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
              <div className="min-w-0">
                <label htmlFor={ids.email} className="label mb-1.5 block">
                  Email
                </label>
                <input
                  ref={emailRef}
                  id={ids.email}
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@example.com"
                  className="field"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (emailError) setEmailError(null)
                  }}
                  aria-invalid={emailError ? true : undefined}
                  aria-describedby={describedBy(emailError && ids.emailError, ids.emailHint)}
                />
                {emailError && (
                  <p id={ids.emailError} className={ERROR_LINE}>
                    {emailError}
                  </p>
                )}
                <p id={ids.emailHint} className={HINT_LINE}>
                  You can change this later.
                </p>
              </div>

              <div className="min-w-0">
                <label htmlFor={ids.name} className="label mb-1.5 block">
                  Display name{' '}
                  <span className="font-serif font-normal text-ink-4 italic">(optional)</span>
                </label>
                <input
                  id={ids.name}
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  placeholder="How your name appears"
                  className="field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-describedby={ids.nameHint}
                />
                <p id={ids.nameHint} className={HINT_LINE}>
                  Only used in the app. It is not shown to anyone else.
                </p>
              </div>

              <div className="min-w-0">
                <label htmlFor={ids.password} className="label mb-1.5 block">
                  Password
                </label>
                <div className="relative">
                  <input
                    ref={passwordRef}
                    id={ids.password}
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="field pr-16"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (passwordError) setPasswordError(null)
                      if (passwordInvalid) setPasswordInvalid(false)
                    }}
                    aria-invalid={passwordInvalid ? true : undefined}
                    aria-describedby={describedBy(passwordError && ids.passwordError, ids.passwordReq)}
                  />
                  <button
                    type="button"
                    className="absolute top-1/2 right-0 flex h-11 min-w-11 -translate-y-1/2 cursor-pointer items-center justify-center px-3 font-sans text-[12px] text-ink-3 hover:text-ink"
                    aria-pressed={showPassword}
                    aria-controls={ids.password}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                    <span className="sr-only"> password</span>
                  </button>
                </div>
                {passwordError && (
                  <p id={ids.passwordError} className={ERROR_LINE}>
                    {passwordError}
                  </p>
                )}
                <div
                  id={ids.passwordReq}
                  aria-live="polite"
                  className="mt-1.5 font-serif text-[12.5px] leading-[1.5]"
                >
                  <p className={longEnough ? 'text-moss' : 'text-ink-3'}>
                    Ten characters or more.
                    <span className="sr-only">{longEnough ? ' Done.' : ' Not yet.'}</span>
                  </p>
                  {common && <p className="text-clay">That password is too common. Pick another.</p>}
                </div>
              </div>

              <div className="min-w-0">
                <label htmlFor={ids.confirm} className="label mb-1.5 block">
                  Confirm password
                </label>
                <input
                  ref={confirmRef}
                  id={ids.confirm}
                  name="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="field"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  onBlur={() => {
                    if (confirm) setConfirmChecked(true)
                  }}
                  aria-invalid={confirmMismatch ? true : undefined}
                  aria-describedby={ids.confirmNote}
                />
                <div id={ids.confirmNote} aria-live="polite">
                  {confirmMismatch && <p className={ERROR_LINE}>The two passwords don't match.</p>}
                  {confirmMatches && (
                    <p className="mt-1.5 font-serif text-[12.5px] leading-[1.5] text-moss">
                      Passwords match.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-1 min-w-0 border-t border-rule pt-4">
                <div className="flex items-start gap-3">
                  <input
                    ref={termsRef}
                    id={ids.terms}
                    name="accepted-terms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => {
                      setAcceptedTerms(e.target.checked)
                      if (e.target.checked) setTermsError(null)
                    }}
                    aria-invalid={termsError ? true : undefined}
                    aria-describedby={describedBy(termsError && ids.termsError, ids.termsNote)}
                    className="mt-0.5 size-4 shrink-0 cursor-pointer accent-forest"
                  />
                  <label
                    htmlFor={ids.terms}
                    className="min-w-0 cursor-pointer font-serif text-[15px] leading-[1.5] text-ink"
                  >
                    I agree to the{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-forest underline underline-offset-2"
                    >
                      Terms of Service
                    </a>{' '}
                    and the{' '}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-forest underline underline-offset-2"
                    >
                      Privacy Policy
                    </a>
                    .
                  </label>
                </div>
                {termsError && (
                  <p id={ids.termsError} className={ERROR_LINE}>
                    {termsError}
                  </p>
                )}
                <p id={ids.termsNote} className={HINT_LINE}>
                  Opening Lab is free and stays free. Both documents open in a new tab.
                </p>
              </div>

              <div className="mt-2">
                <div role="status" aria-live="polite">
                  {error && (
                    <div id={ids.formError} className="mb-3 border-l-2 border-clay py-1 pl-3">
                      <p className="font-serif text-[14px] break-words text-clay">{error.message}</p>
                      {error.emailTaken && (
                        <p className="mt-1 font-serif text-[14px] text-ink-3">
                          <Link to={loginHref} className="text-forest underline underline-offset-2">
                            Sign in instead
                          </Link>
                          .
                        </p>
                      )}
                    </div>
                  )}
                </div>
                <button type="submit" className="btn-primary !min-h-11 w-full" disabled={pending}>
                  {pending ? (
                    <>
                      <span aria-hidden="true" className="inline-flex">
                        <Spinner className="!border-paper/30 !border-t-paper" />
                      </span>
                      Creating account…
                    </>
                  ) : (
                    'Create account'
                  )}
                </button>
                <p className="mt-4 font-serif text-[13.5px] leading-normal text-ink-3">
                  You can add a passkey once you're signed in, from your account page.
                </p>
              </div>
            </form>

            <p className="mt-6 font-serif text-[13.5px] text-ink-3">
              Already have an account?{' '}
              <Link to={loginHref} className="text-forest underline underline-offset-2">
                Sign in
              </Link>
              .
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
