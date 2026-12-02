// Account, set the same way as Settings: a ruled colophon of sections, no
// boxes. First what lets you in (the summary), then who you are, the passkeys,
// the password, and the way out. Every request that can die with the session
// stops quietly on a 401: the auth context clears the user and the shell
// sends you to /login, so a "failed" toast would only be noise.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, JSX, KeyboardEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Spinner } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { describeAuthError, useAuth } from '../lib/auth-context'
import type { PasskeyInfo } from '../lib/auth-types'

/* ----------------------------------------------------------------- helpers */

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

const fmtLongDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

// The session died mid-use. api.ts has already told the auth context.
const sessionGone = (err: unknown): boolean => err instanceof ApiError && err.status === 401

const codeOf = (err: unknown): string | null => (err instanceof ApiError ? err.code : null)

// Same rules and wording as Register.tsx, duplicated on purpose so the two
// pages can drift apart without importing from each other.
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
const TEXT_BTN =
  'inline-flex min-h-11 cursor-pointer items-center px-1.5 font-sans text-[12.5px] text-ink-3 underline underline-offset-2 hover:text-ink disabled:pointer-events-none disabled:opacity-45'
const SHOW_BTN =
  'absolute top-1/2 right-0 flex h-11 min-w-11 -translate-y-1/2 cursor-pointer items-center justify-center px-3 font-sans text-[12px] text-ink-3 hover:text-ink'

const describedBy = (...list: (string | false | null | undefined)[]): string | undefined =>
  list.filter(Boolean).join(' ') || undefined

/** A ruled section: serif heading, one-line description, then the content. */
const Section = ({
  title,
  hint,
  tone = 'neutral',
  children,
}: {
  title: string
  hint?: string
  tone?: 'neutral' | 'bad'
  children: ReactNode
}) => (
  <section className={`border-t pt-5 pb-8 ${tone === 'bad' ? 'border-clay' : 'border-rule-2'}`}>
    <h2
      className={`font-serif text-[20px] leading-[1.25] font-[550] ${tone === 'bad' ? 'text-clay' : 'text-ink'}`}
    >
      {title}
    </h2>
    {hint && <p className="mt-1 mb-5 font-serif text-[14px] leading-normal text-ink-3">{hint}</p>}
    {!hint && <div className="mb-5" />}
    {children}
  </section>
)

/** One ruled row of the profile: label left on `sm`, above on a phone. */
const Row = ({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) => (
  <div className="border-b border-rule py-3 sm:grid sm:grid-cols-[140px_minmax(0,1fr)] sm:items-baseline sm:gap-6">
    <dt className="mb-1.5 sm:mb-0">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="label">
          {label}
        </label>
      ) : (
        <span className="label">{label}</span>
      )}
    </dt>
    <dd className="min-w-0">{children}</dd>
  </div>
)

type Toast = { ok: boolean; text: string } | null

/* -------------------------------------------------------------------- page */

export default function Account(): JSX.Element {
  const { user, refresh, setUser, logout, addPasskey, webauthnSupported } = useAuth()
  const navigate = useNavigate()
  const uid = useId()

  const [toast, setToast] = useState<Toast>(null)

  // profile
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [savingName, setSavingName] = useState(false)
  const [savingEmail, setSavingEmail] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)

  // passkeys
  const [passkeys, setPasskeys] = useState<PasskeyInfo[]>([])
  const [loadingPasskeys, setLoadingPasskeys] = useState(true)
  const [passkeysError, setPasskeysError] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  // One passkey mutation at a time: the id being renamed or deleted.
  const [busyId, setBusyId] = useState<string | null>(null)
  const [newPasskeyName, setNewPasskeyName] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)

  // password
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [currentError, setCurrentError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordInvalid, setPasswordInvalid] = useState(false)
  const [confirmChecked, setConfirmChecked] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [changing, setChanging] = useState(false)

  const [leaving, setLeaving] = useState(false)

  const currentRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)

  const ids = {
    name: `${uid}-name`,
    nameError: `${uid}-name-error`,
    email: `${uid}-email`,
    emailError: `${uid}-email-error`,
    newPasskey: `${uid}-new-passkey`,
    newPasskeyHint: `${uid}-new-passkey-hint`,
    current: `${uid}-current`,
    currentError: `${uid}-current-error`,
    password: `${uid}-password`,
    passwordReq: `${uid}-password-req`,
    passwordError: `${uid}-password-error`,
    confirm: `${uid}-confirm`,
    confirmNote: `${uid}-confirm-note`,
  }

  // The user can land (or change) after first paint; keep the drafts honest.
  useEffect(() => setDisplayName(user?.displayName ?? ''), [user?.displayName])
  useEffect(() => setEmail(user?.email ?? ''), [user?.email])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(t)
  }, [toast])

  const load = useCallback(async () => {
    try {
      const res = await api.passkeys()
      setPasskeys(res.passkeys)
      setPasskeysError(null)
    } catch (err) {
      if (sessionGone(err)) return
      setPasskeysError(describeAuthError(err))
    } finally {
      setLoadingPasskeys(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (!user) {
    // Only for the instant between a dead session and the shell's redirect.
    return (
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2 py-8 font-serif text-[14px] text-ink-3">
        <Spinner />
        Loading your account…
      </div>
    )
  }

  /* ------------------------------------------------------------- profile */

  const trimmedName = displayName.trim()
  const nameDirty = trimmedName !== '' && trimmedName !== user.displayName
  const trimmedEmail = email.trim()
  const emailDirty = trimmedEmail !== '' && trimmedEmail !== user.email

  async function saveName(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    if (!nameDirty || savingName) return
    setNameError(null)
    setSavingName(true)
    try {
      const res = await api.updateProfile({ displayName: trimmedName })
      setUser(res.user)
      setToast({ ok: true, text: 'Display name saved.' })
    } catch (err) {
      if (sessionGone(err)) return
      setNameError(describeAuthError(err))
    } finally {
      setSavingName(false)
    }
  }

  async function saveEmail(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    if (!emailDirty || savingEmail) return
    setEmailError(null)
    setSavingEmail(true)
    try {
      const res = await api.updateProfile({ email: trimmedEmail })
      setUser(res.user)
      setToast({ ok: true, text: 'Email updated. Use it next time you sign in.' })
    } catch (err) {
      if (sessionGone(err)) return
      const code = codeOf(err)
      if (code === 'email_taken') setEmailError('That email is already used by another account.')
      else if (code === 'invalid_email') setEmailError("That email doesn't look right.")
      else setEmailError(describeAuthError(err))
    } finally {
      setSavingEmail(false)
    }
  }

  /* ------------------------------------------------------------ passkeys */

  const onlyWayIn = !user.hasPassword && passkeys.length <= 1
  const lastPasskeyLocked = !user.hasPassword && passkeys.length === 1

  function startRename(pk: PasskeyInfo): void {
    setConfirmId(null)
    setDeleteError(null)
    setRenameError(null)
    setRenameDraft(pk.name)
    setRenamingId(pk.id)
  }

  function cancelRename(): void {
    setRenamingId(null)
    setRenameError(null)
  }

  async function saveRename(e: FormEvent<HTMLFormElement>, pk: PasskeyInfo): Promise<void> {
    e.preventDefault()
    if (busyId) return
    const name = renameDraft.trim()
    if (!name) {
      setRenameError('Give the passkey a name.')
      return
    }
    if (name === pk.name) {
      cancelRename()
      return
    }
    setRenameError(null)
    setBusyId(pk.id)
    try {
      await api.renamePasskey(pk.id, name)
      setPasskeys((list) => list.map((p) => (p.id === pk.id ? { ...p, name } : p)))
      setRenamingId(null)
      setToast({ ok: true, text: 'Passkey renamed.' })
    } catch (err) {
      if (sessionGone(err)) return
      setRenameError(
        codeOf(err) === 'not_found'
          ? 'That passkey is no longer on this account. Reload the page.'
          : describeAuthError(err),
      )
    } finally {
      setBusyId(null)
    }
  }

  function askDelete(pk: PasskeyInfo): void {
    setRenamingId(null)
    setRenameError(null)
    setDeleteError(null)
    setConfirmId(pk.id)
  }

  function cancelDelete(): void {
    setConfirmId(null)
    setDeleteError(null)
  }

  async function doDelete(pk: PasskeyInfo): Promise<void> {
    if (busyId) return
    setDeleteError(null)
    setBusyId(pk.id)
    try {
      await api.deletePasskey(pk.id)
      setPasskeys((list) => list.filter((p) => p.id !== pk.id))
      setConfirmId(null)
      setToast({ ok: true, text: 'Passkey deleted.' })
    } catch (err) {
      if (sessionGone(err)) return
      if (codeOf(err) === 'not_found') {
        // Already gone (another tab, another device): the list was stale.
        setPasskeys((list) => list.filter((p) => p.id !== pk.id))
        setConfirmId(null)
        setToast({ ok: true, text: 'That passkey was already removed.' })
      } else {
        setDeleteError(describeAuthError(err))
      }
    } finally {
      setBusyId(null)
    }
  }

  async function onAddPasskey(): Promise<void> {
    if (adding || !webauthnSupported) return
    setAddError(null)
    setAdding(true)
    try {
      await addPasskey(newPasskeyName.trim() || undefined)
      await load()
      setNewPasskeyName('')
      setToast({ ok: true, text: 'Passkey added. You can use it to sign in now.' })
    } catch (err) {
      if (sessionGone(err)) return
      setAddError(describeAuthError(err))
    } finally {
      setAdding(false)
    }
  }

  const deviceCell = (pk: PasskeyInfo): ReactNode => {
    const synced = pk.deviceType === 'multiDevice'
    // "Synced" in words and "Synced" on the badge would say the same thing twice.
    if (synced && pk.backedUp) return <Badge tone="good">Synced</Badge>
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <span className="font-serif text-[14px] text-ink-2">{synced ? 'Synced' : 'This device'}</span>
        {pk.backedUp && <Badge tone="good">Synced</Badge>}
        {!pk.backedUp && !synced && <Badge tone="neutral">Single device</Badge>}
      </span>
    )
  }

  const nameCell = (pk: PasskeyInfo, variant: 't' | 'l'): ReactNode => {
    if (renamingId !== pk.id) {
      return (
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="min-w-0 font-serif text-[15px] break-words text-ink">{pk.name}</span>
          <button
            type="button"
            onClick={() => startRename(pk)}
            disabled={busyId !== null}
            className={TEXT_BTN}
          >
            Rename<span className="sr-only"> {pk.name}</span>
          </button>
        </span>
      )
    }
    const inputId = `${uid}-rename-${variant}`
    const errId = `${inputId}-error`
    const pending = busyId === pk.id
    return (
      <form noValidate onSubmit={(e) => void saveRename(e, pk)} className="min-w-0">
        <label htmlFor={inputId} className="sr-only">
          New name for {pk.name}
        </label>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <input
            id={inputId}
            autoFocus
            className="field !min-h-8 !py-1 min-w-0 flex-1 basis-40"
            value={renameDraft}
            maxLength={60}
            onChange={(e) => {
              setRenameDraft(e.target.value)
              if (renameError) setRenameError(null)
            }}
            onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                cancelRename()
              }
            }}
            disabled={pending}
            aria-invalid={renameError ? true : undefined}
            aria-describedby={describedBy(renameError && errId)}
          />
          <button type="submit" disabled={pending} className={TEXT_BTN}>
            {pending ? 'Saving…' : 'Save'}
          </button>
          <button type="button" onClick={cancelRename} disabled={pending} className={TEXT_BTN}>
            Cancel
          </button>
        </div>
        {renameError && (
          <p id={errId} className={ERROR_LINE}>
            {renameError}
          </p>
        )}
      </form>
    )
  }

  const lockedLine = (
    <p className="border-l-2 border-clay pl-3 font-serif text-[14px] text-clay">
      This is your only way in. Set a password below first, or add a second passkey.
    </p>
  )

  const deleteButton = (pk: PasskeyInfo, compact: boolean): ReactNode => (
    <button
      type="button"
      onClick={() => askDelete(pk)}
      disabled={busyId !== null}
      className={`btn-danger ${compact ? '!min-h-8 !py-1' : '!min-h-11'}`}
    >
      Delete<span className="sr-only"> {pk.name}</span>
    </button>
  )

  const confirmBlock = (pk: PasskeyInfo): ReactNode => {
    const pending = busyId === pk.id
    return (
      <div className="animate-pop flex flex-col gap-3 border-l-2 border-clay py-2 pl-4">
        <p className="font-serif text-[14.5px] leading-relaxed break-words text-ink-2">
          Delete “{pk.name}”? That device will no longer be able to sign in with it.
        </p>
        {deleteError && (
          <p role="alert" className="font-serif text-[14px] break-words text-clay">
            {deleteError}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void doDelete(pk)}
            disabled={pending}
            className="btn-danger !min-h-11"
          >
            {pending ? 'Deleting…' : 'Delete passkey'}
          </button>
          <button type="button" onClick={cancelDelete} disabled={pending} className="btn-quiet !min-h-11">
            Keep it
          </button>
        </div>
      </div>
    )
  }

  /* ------------------------------------------------------------ password */

  const longEnough = password.length >= MIN_PASSWORD
  const common = isCommon(password)
  const confirmMismatch = confirmChecked && confirm !== password
  const confirmMatches = !confirmMismatch && confirm.length > 0 && confirm === password

  async function onChangePassword(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    if (changing || !user) return
    setFormError(null)

    const nextCurrentError = user.hasPassword && !current ? 'Enter your current password.' : null
    const nextPasswordError = password.length < MIN_PASSWORD ? 'Use at least 10 characters.' : null
    const badPassword = nextPasswordError !== null || isCommon(password)
    const badConfirm = confirm !== password

    setCurrentError(nextCurrentError)
    setPasswordError(nextPasswordError)
    setPasswordInvalid(badPassword)
    setConfirmChecked(true)

    if (nextCurrentError) {
      currentRef.current?.focus()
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

    setChanging(true)
    try {
      await api.changePassword({
        currentPassword: user.hasPassword ? current : undefined,
        newPassword: password,
      })
      setCurrent('')
      setPassword('')
      setConfirm('')
      setConfirmChecked(false)
      setShowCurrent(false)
      setShowNew(false)
      setToast({ ok: true, text: 'Password updated.' })
      try {
        await refresh()
      } catch (err) {
        // The password is saved either way; flip the flag locally.
        if (!sessionGone(err)) setUser({ ...user, hasPassword: true })
      }
    } catch (err) {
      if (sessionGone(err)) return
      const code = codeOf(err)
      if (code === 'invalid_password' || (err instanceof ApiError && err.status === 403)) {
        setCurrentError('That current password is incorrect.')
        currentRef.current?.focus()
      } else if (code === 'current_password_required') {
        setCurrentError('Enter your current password.')
        currentRef.current?.focus()
      } else if (code === 'weak_password') {
        setPasswordError('Use at least 10 characters.')
        setPasswordInvalid(true)
        passwordRef.current?.focus()
      } else {
        setFormError(describeAuthError(err))
      }
    } finally {
      setChanging(false)
    }
  }

  /* --------------------------------------------------------------- leave */

  async function onSignOut(): Promise<void> {
    if (leaving) return
    setLeaving(true)
    try {
      await logout()
      navigate('/login', { replace: true })
    } finally {
      setLeaving(false)
    }
  }

  /* ------------------------------------------------------------- summary */

  const methods: string[] = []
  if (user.hasPassword) methods.push('Password set')
  methods.push(
    passkeys.length === 0
      ? methods.length
        ? 'no passkeys yet'
        : 'No passkeys yet'
      : `${passkeys.length} passkey${passkeys.length === 1 ? '' : 's'}`,
  )

  return (
    <div className="mx-auto w-full max-w-3xl pb-8">
      <header className="pb-6">
        <h1 className="font-serif text-ink">Account</h1>
        <p className="prose mt-3 font-serif text-[18px] leading-[1.6] text-ink-2">
          Who you are here, the devices that can sign you in, and the password on the account.
        </p>
      </header>

      <div role="status" aria-live="polite">
        {toast && (
          <div
            className={`mb-6 border-l-2 py-1 pl-3 font-serif text-[14px] break-words ${
              toast.ok ? 'border-moss text-moss' : 'border-clay text-clay'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>

      {/* ------------------------------------------------- how you sign in */}
      <div className="mb-8 flex flex-col gap-3 border-y border-rule py-4">
        {loadingPasskeys ? (
          <p className="flex items-center gap-2 font-serif text-[14px] text-ink-3">
            <Spinner />
            Checking how you sign in…
          </p>
        ) : passkeysError ? (
          <p className="font-serif text-[15px] text-ink">
            {user.hasPassword ? 'You have a password set.' : 'You sign in with a passkey.'}{' '}
            <span className="text-ink-3">The passkey list didn't load, so this may be incomplete.</span>
          </p>
        ) : (
          <>
            {onlyWayIn && (
              <p className="border-l-2 border-clay pl-3 font-serif text-[14px] text-clay">
                You have one way to sign in. Add a password or a second passkey, or a lost device locks you
                out.
              </p>
            )}
            <div>
              <p className="font-serif text-[15px] text-ink">Summary: {methods.join(' and ')}.</p>
              <p className="diagram-caption mt-1">
                Keep two ways in. A passkey on your phone and a password is the combination that survives a
                lost device.
              </p>
            </div>
          </>
        )}
      </div>

      {/* --------------------------------------------------------- profile */}
      <Section title="Profile" hint="Your name and the email you sign in with.">
        <dl className="border-t border-rule">
          <Row label="Display name" htmlFor={ids.name}>
            <form noValidate onSubmit={(e) => void saveName(e)}>
              <div className="flex items-center gap-2">
                <input
                  id={ids.name}
                  type="text"
                  autoComplete="nickname"
                  maxLength={80}
                  className="field min-w-0 flex-1"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value)
                    if (nameError) setNameError(null)
                  }}
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={describedBy(nameError && ids.nameError)}
                />
                <button
                  type="submit"
                  disabled={!nameDirty || savingName}
                  className="btn-ghost !min-h-9 shrink-0 max-sm:!min-h-11"
                >
                  {savingName ? 'Saving…' : 'Save'}
                </button>
              </div>
              {nameError && (
                <p id={ids.nameError} className={ERROR_LINE}>
                  {nameError}
                </p>
              )}
            </form>
          </Row>

          <Row label="Email" htmlFor={ids.email}>
            <form noValidate onSubmit={(e) => void saveEmail(e)}>
              <div className="flex items-center gap-2">
                <input
                  id={ids.email}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="field min-w-0 flex-1"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (emailError) setEmailError(null)
                  }}
                  aria-invalid={emailError ? true : undefined}
                  aria-describedby={describedBy(emailError && ids.emailError)}
                />
                <button
                  type="submit"
                  disabled={!emailDirty || savingEmail}
                  className="btn-ghost !min-h-9 shrink-0 max-sm:!min-h-11"
                >
                  {savingEmail ? 'Saving…' : 'Save'}
                </button>
              </div>
              {emailError && (
                <p id={ids.emailError} className={ERROR_LINE}>
                  {emailError}
                </p>
              )}
            </form>
          </Row>

          <Row label="Member since">
            <span className="font-serif text-[15px] text-ink">{fmtLongDate(user.createdAt)}</span>
          </Row>

          {user.role === 'admin' && (
            <Row label="Role">
              <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="font-serif text-[15px] text-ink">Administrator</span>
                <Link
                  to="/admin/requests"
                  className="inline-flex min-h-11 items-center font-sans text-[13px] text-forest underline underline-offset-2 sm:min-h-0"
                >
                  Review opening requests
                </Link>
              </span>
            </Row>
          )}
        </dl>
      </Section>

      {/* -------------------------------------------------------- passkeys */}
      <Section
        title="Passkeys"
        hint="A passkey is a sign-in credential your device holds — a fingerprint, a face, or a PIN unlocks it. There is no password to type and nothing to remember."
      >
        {loadingPasskeys ? (
          <p className="flex items-center gap-2 py-4 font-serif text-[14px] text-ink-3">
            <Spinner />
            Loading passkeys…
          </p>
        ) : passkeysError ? (
          <div className="flex flex-wrap items-center gap-3 border-l-2 border-clay py-1 pl-3">
            <p className="min-w-0 flex-1 font-serif text-[14px] break-words text-clay">
              The passkeys didn't load. {passkeysError}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoadingPasskeys(true)
                void load()
              }}
              className="btn-quiet !min-h-11 shrink-0"
            >
              Try again
            </button>
          </div>
        ) : passkeys.length === 0 ? (
          <div className="border-y border-rule py-5">
            <p className="font-serif text-[15px] text-ink">No passkeys yet.</p>
            <p className="diagram-caption mt-1">Add one from the device you sign in with most.</p>
          </div>
        ) : (
          <>
            <table className="tbl hidden md:table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Device</th>
                  <th>Added</th>
                  <th>Last used</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {passkeys.map((pk) =>
                  confirmId === pk.id ? (
                    <tr key={pk.id}>
                      <td colSpan={5}>{confirmBlock(pk)}</td>
                    </tr>
                  ) : (
                    <tr key={pk.id}>
                      <td className="max-w-[260px]">{nameCell(pk, 't')}</td>
                      <td>{deviceCell(pk)}</td>
                      <td className="whitespace-nowrap tabular-nums">{fmtDate(pk.createdAt)}</td>
                      <td className="whitespace-nowrap tabular-nums">
                        {pk.lastUsedAt ? fmtDate(pk.lastUsedAt) : 'Never'}
                      </td>
                      <td className="text-right">
                        {lastPasskeyLocked ? (
                          <span className="font-serif text-[13px] text-ink-3 italic">Only way in</span>
                        ) : (
                          deleteButton(pk, true)
                        )}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
            {lastPasskeyLocked && <div className="mt-3 hidden md:block">{lockedLine}</div>}

            <ul className="border-t border-rule md:hidden">
              {passkeys.map((pk) => (
                <li key={pk.id} className="border-b border-rule py-4">
                  {confirmId === pk.id ? (
                    confirmBlock(pk)
                  ) : (
                    <>
                      {nameCell(pk, 'l')}
                      <div className="mt-1">{deviceCell(pk)}</div>
                      <p className="diagram-caption mt-2 tabular-nums">
                        Added {fmtDate(pk.createdAt)}.{' '}
                        {pk.lastUsedAt ? `Last used ${fmtDate(pk.lastUsedAt)}.` : 'Never used.'}
                      </p>
                      <div className="mt-3">{lastPasskeyLocked ? lockedLine : deleteButton(pk, false)}</div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        {/* add a passkey */}
        <div className="mt-6 border-t border-rule pt-5">
          {webauthnSupported ? (
            <>
              <label htmlFor={ids.newPasskey} className="label mb-1.5 block">
                Name this passkey <span className="font-serif font-normal text-ink-4 italic">(optional)</span>
              </label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <div className="min-w-0 sm:flex-1">
                  <input
                    id={ids.newPasskey}
                    type="text"
                    className="field"
                    maxLength={60}
                    placeholder="e.g. Work laptop"
                    value={newPasskeyName}
                    onChange={(e) => setNewPasskeyName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void onAddPasskey()
                      }
                    }}
                    disabled={adding}
                    aria-describedby={ids.newPasskeyHint}
                  />
                  <p id={ids.newPasskeyHint} className={HINT_LINE}>
                    Only you see this. Use the device's name.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onAddPasskey()}
                  disabled={adding}
                  className="btn-primary !min-h-11 w-full shrink-0 sm:w-auto"
                >
                  {adding ? (
                    <>
                      <span aria-hidden="true" className="inline-flex">
                        <Spinner className="!border-paper/30 !border-t-paper" />
                      </span>
                      Adding…
                    </>
                  ) : (
                    'Add a passkey'
                  )}
                </button>
              </div>
              {addError && (
                <p role="alert" className={ERROR_LINE}>
                  {addError}
                </p>
              )}
            </>
          ) : (
            <p className="font-serif text-[13.5px] leading-normal text-ink-3">
              This browser can't create passkeys. Try a current version of Chrome, Safari or Firefox over https,
              or on localhost.
            </p>
          )}
        </div>
      </Section>

      {/* -------------------------------------------------------- password */}
      <Section
        title={user.hasPassword ? 'Change password' : 'Set a password'}
        hint={
          user.hasPassword
            ? 'Changing it signs out every other device. This one stays signed in.'
            : 'You signed in with a passkey. Adding a password gives you a second way in.'
        }
      >
        <form noValidate onSubmit={(e) => void onChangePassword(e)} className="flex max-w-[520px] flex-col gap-4">
          {/* Lets password managers file the new password under the right account. */}
          <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />

          {user.hasPassword && (
            <div className="min-w-0">
              <label htmlFor={ids.current} className="label mb-1.5 block">
                Current password
              </label>
              <div className="relative">
                <input
                  ref={currentRef}
                  id={ids.current}
                  name="current-password"
                  type={showCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="field pr-16"
                  value={current}
                  onChange={(e) => {
                    setCurrent(e.target.value)
                    if (currentError) setCurrentError(null)
                  }}
                  aria-invalid={currentError ? true : undefined}
                  aria-describedby={describedBy(currentError && ids.currentError)}
                />
                <button
                  type="button"
                  className={SHOW_BTN}
                  aria-pressed={showCurrent}
                  aria-controls={ids.current}
                  onClick={() => setShowCurrent((v) => !v)}
                >
                  {showCurrent ? 'Hide' : 'Show'}
                  <span className="sr-only"> current password</span>
                </button>
              </div>
              {currentError && (
                <p id={ids.currentError} className={ERROR_LINE}>
                  {currentError}
                </p>
              )}
            </div>
          )}

          <div className="min-w-0">
            <label htmlFor={ids.password} className="label mb-1.5 block">
              New password
            </label>
            <div className="relative">
              <input
                ref={passwordRef}
                id={ids.password}
                name="new-password"
                type={showNew ? 'text' : 'password'}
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
                className={SHOW_BTN}
                aria-pressed={showNew}
                aria-controls={ids.password}
                onClick={() => setShowNew((v) => !v)}
              >
                {showNew ? 'Hide' : 'Show'}
                <span className="sr-only"> new password</span>
              </button>
            </div>
            {passwordError && (
              <p id={ids.passwordError} className={ERROR_LINE}>
                {passwordError}
              </p>
            )}
            <div id={ids.passwordReq} aria-live="polite" className="mt-1.5 font-serif text-[12.5px] leading-[1.5]">
              <p className={longEnough ? 'text-moss' : 'text-ink-3'}>
                Ten characters or more.
                <span className="sr-only">{longEnough ? ' Done.' : ' Not yet.'}</span>
              </p>
              {common && <p className="text-clay">That password is too common. Pick another.</p>}
            </div>
          </div>

          <div className="min-w-0">
            <label htmlFor={ids.confirm} className="label mb-1.5 block">
              Confirm new password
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
                <p className="mt-1.5 font-serif text-[12.5px] leading-[1.5] text-moss">Passwords match.</p>
              )}
            </div>
          </div>

          <div className="mt-2">
            <div role="status" aria-live="polite">
              {formError && (
                <div className="mb-3 border-l-2 border-clay py-1 pl-3">
                  <p className="font-serif text-[14px] break-words text-clay">{formError}</p>
                </div>
              )}
            </div>
            <button type="submit" className="btn-primary !min-h-11 w-full sm:w-auto" disabled={changing}>
              {changing ? (
                <>
                  <span aria-hidden="true" className="inline-flex">
                    <Spinner className="!border-paper/30 !border-t-paper" />
                  </span>
                  Updating…
                </>
              ) : (
                'Update password'
              )}
            </button>
          </div>
        </form>
      </Section>

      {/* --------------------------------------------------------- leaving */}
      <Section
        tone="bad"
        title="Leaving"
        hint="Signing out ends this session. Your progress and games stay on the server."
      >
        <button
          type="button"
          onClick={() => void onSignOut()}
          disabled={leaving}
          className="btn-ghost !min-h-11 w-full sm:w-auto"
        >
          {leaving ? 'Signing out…' : 'Sign out'}
        </button>
      </Section>
    </div>
  )
}
