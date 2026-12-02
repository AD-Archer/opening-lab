// The triage queue for opening requests: an editor's spike, not a dashboard.
//
// Every request is one ruled entry — the opening asked for, who asked, what
// they said, when, and what has been decided. Actions sit under the entry as
// underlined text, and the decision is written back optimistically: the row
// moves immediately, and reverts with a plain sentence if the server refuses.
//
// Only an admin ever sees this page. For anyone else it renders a plain
// "not found", which is the honest answer: the page does not exist for them,
// and confirming that a queue exists at this address would be a leak.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import type { DemandReport, DemandRow, OpeningRequest } from '../lib/auth-types'
import { useAuth } from '../lib/auth-context'
import { OPENINGS } from '../lib/store'
import { EmptyState, Spinner } from '../components/ui'

type Status = OpeningRequest['status']
type Filter = 'all' | Status
type Tab = 'demand' | 'queue'

/** Every ECO the local library already has a repertoire for. */
const PREP_ECOS = OPENINGS.map((o) => o.eco.toUpperCase())

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'declined', label: 'Declined' },
  { value: 'shipped', label: 'Shipped' },
]

const STATUS_WORD: Record<Status, string> = {
  pending: 'pending',
  accepted: 'accepted',
  declined: 'declined',
  shipped: 'shipped',
}

const ACTIONS: { status: Status; label: string }[] = [
  { status: 'accepted', label: 'Accept' },
  { status: 'shipped', label: 'Mark shipped' },
  { status: 'declined', label: 'Decline' },
  { status: 'pending', label: 'Back to pending' },
]

const sideWord = (side: 'white' | 'black') => (side === 'white' ? 'White' : 'Black')

const fmtDate = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/** The plain answer for anyone who is not an admin. Says nothing else. */
function NotFound() {
  return (
    <div className="mx-auto w-full max-w-2xl pt-6 break-words">
      <h1 className="font-serif text-[28px] leading-tight text-ink">Page not found</h1>
      <p className="prose mt-3 font-serif text-[16px] leading-[1.6] text-ink-2">
        There is nothing at this address.
      </p>
      <p className="mt-5 flex flex-wrap items-baseline gap-x-4 font-sans text-[13px]">
        <Link to="/" className="text-forest underline underline-offset-2">
          Back to today
        </Link>
        <Link to="/requests" className="text-ink-3 underline underline-offset-2 hover:text-ink">
          Request an opening
        </Link>
      </p>
    </div>
  )
}

interface RowProps {
  request: OpeningRequest
  busy: boolean
  onUpdate: (id: number, patch: { status?: Status; adminNote?: string }) => void
}

function QueueRow({ request, busy, onUpdate }: RowProps) {
  const [note, setNote] = useState(request.adminNote)
  const [editing, setEditing] = useState(false)

  // A rollback or another admin's change replaces the row; keep the note honest.
  useEffect(() => {
    setNote(request.adminNote)
  }, [request.adminNote])

  const dirty = note !== request.adminNote

  return (
    <li className="border-b border-rule py-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="min-w-0 font-serif text-[18px] leading-tight font-medium break-words text-ink">
          {request.opening}
        </h3>
        <span className="font-sans text-[12px] text-ink-3">
          {sideWord(request.side)}, {fmtDate(request.createdAt)}
        </span>
        <span
          className={`ml-auto font-serif text-[13px] italic ${
            request.status === 'declined' ? 'text-clay' : 'text-ink-3'
          }`}
        >
          {STATUS_WORD[request.status]}
        </span>
      </div>

      <p className="mt-1 font-sans text-[12.5px] break-words text-ink-2">{request.email}</p>

      {request.gameCount > 0 && (
        <p className="diagram-caption mt-0.5">
          {request.eco ? `${request.eco}, ` : ''}
          {request.gameCount} of their {request.gameCount === 1 ? 'game' : 'games'} in it
          {request.winRate !== null ? `, ${request.winRate}% won` : ''}.
        </p>
      )}

      {request.reason.trim() ? (
        <p className="mt-2 max-w-[68ch] font-serif text-[14.5px] leading-[1.6] break-words text-ink-2">
          {request.reason.trim()}
        </p>
      ) : (
        <p className="mt-2 font-serif text-[14px] text-ink-4 italic">No reason given.</p>
      )}

      {request.adminNote.trim() && !editing && (
        <p className="mt-2 max-w-[68ch] border-l border-rule-2 pl-3 font-serif text-[13.5px] leading-[1.6] break-words text-ink-2">
          Note to requester: {request.adminNote}
        </p>
      )}

      {editing && (
        <div className="mt-3 flex flex-col gap-2">
          <label htmlFor={`note-${request.id}`} className="label">
            Note shown to the requester (optional)
          </label>
          <textarea
            id={`note-${request.id}`}
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 2000))}
            rows={3}
            placeholder="e.g. Written, waiting on the line verification pass."
            className="field resize-y leading-relaxed"
          />
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {ACTIONS.filter((a) => a.status !== request.status).map((a) => (
          <button
            key={a.status}
            type="button"
            disabled={busy}
            onClick={() =>
              onUpdate(request.id, {
                status: a.status,
                ...(dirty ? { adminNote: note } : {}),
              })
            }
            className={`cursor-pointer border-b-2 pb-0.5 font-sans text-[12.5px] transition-colors disabled:pointer-events-none disabled:opacity-45 ${
              a.status === 'declined'
                ? 'border-transparent text-clay hover:border-clay'
                : 'border-transparent text-ink-2 hover:border-rule-2 hover:text-ink'
            }`}
          >
            {a.label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => {
            if (editing && dirty) onUpdate(request.id, { adminNote: note })
            setEditing((v) => !v)
          }}
          disabled={busy}
          className="ml-auto cursor-pointer border-b-2 border-transparent pb-0.5 font-sans text-[12.5px] text-forest hover:border-forest disabled:pointer-events-none disabled:opacity-45"
        >
          {editing ? (dirty ? 'Save note' : 'Done') : request.adminNote ? 'Edit note' : 'Add a note'}
        </button>
      </div>
    </li>
  )
}

/**
 * The demand report: which un-prepped openings actually get played.
 *
 * The table is the answer to "what should be written next" — sorted by games
 * played across every requester, because a request from someone who has played
 * the line forty times is worth more than one from someone who lost once. It is
 * aggregate only: counts of people, counts of games, never a name.
 *
 * `unrequestedHeavy` sits underneath as a secondary list: played a lot, never
 * asked for. Those are the ones nobody thought to request.
 */
function DemandPanel({
  report,
  error,
  busyEco,
  onMarkPlanned,
  onReload,
}: {
  report: DemandReport | null
  error: string | null
  busyEco: string | null
  onMarkPlanned: (row: DemandRow) => void
  onReload: () => void
}) {
  if (error) {
    return (
      <div className="mt-4">
        <p className="border-l-2 border-clay pl-3 font-serif text-[14px] break-words text-clay">
          {error}
        </p>
        <button type="button" onClick={onReload} className="btn-ghost mt-3">
          Try again
        </button>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="mt-4 flex items-center gap-2 border-t border-rule py-6 font-serif text-[14px] text-ink-3">
        <Spinner /> Counting what people play…
      </div>
    )
  }

  const maxGames = Math.max(1, ...report.demand.map((r) => r.totalGames))

  return (
    <section aria-label="Demand for un-prepped openings" className="pt-5">
      <div className="flex flex-col gap-2 border-b border-rule-2 pb-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">
            Played, not prepped
          </h2>
          <p className="mt-1 max-w-[64ch] font-serif text-[14px] leading-normal text-ink-3">
            Openings people have asked for, ranked by the games they have actually played in them.
            The top row is the one costing the most rating points right now.
          </p>
        </div>
        <p className="shrink-0 font-serif text-[12.5px] text-ink-3 tabular-nums">
          {report.demand.length} opening{report.demand.length === 1 ? '' : 's'} requested
        </p>
      </div>

      {report.demand.length === 0 ? (
        <EmptyState
          title="Nothing has been requested yet"
          body="Once a reader asks for an opening from their games, it appears here with how often they play it. The list underneath shows what is being played regardless."
        />
      ) : (
        <>
          <table className="tbl hidden sm:table">
            <thead>
              <tr>
                <th>ECO</th>
                <th>Opening</th>
                <th className="text-right">Requests</th>
                <th className="text-right">Users</th>
                <th className="text-right">Games</th>
                <th className="text-right">Avg win</th>
                <th className="w-px text-right">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {report.demand.map((r) => (
                <tr key={r.eco}>
                  <td className="tabular-nums text-ink-3">{r.eco}</td>
                  <td className="max-w-0 min-w-0">
                    <span className="block truncate text-[15px] text-ink">{r.openingName || '—'}</span>
                    <span className="mt-1 block max-w-[180px]">
                      <span
                        className="block h-0.5 bg-forest"
                        style={{ width: `${Math.max(3, (r.totalGames / maxGames) * 100)}%` }}
                        aria-hidden="true"
                      />
                    </span>
                  </td>
                  <td className="text-right tabular-nums">{r.requestCount}</td>
                  <td className="text-right tabular-nums">{r.distinctUsers}</td>
                  <td className="text-right font-semibold tabular-nums text-ink">{r.totalGames}</td>
                  <td
                    className={`text-right tabular-nums ${
                      r.avgWinRate === null
                        ? 'text-ink-4'
                        : r.avgWinRate < 45
                          ? 'text-clay'
                          : 'text-ink-2'
                    }`}
                  >
                    {r.avgWinRate === null ? '—' : `${r.avgWinRate}%`}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onMarkPlanned(r)}
                      disabled={busyEco !== null}
                      className="cursor-pointer border-b-2 border-transparent pb-0.5 font-sans text-[12.5px] text-forest hover:border-forest disabled:pointer-events-none disabled:opacity-45"
                    >
                      {busyEco === r.eco ? 'Marking…' : 'Mark as planned'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Phone: the same numbers as ruled rows, no horizontal scroll. */}
          <ul className="sm:hidden">
            {report.demand.map((r) => (
              <li key={r.eco} className="border-b border-rule py-3">
                <div className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 font-serif text-[15px] text-ink">
                    {r.openingName || '—'}
                  </span>
                  <span className="shrink-0 font-serif text-[13px] text-ink-3 tabular-nums">{r.eco}</span>
                </div>
                <p className="mt-1 font-serif text-[13.5px] text-ink-2 tabular-nums">
                  {r.totalGames} <span className="text-[12px] text-ink-3">games</span> ·{' '}
                  {r.distinctUsers} <span className="text-[12px] text-ink-3">users</span> ·{' '}
                  {r.requestCount} <span className="text-[12px] text-ink-3">
                    request{r.requestCount === 1 ? '' : 's'}
                  </span>
                  {r.avgWinRate !== null && (
                    <>
                      {' '}
                      · {r.avgWinRate}% <span className="text-[12px] text-ink-3">won</span>
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => onMarkPlanned(r)}
                  disabled={busyEco !== null}
                  className="mt-1.5 min-h-9 cursor-pointer border-b-2 border-transparent pb-0.5 font-sans text-[12.5px] text-forest hover:border-forest disabled:pointer-events-none disabled:opacity-45"
                >
                  {busyEco === r.eco ? 'Marking…' : 'Mark as planned'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-8 border-t border-rule-2 pt-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h3 className="font-serif text-[18px] leading-tight font-medium text-ink">
            Played a lot, never requested
          </h3>
          <span className="diagram-caption">
            No request, no repertoire. The quietest gap in the library.
          </span>
        </div>

        {report.unrequestedHeavy.length === 0 ? (
          <p className="mt-3 font-serif text-[14px] text-ink-3">
            Nothing unaccounted for, or no games imported yet.
          </p>
        ) : (
          <ul className="mt-2">
            {report.unrequestedHeavy.map((h) => (
              <li
                key={h.eco}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-rule py-2.5"
              >
                <span className="w-10 shrink-0 font-serif text-[13px] text-ink-3 tabular-nums">
                  {h.eco}
                </span>
                <span className="min-w-0 flex-1 truncate font-serif text-[15px] text-ink">
                  {h.openingName || '—'}
                </span>
                <span className="font-serif text-[13px] text-ink-2 tabular-nums">
                  {h.games} <span className="text-[12px] text-ink-3">games</span>
                </span>
                <span className="font-serif text-[13px] text-ink-3 tabular-nums">
                  {h.players} <span className="text-[12px] text-ink-4">
                    player{h.players === 1 ? '' : 's'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export default function AdminRequests() {
  const { user, loading: authLoading } = useAuth()

  const [requests, setRequests] = useState<OpeningRequest[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null)

  const [tab, setTab] = useState<Tab>('demand')
  const [demand, setDemand] = useState<DemandReport | null>(null)
  const [demandError, setDemandError] = useState<string | null>(null)
  const [demandBusy, setDemandBusy] = useState<string | null>(null)

  const isAdmin = user?.role === 'admin'

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await api.adminRequests()
      // Newest first, whatever order the server used.
      const sorted = [...res.requests].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      setRequests(sorted)
    } catch (e) {
      setRequests([])
      setError(
        e instanceof ApiError && (e.status === 403 || e.status === 401)
          ? 'This queue is only readable by an admin.'
          : e instanceof Error
            ? e.message
            : 'The queue could not be loaded.',
      )
    }
  }, [])

  const loadDemand = useCallback(async () => {
    setDemandError(null)
    try {
      setDemand(await api.demandReport(PREP_ECOS))
    } catch (e) {
      setDemandError(
        e instanceof ApiError && (e.status === 403 || e.status === 401)
          ? 'Demand is only readable by an admin.'
          : e instanceof Error
            ? e.message
            : 'Demand could not be loaded.',
      )
    }
  }, [])

  useEffect(() => {
    if (authLoading || !isAdmin) return
    void load()
    void loadDemand()
  }, [authLoading, isAdmin, load, loadDemand])

  const counts = useMemo(() => {
    const out: Record<Filter, number> = { all: 0, pending: 0, accepted: 0, declined: 0, shipped: 0 }
    for (const r of requests ?? []) {
      out.all += 1
      out[r.status] += 1
    }
    return out
  }, [requests])

  const shown = useMemo(
    () => (requests ?? []).filter((r) => filter === 'all' || r.status === filter),
    [requests, filter],
  )

  /** Optimistic write with an exact rollback if the server disagrees. */
  const update = async (id: number, patch: { status?: Status; adminNote?: string }) => {
    const before = requests
    setBusyId(id)
    setFlash(null)
    setRequests((prev) =>
      prev ? prev.map((r) => (r.id === id ? { ...r, ...patch } : r)) : prev,
    )
    try {
      const res = await api.updateRequest(id, patch)
      setRequests((prev) => (prev ? prev.map((r) => (r.id === id ? res.request : r)) : prev))
      setFlash({ ok: true, text: `“${res.request.opening}” is now ${STATUS_WORD[res.request.status]}.` })
    } catch (e) {
      setRequests(before)
      setFlash({
        ok: false,
        text:
          e instanceof ApiError && (e.status === 403 || e.status === 401)
            ? 'That change was refused: admins only.'
            : e instanceof Error
              ? `That change did not stick: ${e.message}`
              : 'That change did not stick. Try again.',
      })
    } finally {
      setBusyId(null)
    }
  }

  /** Mark every pending request for one ECO as planned, in a single write. */
  const markPlanned = async (row: DemandRow) => {
    setDemandBusy(row.eco)
    setFlash(null)
    try {
      const res = await api.acceptDemand(row.eco)
      setFlash({
        ok: true,
        text:
          res.accepted > 0
            ? `${row.eco} is planned. ${res.accepted} ${res.accepted === 1 ? 'request' : 'requests'} moved to accepted.`
            : `Nothing pending for ${row.eco}.`,
      })
      setRequests((prev) =>
        prev
          ? prev.map((r) =>
              r.eco && r.eco.toUpperCase() === row.eco && r.status === 'pending'
                ? { ...r, status: 'accepted' as const }
                : r,
            )
          : prev,
      )
      await loadDemand()
    } catch (e) {
      setFlash({
        ok: false,
        text:
          e instanceof ApiError && (e.status === 403 || e.status === 401)
            ? 'That was refused: admins only.'
            : e instanceof Error
              ? `That did not stick: ${e.message}`
              : 'That did not stick. Try again.',
      })
    } finally {
      setDemandBusy(null)
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2 py-10 font-serif text-[14px] text-ink-3">
        <Spinner /> Checking your session…
      </div>
    )
  }

  if (!isAdmin) return <NotFound />

  return (
    <div className="mx-auto w-full max-w-4xl break-words">
      <header className="pb-5">
        <h1 className="font-serif text-ink">Opening requests</h1>
        <p className="prose mt-3 font-serif text-[17px] leading-[1.6] text-ink-2">
          Two questions, in order. First: which openings do people actually play that nobody has
          prep for. Then: what they have asked for, newest first.
        </p>
      </header>

      {/* ------------------------------------------------------------ tabs */}
      <div
        role="tablist"
        aria-label="Request views"
        className="flex flex-wrap items-baseline gap-x-5 gap-y-1 border-y border-rule-2 py-2.5"
      >
        {(
          [
            { id: 'demand' as Tab, label: 'Demand', count: demand?.demand.length ?? null },
            { id: 'queue' as Tab, label: 'Triage queue', count: requests?.length ?? null },
          ]
        ).map((t) => {
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`min-h-9 cursor-pointer border-b-2 font-sans text-[13px] transition-colors ${
                active ? 'border-forest text-forest' : 'border-transparent text-ink-3 hover:text-ink'
              }`}
            >
              {t.label}
              {t.count !== null && (
                <span className="ml-1.5 font-serif text-[12.5px] text-ink-4 tabular-nums">
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {flash && (
        <p
          role="status"
          className={`mt-3 border-l-2 py-1 pl-3 font-serif text-[14px] break-words ${
            flash.ok ? 'border-moss text-moss' : 'border-clay text-clay'
          }`}
        >
          {flash.text}
        </p>
      )}

      {tab === 'demand' ? (
        <DemandPanel
          report={demand}
          error={demandError}
          busyEco={demandBusy}
          onMarkPlanned={(row) => void markPlanned(row)}
          onReload={() => void loadDemand()}
        />
      ) : (
        <>
      {/* --------------------------------------------------------- filters */}
      <div
        role="group"
        aria-label="Filter by status"
        className="flex flex-wrap items-baseline gap-x-5 gap-y-1 border-t border-rule-2 py-2.5"
      >
        {FILTERS.map((f) => {
          const active = filter === f.value
          return (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              aria-pressed={active}
              className={`min-h-9 cursor-pointer border-b-2 font-sans text-[13px] transition-colors ${
                active ? 'border-forest text-forest' : 'border-transparent text-ink-3 hover:text-ink'
              }`}
            >
              {f.label}
              <span className="ml-1.5 font-serif text-[12.5px] text-ink-4 tabular-nums">
                {counts[f.value]}
              </span>
            </button>
          )
        })}
      </div>

      {error && (
        <div className="mt-4">
          <p className="border-l-2 border-clay pl-3 font-serif text-[14px] break-words text-clay">
            {error}
          </p>
          <button type="button" onClick={() => void load()} className="btn-ghost mt-3">
            Try again
          </button>
        </div>
      )}

      {requests === null ? (
        <div className="mt-4 flex items-center gap-2 border-t border-rule py-6 font-serif text-[14px] text-ink-3">
          <Spinner /> Loading the queue…
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          title={filter === 'all' ? 'The queue is empty' : `Nothing ${filter}`}
          body={
            filter === 'all'
              ? 'No opening has been requested yet. Readers reach the form from the home page.'
              : 'Switch the filter to see the rest of the queue.'
          }
        />
      ) : (
        <ul className="mt-1 border-t border-rule">
          {shown.map((r) => (
            <QueueRow key={r.id} request={r} busy={busyId === r.id} onUpdate={(id, patch) => void update(id, patch)} />
          ))}
        </ul>
      )}
        </>
      )}

      <p className="mt-8 flex flex-wrap items-baseline gap-x-4 border-t border-rule-2 pt-4 font-sans text-[12.5px]">
        <Link to="/requests" className="text-ink-3 underline underline-offset-2 hover:text-ink">
          Your own requests
        </Link>
        <Link to="/" className="text-ink-3 underline underline-offset-2 hover:text-ink">
          Back to today
        </Link>
        <button
          type="button"
          onClick={() => {
            if (tab === 'demand') void loadDemand()
            else void load()
          }}
          className="ml-auto cursor-pointer text-forest underline underline-offset-2"
        >
          {tab === 'demand' ? 'Reload demand' : 'Reload queue'}
        </button>
      </p>
    </div>
  )
}
