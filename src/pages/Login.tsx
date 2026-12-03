// Sign in. Passkey first, then email and password. Standalone public screen:
// no app shell, one left-aligned column on the page like a sheet of a book.
import { useId, useRef, useState } from 'react'
import type { FormEvent, JSX } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { PAGE_SEO, Seo } from '../components/Seo'
import { describeAuthError, useAuth } from '../lib/auth-context'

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

type Pending = 'password' | 'passkey' | null
type FormError = { message: string; source: 'password' | 'passkey' }

export default function Login(): JSX.Element {
  const { user, loading, login, loginWithPasskey, webauthnSupported } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const dest = next ?? '/dashboard'
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : '/register'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [error, setError] = useState<FormError | null>(null)
  const [pending, setPending] = useState<Pending>(null)

  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const uid = useId()
  const ids = {
    email: `${uid}-email`,
    emailError: `${uid}-email-error`,
    password: `${uid}-password`,
    passwordError: `${uid}-password-error`,
    formError: `${uid}-form-error`,
  }

  if (!loading && user !== null) return <Navigate to={dest} replace />

  const busy = pending !== null || loading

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
    const nextPasswordError = password ? null : 'Enter your password.'
    setEmailError(nextEmailError)
    setPasswordError(nextPasswordError)
    if (nextEmailError) {
      emailRef.current?.focus()
      return
    }
    if (nextPasswordError) {
      passwordRef.current?.focus()
      return
    }

    setPending('password')
    try {
      await login(trimmed, password)
      navigate(dest, { replace: true })
    } catch (err) {
      setError({ message: describeAuthError(err), source: 'password' })
      setPassword('')
      setPending(null)
      passwordRef.current?.focus()
    }
  }

  async function onPasskey(): Promise<void> {
    if (pending) return
    setError(null)
    setPending('passkey')
    try {
      await loginWithPasskey()
      navigate(dest, { replace: true })
    } catch (err) {
      setError({ message: describeAuthError(err), source: 'passkey' })
      setPending(null)
    }
  }

  const passwordDescribedBy =
    [passwordError ? ids.passwordError : null, error?.source === 'password' ? ids.formError : null]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <div className="flex min-h-full flex-col">
      <Seo {...PAGE_SEO.login} />
      <header className="border-b border-rule-2">
        <div className="sheet flex items-center justify-between gap-4 py-3 md:py-4">
          <Link
            to="/"
            className="shrink-0 font-serif text-[19px] leading-tight font-semibold whitespace-nowrap text-ink"
          >
            Opening&thinsp;Lab
          </Link>
          <Link
            to={registerHref}
            className="min-w-0 py-2 text-right font-sans text-[13px] text-ink-3 hover:text-ink"
          >
            <span className="max-[379px]:sr-only">New here? </span>
            <span className="whitespace-nowrap text-forest underline underline-offset-2">Create account</span>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <div className="sheet pt-10 pb-16 md:pt-16">
          <div className="w-full max-w-[520px] min-w-0">
            <h1 className="text-balance text-ink">Sign in to Opening Lab</h1>
            <p className="prose mt-3 font-serif text-[18px] leading-[1.6] text-ink-2">
              Your repertoire, your progress, your imported games. One account, on this server.
            </p>

            <section aria-label="Sign in with a passkey" className="mt-8">
              {webauthnSupported ? (
                <>
                  <p className="mb-3 font-serif text-[14.5px] leading-normal text-ink-3">
                    A passkey signs you in without a password — your device checks it, nothing to
                    remember.
                  </p>
                  <button
                    type="button"
                    className="btn-ghost !min-h-11 w-full"
                    onClick={onPasskey}
                    disabled={busy}
                  >
                    {pending === 'passkey' ? (
                      <>
                        <span aria-hidden="true" className="inline-flex">
                          <Spinner />
                        </span>
                        Signing in…
                      </>
                    ) : (
                      'Sign in with a passkey'
                    )}
                  </button>
                </>
              ) : (
                <p aria-disabled="true" className="font-serif text-[13.5px] leading-normal text-ink-4">
                  This browser doesn't support passkeys. Use your password.
                </p>
              )}
            </section>

            <div className="my-8 flex items-center gap-3">
              <span className="h-px flex-1 bg-rule" />
              <span className="font-sans text-[11.5px] text-ink-4">or use your password</span>
              <span className="h-px flex-1 bg-rule" />
            </div>

            <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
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
                  aria-describedby={emailError ? ids.emailError : undefined}
                />
                {emailError && (
                  <p
                    id={ids.emailError}
                    className="mt-1.5 border-l-2 border-clay pl-3 font-serif text-[13px] leading-snug text-clay"
                  >
                    {emailError}
                  </p>
                )}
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
                    autoComplete="current-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="field pr-16"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (passwordError) setPasswordError(null)
                    }}
                    aria-invalid={passwordError || error?.source === 'password' ? true : undefined}
                    aria-describedby={passwordDescribedBy}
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
                  <p
                    id={ids.passwordError}
                    className="mt-1.5 border-l-2 border-clay pl-3 font-serif text-[13px] leading-snug text-clay"
                  >
                    {passwordError}
                  </p>
                )}
              </div>

              <div className="mt-2">
                {error?.source === 'password' && (
                  <p
                    id={ids.formError}
                    role="alert"
                    className="mb-3 border-l-2 border-clay py-1 pl-3 font-serif text-[14px] break-words text-clay"
                  >
                    {error.message}
                  </p>
                )}
                <div role={error?.source === 'passkey' ? 'alert' : 'status'} aria-live="polite">
                  {error?.source === 'passkey' && (
                    <p className="mb-3 border-l-2 border-clay py-1 pl-3 font-serif text-[14px] break-words text-clay">
                      {error.message}
                    </p>
                  )}
                </div>
                <button type="submit" className="btn-primary !min-h-11 w-full" disabled={busy}>
                  {pending === 'password' ? (
                    <>
                      <span aria-hidden="true" className="inline-flex">
                        <Spinner className="!border-paper/30 !border-t-paper" />
                      </span>
                      Signing in…
                    </>
                  ) : (
                    'Sign in'
                  )}
                </button>
              </div>
            </form>

            <p className="mt-6 font-serif text-[13.5px] text-ink-3">
              No account yet?{' '}
              <Link to={registerHref} className="text-forest underline underline-offset-2">
                Create one
              </Link>
              .
            </p>
            <p className="mt-2 font-serif text-[13.5px] text-ink-3">
              Signed up with a passkey and no password? Use the passkey button above.
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
