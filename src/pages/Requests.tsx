// Asking for an opening to be added to the library.
//
// One short explanation, one small form, then your own submissions listed as a
// ruled ledger with an honest status in words. Status is never carried by a
// traffic light: pending, accepted, declined and shipped are set as a phrase
// with a hairline rule, and any note the reader left is printed underneath in
// italics, the way a book prints an editorial annotation.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import type { OpeningRequest } from '../lib/auth-types'
import { OPENINGS } from '../lib/store'
import { useAuth } from '../lib/auth-context'
import { EmptyState, Spinner } from '../components/ui'

type Side = 'white' | 'black'
type Status = OpeningRequest['status']

const REASON_MAX = 500

const STATUS_TEXT: Record<Status, string> = {
  pending: 'Waiting to be read',
  accepted: 'Accepted, not built yet',
  declined: 'Not taken up',
  shipped: 'In the library',
}

const sideWord = (side: Side) => (side === 'white' ? 'White' : 'Black')

const fmtDate = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/** Underlined text control, the same vocabulary the library filters use. */
const TextToggle = ({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: string
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`min-h-9 cursor-pointer border-b-2 font-sans text-[13px] transition-colors ${
      active ? 'border-forest text-forest' : 'border-transparent text-ink-3 hover:text-ink'
    }`}
  >
    {children}
  </button>
)

function RequestRow({ request }: { request: OpeningRequest }) {
  const note = request.adminNote?.trim()
  return (
    <li className="border-b border-rule py-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="min-w-0 font-serif text-[17px] leading-tight font-medium break-words text-ink">
          {request.opening}
        </h3>
        {request.eco && (
          <span className="font-serif text-[13px] text-ink-3 tabular-nums">{request.eco}</span>
        )}
        <span className="font-sans text-[12px] text-ink-3">
          {sideWord(request.side)}, {fmtDate(request.createdAt)}
        </span>
      </div>

      {request.gameCount > 0 && (
        <p className="diagram-caption mt-0.5">
          Sent from {request.gameCount} of your {request.gameCount === 1 ? 'game' : 'games'} in it
          {request.winRate !== null ? `, ${request.winRate}% won` : ''}.
        </p>
      )}

      {request.reason.trim() && (
        <p className="mt-1.5 max-w-[62ch] font-serif text-[14px] leading-[1.6] break-words text-ink-2">
          “{request.reason.trim()}”
        </p>
      )}

      <p
        className={`mt-1.5 font-serif text-[13px] italic ${
          request.status === 'declined' ? 'text-clay' : 'text-ink-3'
        }`}
      >
        {STATUS_TEXT[request.status]}
      </p>

      {note && (
        <p className="mt-1 max-w-[62ch] border-l border-rule-2 pl-3 font-serif text-[13.5px] leading-[1.6] break-words text-ink-2">
          {note}
        </p>
      )}
    </li>
  )
}

export default function Requests() {
  const { user, loading: authLoading } = useAuth()

  const [opening, setOpening] = useState('')
  const [side, setSide] = useState<Side>('white')
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)

  const [requests, setRequests] = useState<OpeningRequest[] | null>(null)
  const [listError, setListError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await api.myRequests()
      setRequests(res.requests)
      setListError(null)
    } catch (e) {
      setRequests([])
      setListError(
        e instanceof ApiError && e.status === 401
          ? 'Sign in to see the requests you have sent.'
          : e instanceof Error
            ? e.message
            : 'Could not load your requests.',
      )
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setRequests([])
      return
    }
    void load()
  }, [authLoading, user, load])

  const trimmed = opening.trim()
  const tooShort = trimmed.length > 0 && trimmed.length < 2
  const canSubmit = trimmed.length >= 2 && !sending && !!user

  const known = useMemo(() => {
    const q = trimmed.toLowerCase()
    if (q.length < 3) return null
    return (
      OPENINGS.find((o) => o.name.toLowerCase() === q) ??
      OPENINGS.find((o) => o.name.toLowerCase().includes(q)) ??
      null
    )
  }, [trimmed])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setSending(true)
    setFormError(null)
    setSent(null)
    try {
      // If the name resolves to an opening we know, carry its ECO along: that is
      // what lets the demand report group requests by opening across users.
      const res = await api.submitRequest({
        opening: trimmed,
        side,
        reason: reason.trim().slice(0, REASON_MAX),
        ...(known ? { eco: known.eco } : {}),
      })
      setOpening('')
      setReason('')
      setSide('white')
      setSent(`“${res.request.opening}” is queued. You'll see its status below.`)
      setRequests((prev) => (prev ? [res.request, ...prev] : [res.request]))
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setFormError('You need to be signed in to request an opening.')
      } else if (err instanceof ApiError && err.status === 429) {
        setFormError('That is plenty of requests for one day. Give us time to read them.')
      } else if (err instanceof ApiError && err.status === 409) {
        // Duplicate pending request: the right answer is reassurance, not an
        // error. Clear the field so the message does not read as a repost.
        setFormError(null)
        setSent(
          `${known ? `${known.eco}, ${known.name}` : trimmed} is already in the queue from an earlier request. Nothing more to send.`,
        )
        setOpening('')
        setReason('')
      } else {
        setFormError(err instanceof Error ? err.message : 'That did not send. Try again.')
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl break-words">
      {/* ------------------------------------------------------------ head */}
      <header className="pb-6">
        <h1 className="font-serif text-ink">Request an opening</h1>
        <p className="prose mt-3 font-serif text-[18px] leading-[1.6] text-ink-2">
          The library is hand-written, not scraped: every opening is a set of lines with a reason
          attached to each move. If the one you play is missing, say so here and it goes on the list
          to be written.
        </p>
        <p className="diagram-caption mt-2">
          A request is a vote, not an order. Requests that more than one person asks for, or that
          explain what keeps going wrong, get built first.
        </p>
      </header>

      {authLoading ? (
        <div className="flex items-center gap-2 border-t border-rule-2 py-6 font-serif text-[14px] text-ink-3">
          <Spinner /> Checking your session…
        </div>
      ) : !user ? (
        <section className="border-t border-rule-2 py-6">
          <p className="font-serif text-[15px] leading-[1.6] text-ink-2">
            Requests are tied to an account so we can tell you when the opening lands.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/login" className="btn-primary">
              Sign in
            </Link>
            <Link to="/register" className="btn-ghost">
              Create an account
            </Link>
          </div>
        </section>
      ) : (
        <form onSubmit={submit} className="border-t border-rule-2 pt-5" noValidate>
          <div className="flex flex-col gap-5">
            {/* opening name */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="request-opening" className="label">
                Which opening?
              </label>
              <input
                id="request-opening"
                type="text"
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
                maxLength={160}
                autoComplete="off"
                placeholder="e.g. King's Indian Attack"
                aria-invalid={tooShort || undefined}
                aria-describedby="request-opening-hint"
                className="field"
              />
              <p id="request-opening-hint" className="diagram-caption">
                {tooShort
                  ? 'A name needs at least two characters.'
                  : known
                    ? `The library already has “${known.name}” (${known.eco}). You can still make the case for a different line.`
                    : 'The name you know it by is enough. Variation names help.'}
              </p>
            </div>

            {/* side */}
            <fieldset className="flex flex-col gap-1.5">
              <legend className="label">Which side do you play in it?</legend>
              <div className="flex items-center gap-5 pt-1">
                {(['white', 'black'] as Side[]).map((s) => (
                  <label key={s} className="flex min-h-9 cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="request-side"
                      value={s}
                      checked={side === s}
                      onChange={() => setSide(s)}
                      className="size-4 accent-[var(--color-forest)]"
                    />
                    <span className="font-sans text-[13px] text-ink-2">{sideWord(s)}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* reason */}
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <label htmlFor="request-reason" className="label">
                  Why this one? (optional)
                </label>
                <span className="ml-auto font-serif text-[12px] text-ink-4 tabular-nums">
                  {reason.length}/{REASON_MAX}
                </span>
              </div>
              <textarea
                id="request-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value.slice(0, REASON_MAX))}
                rows={4}
                placeholder="What you face, what you keep getting wrong, or the line you want covered."
                className="field resize-y leading-relaxed"
              />
              <p className="diagram-caption">
                “I keep getting a bad position out of it” is more useful than a move list.
              </p>
            </div>

            {formError && (
              <p
                role="alert"
                className="border-l-2 border-clay pl-3 font-serif text-[14px] leading-[1.6] text-clay"
              >
                {formError}
              </p>
            )}
            {sent && (
              <p
                role="status"
                className="border-l-2 border-moss pl-3 font-serif text-[14px] leading-[1.6] text-moss"
              >
                {sent}
              </p>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button type="submit" disabled={!canSubmit} className="btn-primary !min-h-11 px-5">
                {sending ? 'Sending…' : 'Send request'}
              </button>
              <Link
                to="/library"
                className="font-sans text-[13px] text-ink-3 underline underline-offset-2 hover:text-ink"
              >
                Check the library first
              </Link>
            </div>
          </div>
        </form>
      )}

      {/* ----------------------------------------------------- past requests */}
      {user && (
        <section className="mt-10 border-t border-rule-2 pt-5">
          <div className="flex flex-wrap items-baseline gap-x-4">
            <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">
              What you have asked for
            </h2>
            {requests && requests.length > 0 && (
              <span className="ml-auto font-serif text-[12.5px] text-ink-3 tabular-nums">
                {requests.length} request{requests.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {listError && (
            <p className="mt-3 border-l-2 border-clay pl-3 font-serif text-[14px] break-words text-clay">
              {listError}
            </p>
          )}

          {requests === null ? (
            <div className="mt-3 flex items-center gap-2 py-4 font-serif text-[14px] text-ink-3">
              <Spinner /> Loading your requests…
            </div>
          ) : requests.length === 0 ? (
            <EmptyState
              title="Nothing requested yet"
              body="Once you send one it appears here with whatever we decide, including the reason if we pass."
              action={
                <Link to="/library" className="btn-ghost">
                  Browse the existing openings
                </Link>
              }
            />
          ) : (
            <ul className="mt-2">
              {requests.map((r) => (
                <RequestRow key={r.id} request={r} />
              ))}
            </ul>
          )}
        </section>
      )}

      <p className="mt-8 flex flex-wrap items-baseline gap-x-4 border-t border-rule-2 pt-4 font-sans text-[12.5px]">
        <Link to="/library" className="text-ink-3 underline underline-offset-2 hover:text-ink">
          Browse the library
        </Link>
        <Link to="/" className="text-ink-3 underline underline-offset-2 hover:text-ink">
          Back to today
        </Link>
      </p>
    </div>
  )
}
