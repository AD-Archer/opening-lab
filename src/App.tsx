// The shell: a masthead, a ruled sheet for the page, and a colophon.
//
// The masthead is set like the front matter of a chess bulletin: wordmark,
// plain text navigation with a forest rule under the current page, the review
// action, and a small account menu on the right. The drill hides both
// masthead and colophon and manages its own full-bleed layout.
//
// Routing is split in two. The front page, sign in, registration and the two
// legal documents are public and bring their own chrome. Everything else sits
// behind RequireAuth, which mounts AppShell only for a signed-in user: the
// store fetches user-scoped endpoints on mount, so it must never run while
// logged out.
//
// On top of that sits the consent gate. A signed-in account whose
// `terms_accepted_at` is still null may reach /accept-terms and the two legal
// documents and nothing else; every other authenticated address redirects to
// the consent screen. None of the three exempt addresses redirects back into
// the gate, so there is no loop.

// The store lives in AppShell and is shared through StoreContext. The board
// theme is applied to <html> from there (not just from Settings) so the board
// looks the same on every page.
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import type { FocusEvent, JSX, ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useStore } from './lib/store'
import { Spinner } from './components/ui'
import { AuthProvider, useAuth } from './lib/auth-context'
import type { User } from './lib/auth-types'
import Dashboard from './pages/Dashboard'
import LibraryPage from './pages/Library'
import OpeningDetail from './pages/OpeningDetail'
import Drill from './pages/Drill'
import Insights from './pages/Insights'
import SettingsPage from './pages/Settings'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import Account from './pages/Account'
import Requests from './pages/Requests'
import AdminRequests from './pages/AdminRequests'
import Legal from './pages/Legal'

export const StoreContext = createContext<ReturnType<typeof useStore> | null>(null)

export function useApp() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useApp must be used inside <App />')
  return ctx
}

// `short` is the label on narrow screens, so the row never overflows 320px.
// Settings and Account live in the account menu, which keeps this row short.
const NAV = [
  { to: '/dashboard', label: 'Today', short: 'Today', end: true },
  { to: '/library', label: 'Openings', short: 'Openings', end: false },
  { to: '/insights', label: 'My Games', short: 'Games', end: false },
  { to: '/requests', label: 'Requests', short: 'Requests', end: false },
]

export default function App(): JSX.Element {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Public, and deliberately outside the gate: these have to be
            readable before anyone can agree to them. */}
        <Route path="/terms" element={<Legal />} />
        <Route path="/privacy" element={<Legal />} />

        <Route path="/accept-terms" element={<ConsentGate />} />

        <Route element={<RequireAuth />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/opening/:id" element={<OpeningDetail />} />
          <Route path="/drill" element={<Drill />} />
          <Route path="/drill/:id" element={<Drill />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/account" element={<Account />} />
          <Route path="/requests" element={<Requests />} />
          <Route
            path="/admin/requests"
            element={
              <AdminOnly>
                <AdminRequests />
              </AdminOnly>
            }
          />
        </Route>

        <Route path="*" element={<CatchAll />} />
      </Routes>
    </AuthProvider>
  )
}

/* ---------------------------------------------------------------- gates */

function Home(): JSX.Element {
  const { user, loading } = useAuth()
  if (loading) return <Boot />
  if (user) return <Navigate to={user.hasAcceptedTerms ? '/dashboard' : '/accept-terms'} replace />
  return <Landing />
}

function RequireAuth(): JSX.Element {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Boot />
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  // The consent gate. The three exempt addresses (/accept-terms, /terms,
  // /privacy) are routed outside this guard, so nothing here can loop.
  if (!user.hasAcceptedTerms) return <Navigate to="/accept-terms" replace />
  return <AppShell user={user} />
}

// Not an admin: the same 404 as any other dead address, so the route's
// existence is not given away.
function AdminOnly({ children }: { children: ReactNode }): JSX.Element {
  const { user } = useAuth()
  if (user?.role !== 'admin') return <NotFound home="/dashboard" />
  return <>{children}</>
}

// Signed in, an unknown address goes to today's page, as it always has.
// Signed out, it gets a plain public 404 without mounting the store.
function CatchAll(): JSX.Element {
  const { user, loading } = useAuth()
  if (loading) return <Boot />
  if (user) return <Navigate to={user.hasAcceptedTerms ? '/dashboard' : '/accept-terms'} replace />
  return (
    <PublicFrame>
      <NotFound />
    </PublicFrame>
  )
}

/* ------------------------------------------------------- consent gate */

// The screen a signed-in account sees until it has accepted the two documents.
// It is deliberately plain and completely escapable: both documents open in a
// new tab so nothing is lost by reading them first, and signing out is offered
// underneath, because being stuck on a page you cannot leave is worse than
// being asked a second time.
//
// The endpoint is called directly rather than through api.ts, which another
// part of this change owns. It is one POST and it returns the updated user, so
// a refresh of the auth store lands the user straight in the app.
function ConsentGate(): JSX.Element {
  const { user, loading, refresh, logout } = useAuth()
  const navigate = useNavigate()
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState(false)
  // Set by the sign-out buttons. While it is true the screen holds still rather
  // than redirecting, so a deliberate exit lands on the front page instead of
  // being caught by the "not signed in" redirect below.
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const boxRef = useRef<HTMLInputElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const uid = useId()
  const checkId = `${uid}-agree`
  const errorId = `${uid}-error`

  if (loading) return <Boot />
  if (leaving) return <Boot />
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent('/accept-terms')}`} replace />
  }
  if (user.hasAcceptedTerms) return <Navigate to="/dashboard" replace />

  const onSubmit = async () => {
    if (!checked || pending) {
      if (!checked) {
        setError('Tick the box first — it is how the app records that you agreed.')
        boxRef.current?.focus()
      }
      return
    }
    setPending(true)
    setError(null)
    try {
      const res = await fetch('/api/auth/accept-terms', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!res.ok) throw new Error(`${res.status}`)
      await refresh()
      navigate('/dashboard', { replace: true })
    } catch {
      setPending(false)
      setError('That did not go through. Check your connection and try again.')
      errorRef.current?.focus()
    }
  }

  const onSignOut = async () => {
    setLeaving(true)
    try {
      await logout()
      navigate('/', { replace: true })
    } catch {
      setLeaving(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-rule-2">
        <div className="sheet flex items-center justify-between gap-4 py-3 md:py-4">
          <Link to="/" className="shrink-0 font-serif text-[19px] leading-tight font-semibold whitespace-nowrap text-ink">
            Opening&thinsp;Lab
          </Link>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="btn-quiet !min-h-9 shrink-0 !px-2.5 !py-1.5"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1">
        <div className="sheet pt-10 pb-16 md:pt-16">
          <div className="w-full max-w-[560px] min-w-0">
            <h1 className="text-balance text-ink">One thing before you start</h1>
            <p className="prose mt-3 font-serif text-[18px] leading-[1.6] text-ink-2">
              Opening Lab needs you to agree to its terms of service and its privacy policy. Nothing
              has changed about your account — this is the first time the app has asked, so accounts
              made before today are asked once, here.
            </p>

            <dl className="mt-7 border-t border-rule-2">
              <div className="grid gap-1 border-b border-rule py-4 sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-5">
                <dt className="font-sans text-[12px] font-medium text-ink-3">The terms</dt>
                <dd className="min-w-0 font-serif text-[15.5px] leading-[1.6] text-ink-2">
                  <a
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-forest underline underline-offset-2 hover:text-forest-2"
                  >
                    Terms of Service
                  </a>{' '}
                  — what the app is, the free-forever promise, and the few things it asks of you
                  (mainly: do not abuse the API, and do not go looking at other people&rsquo;s data).
                </dd>
              </div>
              <div className="grid gap-1 border-b border-rule py-4 sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-5">
                <dt className="font-sans text-[12px] font-medium text-ink-3">The policy</dt>
                <dd className="min-w-0 font-serif text-[15.5px] leading-[1.6] text-ink-2">
                  <a
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-forest underline underline-offset-2 hover:text-forest-2"
                  >
                    Privacy Policy
                  </a>{' '}
                  — what is stored (email, a hashed password, passkey public keys, your review
                  history and imported games), that it lives in one database on this server, and
                  that it is not sold or shared.
                </dd>
              </div>
            </dl>

            <p className="mt-5 font-serif text-[13.5px] leading-[1.55] text-ink-3">
              Both documents open in a new tab, so you can read them in full without losing this
              page.
            </p>

            <form
              className="mt-7"
              onSubmit={(e) => {
                e.preventDefault()
                void onSubmit()
              }}
            >
              <div className="flex items-start gap-3">
                <input
                  ref={boxRef}
                  id={checkId}
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    setChecked(e.target.checked)
                    if (e.target.checked) setError(null)
                  }}
                  aria-describedby={error ? errorId : undefined}
                  className="mt-0.5 size-4 shrink-0 cursor-pointer accent-forest"
                />
                <label htmlFor={checkId} className="min-w-0 cursor-pointer font-serif text-[15px] leading-[1.5] text-ink">
                  I have read and agree to the{' '}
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

              <div role="status" aria-live="polite">
                {error && (
                  <p
                    ref={errorRef}
                    id={errorId}
                    tabIndex={-1}
                    className="mt-3 border-l-2 border-clay pl-3 font-serif text-[13.5px] leading-snug text-clay"
                  >
                    {error}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={!checked || pending}
                className="btn-primary mt-6 !min-h-11 w-full sm:w-auto sm:px-6"
              >
                {pending ? (
                  <>
                    <span aria-hidden="true" className="inline-flex">
                      <Spinner className="!border-paper/30 !border-t-paper" />
                    </span>
                    Agreeing…
                  </>
                ) : (
                  'Agree and continue'
                )}
              </button>
            </form>

            <div className="mt-8 border-t border-rule pt-4">
              <p className="font-serif text-[13.5px] leading-[1.55] text-ink-3">
                Signed in as{' '}
                <span className="text-ink-2">{user.email}</span>. Not you, or not ready?{' '}
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="cursor-pointer text-forest underline underline-offset-2 hover:text-forest-2"
                >
                  Sign out
                </button>
                .
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-rule-2">
        <div className="sheet flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 font-serif text-[12.5px] text-ink-3">
          <span>Free to use, and free to keep.</span>
          <LegalLinks />
        </div>
      </footer>
    </div>
  )
}

/* ---------------------------------------------------------------- shell */

function AppShell({ user }: { user: User }): JSX.Element {
  const store = useStore()
  const location = useLocation()
  const inDrill = location.pathname.startsWith('/drill')

  useEffect(() => {
    document.documentElement.dataset.board = store.settings.boardTheme
  }, [store.settings.boardTheme])

  return (
    <StoreContext.Provider value={store}>
      <div className="flex min-h-full flex-col">
        <Masthead dueCount={store.dueCount} user={user} hidden={inDrill} />
        <main className={inDrill ? 'flex-1' : 'sheet w-full flex-1 pt-8 pb-16'}>
          <Outlet />
        </main>
        <Colophon hidden={inDrill} />
      </div>
    </StoreContext.Provider>
  )
}

function Masthead({
  dueCount,
  user,
  hidden,
}: {
  dueCount: number
  user: User
  hidden: boolean
}) {
  if (hidden) return null
  return (
    <header className="border-b border-rule-2">
      <div className="sheet flex flex-wrap items-end gap-x-3 gap-y-1 pt-4 pb-0 sm:gap-x-6 md:flex-nowrap md:pt-5">
        <div className="shrink-0 pb-2">
          <NavLink
            to="/dashboard"
            className="block font-serif text-[19px] leading-none font-semibold whitespace-nowrap text-ink max-[359px]:text-[17px]"
          >
            Opening&thinsp;Lab
          </NavLink>
          <p className="mt-1 hidden font-serif text-[12.5px] leading-none text-ink-3 italic md:block">
            openings, drilled and explained
          </p>
        </div>

        <nav
          aria-label="Main"
          className="order-3 -mx-5 flex w-[calc(100%+40px)] min-w-0 gap-5 overflow-x-auto px-5 md:order-none md:mx-0 md:w-auto md:flex-1 md:gap-6 md:overflow-visible md:px-0"
        >
          {NAV.map(({ to, label, short, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={label}
              aria-label={label}
              className={({ isActive }) =>
                [
                  'shrink-0 border-b-2 pt-2 pb-2.5 font-sans text-[13px] whitespace-nowrap transition-colors',
                  isActive
                    ? 'border-forest text-ink'
                    : 'border-transparent text-ink-3 hover:text-ink',
                ].join(' ')
              }
            >
              <span className="md:hidden">{short}</span>
              <span className="hidden md:inline">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mb-2 ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 md:mb-2.5">
          <NavLink
            to="/drill"
            className="btn-primary !min-h-9 shrink-0 !py-1.5 max-[379px]:!px-2.5"
            title="Start a review session (D)"
          >
            Review
            {dueCount > 0 && (
              <span className="tabular-nums">{dueCount > 999 ? '999+' : dueCount}</span>
            )}
          </NavLink>
          <AccountMenu user={user} />
        </div>
      </div>
    </header>
  )
}

/* --------------------------------------------------------- account menu */

function initialsFor(user: User): string {
  const words = (user.displayName ?? '').trim().split(/\s+/).filter(Boolean)
  const fromName = words
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? '')
    .join('')
  if (fromName) return fromName.toUpperCase().slice(0, 2)
  const local = (user.email ?? '').split('@')[0] ?? ''
  const fromEmail = Array.from(local).slice(0, 2).join('')
  return (fromEmail || '?').toUpperCase().slice(0, 2)
}

const MENU_ITEM =
  'block w-full px-3 py-2 text-left font-sans text-[13px] text-ink-2 hover:bg-paper-3 hover:text-ink'

function AccountMenu({ user }: { user: User }): JSX.Element {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const initials = initialsFor(user)

  // Any navigation closes the menu.
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const wrap = wrapRef.current
      if (wrap && e.target instanceof Node && !wrap.contains(e.target)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  // Tabbing out closes it. A null relatedTarget (a click on something that
  // doesn't take focus) is left to the pointerdown handler, so a click on a
  // menu item in Safari isn't swallowed by an early close.
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    const next = e.relatedTarget
    if (next instanceof Node && !e.currentTarget.contains(next)) setOpen(false)
  }

  const onLogout = async () => {
    setOpen(false)
    try {
      await logout()
    } finally {
      navigate('/login', { replace: true })
    }
  }

  return (
    <div className="relative shrink-0" ref={wrapRef} onBlur={onBlur}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-9 items-center gap-1.5 rounded-[2px] border border-rule-2 px-1.5 py-1 font-sans text-[12px] text-ink-2 hover:border-ink-4 hover:text-ink"
      >
        <span
          aria-hidden="true"
          className="flex size-6 items-center justify-center border border-rule-2 bg-paper-2 font-serif text-[11.5px] leading-none font-semibold text-ink"
        >
          {initials}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-3.5 text-ink-3 transition-transform ${open ? 'rotate-180' : ''}`}
        />
        <span className="sr-only">Account menu</span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-40 mt-1 max-w-[calc(100vw-2rem)] min-w-[13rem] border border-rule-2 bg-paper-2 py-1"
        >
          <p className="truncate px-3 pt-1 pb-2 font-serif text-[12.5px] text-ink-3">{user.email}</p>
          <div className="mb-1 border-t border-rule" />
          <NavLink role="menuitem" to="/account" className={MENU_ITEM} onClick={() => setOpen(false)}>
            Account
          </NavLink>
          <NavLink role="menuitem" to="/settings" className={MENU_ITEM} onClick={() => setOpen(false)}>
            Settings
          </NavLink>
          {user.role === 'admin' && (
            <NavLink
              role="menuitem"
              to="/admin/requests"
              className={MENU_ITEM}
              onClick={() => setOpen(false)}
            >
              Opening requests
            </NavLink>
          )}
          <div className="my-1 border-t border-rule" />
          <button role="menuitem" type="button" className={MENU_ITEM} onClick={() => void onLogout()}>
            Log out
          </button>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------- colophon */

// The same pair of links in every footer that touches the app, so the two
// documents are always one click from wherever you are.
function LegalLinks(): JSX.Element {
  return (
    <nav
      aria-label="Legal"
      className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[11.5px] text-ink-3"
    >
      <Link to="/terms" className="underline-offset-2 transition-colors hover:text-ink hover:underline">
        Terms
      </Link>
      <Link to="/privacy" className="underline-offset-2 transition-colors hover:text-ink hover:underline">
        Privacy
      </Link>
    </nav>
  )
}

function Colophon({ hidden }: { hidden: boolean }) {
  if (hidden) return null
  return (
    <footer className="border-t border-rule-2">
      <div className="sheet flex flex-wrap items-center gap-x-6 gap-y-2 py-5 font-serif text-[12.5px] text-ink-3">
        <span>Your repertoire, review history and games are saved on this server.</span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[11px] md:ml-auto">
          <span>
            <kbd className="kbd">D</kbd> drill
          </span>
          <span>
            <kbd className="kbd">L</kbd> library
          </span>
          <span>
            <kbd className="kbd">?</kbd> shortcuts
          </span>
          <LegalLinks />
        </span>
      </div>
    </footer>
  )
}

/* ---------------------------------------------------- loading, 404, chrome */

function Boot(): JSX.Element {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper"
    >
      <p className="font-serif text-[19px] leading-none font-semibold text-ink">Opening&thinsp;Lab</p>
      <p className="font-serif text-[14px] text-ink-3 italic">Opening the lab…</p>
      <div className="h-px w-40 overflow-hidden bg-rule">
        <div className="h-px w-1/3 animate-pulse bg-forest" />
      </div>
    </div>
  )
}

function NotFound({ home = '/' }: { home?: string }): JSX.Element {
  return (
    <div className="flex flex-col items-start gap-3">
      <h1 className="font-serif text-ink">Page not found</h1>
      <p className="prose font-serif text-[18px] leading-[1.6] text-ink-2">
        That address doesn&rsquo;t lead anywhere here. It may have moved, or the link may be wrong.
      </p>
      <Link to={home} className="btn-ghost mt-2">
        Back to {home === '/' ? 'the front page' : 'today'}
      </Link>
    </div>
  )
}

function PublicFrame({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-rule-2">
        <div className="sheet flex items-center justify-between gap-3 py-3 sm:gap-6 md:py-4">
          <Link
            to="/"
            className="shrink-0 font-serif text-[19px] leading-tight font-semibold whitespace-nowrap text-ink"
          >
            Opening&thinsp;Lab
          </Link>
          <nav aria-label="Account" className="flex shrink-0 items-center gap-3 whitespace-nowrap sm:gap-5">
            <Link
              to="/login"
              className="inline-flex min-h-9 items-center font-sans text-[13px] text-ink-3 transition-colors hover:text-ink"
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className="btn-primary !min-h-9 !py-1.5 max-[359px]:!px-2.5 max-[359px]:!text-[12.5px]"
            >
              Create account
            </Link>
          </nav>
        </div>
      </header>
      <main className="sheet w-full flex-1 pt-10 pb-16 md:pt-16">{children}</main>
    </div>
  )
}
