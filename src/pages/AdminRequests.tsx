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
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import type {
  DemandReport,
  DemandRow,
  OpeningRequest,
  RequestBulkAction,
  RequestGroup,
} from '../lib/auth-types'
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

type View = 'grouped' | 'individual'

const VIEWS: { value: View; label: string }[] = [
  { value: 'grouped', label: 'Grouped' },
  { value: 'individual', label: 'Individual' },
]

const BULK_ACTIONS: { action: RequestBulkAction; label: string }[] = [
  { action: 'accept', label: 'Accept' },
  { action: 'decline', label: 'Decline' },
  { action: 'ship', label: 'Ship' },
  { action: 'reset', label: 'Reset' },
]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "Accept 3 groups · 5 requests?" — the sentence the confirmation strip speaks. */
const confirmSentence = (action: RequestBulkAction, groups: number, requests: number) => {
  const scope = `${plural(groups, 'group', 'groups')} · ${plural(requests, 'request', 'requests')}`
  switch (action) {
    case 'accept':
      return `Accept ${scope}?`
    case 'decline':
      return `Decline ${scope}?`
    case 'ship':
      return `Mark ${scope} as shipped?`
    case 'reset':
      return `Move ${scope} back to pending?`
  }
}

const sideWord = (side: 'white' | 'black') => (side === 'white' ? 'White' : 'Black')

const groupKey = (g: RequestGroup) => `${g.key}|${g.side}`

/** "3 pending, 1 accepted" — zero counts are skipped, all-zero prints nothing. */
const statusMix = (s: RequestGroup['statuses']) =>
  (['pending', 'accepted', 'declined', 'shipped'] as const)
    .filter((k) => s[k] > 0)
    .map((k) => `${s[k]} ${STATUS_WORD[k]}`)
    .join(', ')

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
 * A real checkbox that can show a partial selection. `indeterminate` has no
 * HTML attribute, so it is set on the node in an effect; `aria-checked="mixed"`
 * says the same thing to assistive tech.
 */
function SelectBox({
  id,
  checked,
  mixed = false,
  disabled = false,
  label,
  onChange,
}: {
  id?: string
  checked: boolean
  mixed?: boolean
  disabled?: boolean
  label?: string
  onChange: (checked: boolean) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed
  }, [mixed, checked])

  return (
    <span className="flex size-9 shrink-0 items-center justify-center">
      <input
        ref={ref}
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={label}
        aria-checked={mixed ? 'mixed' : checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 cursor-pointer accent-forest disabled:cursor-not-allowed"
      />
    </span>
  )
}

interface GroupRowProps {
  group: RequestGroup
  childrenId: string
  members: OpeningRequest[]
  selected: Set<number>
  expanded: boolean
  disabled: boolean
  onToggleExpanded: () => void
  onToggleGroup: (checked: boolean) => void
  onToggleRequest: (id: number, checked: boolean) => void
}

/** One ruled row per opening, with its individual requests folded underneath. */
function GroupRow({
  group,
  childrenId,
  members,
  selected,
  expanded,
  disabled,
  onToggleExpanded,
  onToggleGroup,
  onToggleRequest,
}: GroupRowProps) {
  const total = group.requestIds.length
  const picked = group.requestIds.filter((id) => selected.has(id)).length
  const all = total > 0 && picked === total
  const mixed = picked > 0 && picked < total
  const mix = statusMix(group.statuses)
  const name = group.openingName || group.eco || 'Unnamed opening'

  return (
    <li className="border-b border-rule py-3">
      <div className="flex items-start gap-2">
        <SelectBox
          checked={all}
          mixed={mixed}
          disabled={disabled || total === 0}
          label={`Select all requests for ${name}, ${sideWord(group.side)}`}
          onChange={onToggleGroup}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-1.5">
            <h3 className="min-w-0 font-serif text-[18px] leading-tight font-medium break-words text-ink">
              {group.openingName || '—'}
            </h3>
            <span className="font-serif text-[13px] text-ink-3 tabular-nums">
              {group.eco || '—'}
            </span>
            <span className="font-sans text-[12px] text-ink-3">{sideWord(group.side)}</span>
          </div>

          <p className="mt-1 font-serif text-[13.5px] text-ink-2 tabular-nums">
            {plural(group.count, 'person', 'people')},{' '}
            {plural(group.distinctUsers, 'distinct user', 'distinct users')},{' '}
            {plural(group.totalGames, 'game', 'games')},{' '}
            {group.avgWinRate === null ? (
              'no average win rate yet'
            ) : (
              <span className={group.avgWinRate < 45 ? 'text-clay' : ''}>
                {group.avgWinRate}% average win rate
              </span>
            )}
          </p>

          {mix && <p className="mt-0.5 font-serif text-[13px] text-ink-3 italic">{mix}</p>}

          <div className="mt-1 flex flex-wrap justify-between gap-x-4 gap-y-0.5 font-serif text-[12.5px] text-ink-3">
            <span>First requested {fmtDate(group.firstRequestedAt) || '—'}</span>
            <span>Last requested {fmtDate(group.lastRequestedAt) || '—'}</span>
          </div>

          {total > 0 && (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={childrenId}
              onClick={onToggleExpanded}
              className="mt-1 min-h-9 cursor-pointer border-b-2 border-transparent pb-0.5 font-sans text-[12.5px] text-forest hover:border-forest"
            >
              {expanded ? 'Hide' : 'Show'} {plural(total, 'request', 'requests')}
              <span className="sr-only"> for {name}</span>
            </button>
          )}
        </div>
      </div>

      <ul id={childrenId} hidden={!expanded} className="mt-1 ml-11 border-t border-rule">
        {members.map((r) => (
          <li key={r.id} className="flex items-start gap-2 border-b border-rule py-2.5 last:border-b-0">
            <SelectBox
              checked={selected.has(r.id)}
              disabled={disabled}
              label={`Select request from ${r.email}`}
              onChange={(c) => onToggleRequest(r.id, c)}
            />
            <div className="min-w-0 flex-1 pt-1.5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className="min-w-0 font-sans text-[12.5px] break-words text-ink-2">
                  {r.email}
                </span>
                <span className="font-sans text-[12px] text-ink-3">{fmtDate(r.createdAt)}</span>
                <span
                  className={`ml-auto font-serif text-[13px] italic ${
                    r.status === 'declined' ? 'text-clay' : 'text-ink-3'
                  }`}
                >
                  {STATUS_WORD[r.status]}
                </span>
              </div>
              {r.reason.trim() ? (
                <p className="mt-1 max-w-[68ch] font-serif text-[14px] leading-[1.55] break-words text-ink-2">
                  {r.reason.trim()}
                </p>
              ) : (
                <p className="mt-1 font-serif text-[13.5px] text-ink-4 italic">No reason given.</p>
              )}
            </div>
          </li>
        ))}
      </ul>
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
                  <td className="min-w-0">
                    <span className="block text-[15px] text-ink">{r.openingName || '—'}</span>
                    <span className="mt-1 block max-w-[220px]" aria-hidden="true">
                      <span
                        className="block h-0.5 bg-forest"
                        style={{ width: `${Math.max(3, (r.totalGames / maxGames) * 100)}%` }}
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

  const [view, setView] = useState<View>('grouped')
  const [groups, setGroups] = useState<RequestGroup[] | null>(null)
  const [groupsError, setGroupsError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [bulkNote, setBulkNote] = useState('')
  const [pendingAction, setPendingAction] = useState<RequestBulkAction | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [focusTick, setFocusTick] = useState(0)
  const flashRef = useRef<HTMLParagraphElement>(null)
  // Which action opened the confirmation, and whether Cancel/Esc should hand focus back to it.
  // The action buttons are unmounted while the confirmation is open, so focus is restored in
  // an effect once they are back, not by holding on to a stale node.
  const lastAction = useRef<RequestBulkAction | null>(null)
  const restoreFocus = useRef(false)
  const actionsRef = useRef<HTMLDivElement>(null)
  const confirmBtnRef = useRef<HTMLButtonElement>(null)
  const cancelBtnRef = useRef<HTMLButtonElement>(null)

  const isAdmin = user?.role === 'admin'

  const loadGroups = useCallback(async () => {
    setGroupsError(null)
    try {
      const res = await api.requestGroups()
      setGroups(res.groups)
    } catch (e) {
      setGroups([])
      setGroupsError(
        e instanceof ApiError && (e.status === 403 || e.status === 401)
          ? 'This queue is only readable by an admin.'
          : e instanceof Error
            ? e.message
            : 'The grouped queue could not be loaded.',
      )
    }
  }, [])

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
    void loadGroups()
    void loadDemand()
  }, [authLoading, isAdmin, load, loadGroups, loadDemand])

  // A reload can drop groups; never keep a selected id that no longer exists.
  useEffect(() => {
    if (!groups) return
    const valid = new Set(groups.flatMap((g) => g.requestIds))
    setSelected((prev) => {
      const next = new Set([...prev].filter((id) => valid.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [groups])

  // Nothing selected means nothing to confirm.
  useEffect(() => {
    if (selected.size === 0) setPendingAction(null)
  }, [selected])

  // Move keyboard focus into the confirmation when it opens.
  useEffect(() => {
    if (pendingAction === null) {
      if (restoreFocus.current) {
        restoreFocus.current = false
        const sel = `[data-bulk-action="${lastAction.current}"]`
        actionsRef.current?.querySelector<HTMLElement>(sel)?.focus()
      }
      return
    }
    const target = pendingAction === 'decline' ? cancelBtnRef.current : confirmBtnRef.current
    target?.focus()
  }, [pendingAction])

  // After a bulk write the list reloads under the user's hands: land on the flash.
  useEffect(() => {
    if (focusTick > 0) flashRef.current?.focus()
  }, [focusTick])

  const requestById = useMemo(() => new Map((requests ?? []).map((r) => [r.id, r])), [requests])

  const visibleGroups = useMemo(
    () => (groups ?? []).filter((g) => filter === 'all' || g.statuses[filter] > 0),
    [groups, filter],
  )
  const selectableGroups = useMemo(
    () => visibleGroups.filter((g) => g.requestIds.length > 0),
    [visibleGroups],
  )
  const selectedGroupCount = useMemo(
    () => (groups ?? []).filter((g) => g.requestIds.some((id) => selected.has(id))).length,
    [groups, selected],
  )
  const fullySelected = selectableGroups.filter((g) => g.requestIds.every((id) => selected.has(id)))
  const anySelectedVisible = selectableGroups.some((g) => g.requestIds.some((id) => selected.has(id)))
  const allVisibleSelected =
    selectableGroups.length > 0 && fullySelected.length === selectableGroups.length

  const changeFilter = (next: Filter) => {
    // A selected id the filter hides must not be actioned unseen.
    setSelected(new Set())
    setFilter(next)
  }

  const changeView = (next: View) => {
    setSelected(new Set())
    setView(next)
  }

  const toggleGroup = (g: RequestGroup, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of g.requestIds) {
        if (checked) next.add(id)
        else next.delete(id)
      }
      return next
    })

  const toggleRequest = (id: number, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })

  const toggleAllVisible = (checked: boolean) =>
    setSelected(checked ? new Set(selectableGroups.flatMap((g) => g.requestIds)) : new Set())

  const toggleExpanded = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const cancelConfirm = () => {
    restoreFocus.current = true
    setPendingAction(null)
  }

  /**
   * Apply the confirmed action. The server is the source of truth: there is no
   * optimistic write to undo, so "roll back" means restoring the selection and
   * reloading everything so the screen matches the database.
   */
  const applyBulk = async (action: RequestBulkAction) => {
    const before = new Set(selected)
    const ids = [...before]
    const trimmed = bulkNote.trim()
    const noteBody = trimmed ? { adminNote: trimmed } : {}

    // One whole group with an ECO and no accepted rows: the "three people asked
    // for the same opening" path. by-eco only touches pending rows, so a group
    // that also holds accepted rows goes by id, where nothing is silently left.
    const whole = (groups ?? []).filter(
      (g) =>
        g.requestIds.length === ids.length &&
        g.requestIds.length > 0 &&
        g.requestIds.every((id) => before.has(id)),
    )
    const ecoGroup = whole.length === 1 && whole[0].eco && whole[0].statuses.accepted === 0 ? whole[0] : null

    setBulkBusy(true)
    setFlash(null)
    try {
      const res = ecoGroup
        ? await api.bulkRequestsByEco({ eco: ecoGroup.eco, action, ...noteBody })
        : await api.bulkRequests({ ids, action, ...noteBody })

      let text = `${plural(res.updated, 'request', 'requests')} updated`
      if (res.skipped > 0) {
        text += `, ${res.skipped} skipped.`
        if (ecoGroup) {
          text += ` Skipped: ${plural(res.skipped, 'request', 'requests')} for ${ecoGroup.eco} that ${
            res.skipped === 1 ? 'was' : 'were'
          } not pending, left as they were.`
        } else {
          const done = new Set(res.requests.map((r) => r.id))
          const names = ids
            .filter((id) => !done.has(id))
            .map((id) => requestById.get(id)?.email ?? `request ${id}`)
          const shown = names.slice(0, 3).join(', ')
          const more = names.length > 3 ? ` and ${names.length - 3} more` : ''
          text += ` Skipped: ${shown}${more}, no longer in the queue.`
        }
      } else {
        text += '.'
      }
      setFlash({ ok: true, text })
      setSelected(new Set())
      setBulkNote('')
      setPendingAction(null)
    } catch (e) {
      setSelected(before)
      setPendingAction(null)
      setFlash({
        ok: false,
        text:
          e instanceof ApiError && (e.status === 403 || e.status === 401)
            ? 'That change was refused: admins only.'
            : e instanceof Error
              ? `That change did not stick: ${e.message}. The queue was reloaded from the server.`
              : 'That change did not stick. The queue was reloaded from the server.',
      })
    } finally {
      await Promise.all([loadGroups(), load(), loadDemand()])
      setBulkBusy(false)
      setFocusTick((t) => t + 1)
    }
  }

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
      void loadGroups()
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
          ref={flashRef}
          tabIndex={-1}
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
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-rule-2 py-2.5">
        <div
          role="group"
          aria-label="Filter by status"
          className="flex flex-wrap items-baseline gap-x-5 gap-y-1"
        >
          {FILTERS.map((f) => {
            const active = filter === f.value
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => changeFilter(f.value)}
                aria-pressed={active}
                disabled={bulkBusy}
                className={`min-h-9 cursor-pointer border-b-2 font-sans text-[13px] transition-colors disabled:pointer-events-none disabled:opacity-45 ${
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

        <div role="group" aria-label="Queue view" className="flex items-baseline gap-x-5">
          {VIEWS.map((v) => {
            const active = view === v.value
            return (
              <button
                key={v.value}
                type="button"
                onClick={() => changeView(v.value)}
                aria-pressed={active}
                disabled={bulkBusy}
                className={`min-h-9 cursor-pointer border-b-2 font-sans text-[13px] transition-colors disabled:pointer-events-none disabled:opacity-45 ${
                  active ? 'border-forest text-forest' : 'border-transparent text-ink-3 hover:text-ink'
                }`}
              >
                {v.label}
              </button>
            )
          })}
        </div>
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

      {view === 'grouped' ? (
        <>
          {groupsError && (
            <div className="mt-4">
              <p className="border-l-2 border-clay pl-3 font-serif text-[14px] break-words text-clay">
                {groupsError}
              </p>
              <button type="button" onClick={() => void loadGroups()} className="btn-ghost mt-3">
                Try again
              </button>
            </div>
          )}

          {groups === null ? (
            <div className="mt-4 flex items-center gap-2 border-t border-rule py-6 font-serif text-[14px] text-ink-3">
              <Spinner /> Loading the grouped queue…
            </div>
          ) : visibleGroups.length === 0 ? (
            groupsError ? null : (
              <EmptyState
                title={filter === 'all' ? 'The queue is clear' : `Nothing ${filter}`}
                body={
                  filter === 'all'
                    ? 'No opening is waiting on a decision. New requests appear here as readers make them.'
                    : 'Switch the filter to see the rest of the queue.'
                }
              />
            )
          ) : (
            <>
              <div className="flex items-center gap-2 border-t border-rule border-b border-b-rule-2 py-1">
                <SelectBox
                  id="select-all-groups"
                  checked={allVisibleSelected}
                  mixed={anySelectedVisible && !allVisibleSelected}
                  disabled={bulkBusy || selectableGroups.length === 0}
                  onChange={toggleAllVisible}
                />
                <label
                  htmlFor="select-all-groups"
                  className="min-w-0 cursor-pointer font-sans text-[12.5px] text-ink-2"
                >
                  Select all {plural(selectableGroups.length, 'group', 'groups')}
                </label>
              </div>
              <ul>
                {visibleGroups.map((g, i) => {
                  const key = groupKey(g)
                  return (
                    <GroupRow
                      key={key}
                      group={g}
                      childrenId={`group-requests-${i}`}
                      members={g.requestIds
                        .map((id) => requestById.get(id))
                        .filter((r): r is OpeningRequest => r !== undefined)}
                      selected={selected}
                      expanded={expanded.has(key)}
                      disabled={bulkBusy}
                      onToggleExpanded={() => toggleExpanded(key)}
                      onToggleGroup={(c) => toggleGroup(g, c)}
                      onToggleRequest={toggleRequest}
                    />
                  )
                })}
              </ul>
            </>
          )}

          {selected.size > 0 && (
            <div
              role="region"
              aria-label="Bulk actions"
              onKeyDown={(e) => {
                if (e.key === 'Escape' && pendingAction !== null && !bulkBusy) {
                  e.stopPropagation()
                  cancelConfirm()
                }
              }}
              className="sticky bottom-0 z-10 mt-4 border-t border-rule-2 bg-paper-2 px-3 py-3 sm:px-4"
            >
              <p className="font-serif text-[14px] text-ink tabular-nums">
                {plural(selectedGroupCount, 'group', 'groups')} ·{' '}
                {plural(selected.size, 'request', 'requests')} selected
              </p>

              {pendingAction === null && (
                <>
                  <div className="mt-2 flex flex-col gap-1">
                    <label htmlFor="bulk-note" className="label">
                      Note shown to the requester (optional)
                    </label>
                    <input
                      id="bulk-note"
                      type="text"
                      value={bulkNote}
                      onChange={(e) => setBulkNote(e.target.value.slice(0, 2000))}
                      disabled={bulkBusy}
                      placeholder="e.g. Written, waiting on the line verification pass."
                      className="field"
                    />
                  </div>

                  <div ref={actionsRef} className="mt-3 flex flex-wrap items-center gap-2">
                    {BULK_ACTIONS.map((a) => (
                      <button
                        key={a.action}
                        type="button"
                        data-bulk-action={a.action}
                        disabled={bulkBusy}
                        onClick={() => {
                          lastAction.current = a.action
                          setPendingAction(a.action)
                        }}
                        className={a.action === 'decline' ? 'btn-danger' : 'btn-ghost'}
                      >
                        {a.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => {
                        setSelected(new Set())
                        setPendingAction(null)
                      }}
                      className="btn-quiet ml-auto"
                    >
                      Clear selection
                    </button>
                  </div>
                </>
              )}

              {pendingAction !== null && (
                <div
                  role="alertdialog"
                  aria-labelledby="bulk-confirm-text"
                  className={`mt-3 border-l-2 bg-paper-3 px-3 py-2.5 ${
                    pendingAction === 'decline' ? 'border-clay' : 'border-forest'
                  }`}
                >
                  <p id="bulk-confirm-text" className="font-serif text-[14px] text-ink tabular-nums">
                    {confirmSentence(pendingAction, selectedGroupCount, selected.size)}
                  </p>
                  {bulkNote.trim() && (
                    <p className="mt-1 max-w-[68ch] font-serif text-[13.5px] leading-[1.55] break-words text-ink-2 italic">
                      Note to requester: {bulkNote.trim()}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      ref={confirmBtnRef}
                      type="button"
                      disabled={bulkBusy}
                      onClick={() => void applyBulk(pendingAction)}
                      className={pendingAction === 'decline' ? 'btn-danger' : 'btn-primary'}
                    >
                      {bulkBusy ? (
                        <>
                          <Spinner /> Applying…
                        </>
                      ) : (
                        `${BULK_ACTIONS.find((a) => a.action === pendingAction)?.label} ${plural(selected.size, 'request', 'requests')}`
                      )}
                    </button>
                    <button
                      ref={cancelBtnRef}
                      type="button"
                      disabled={bulkBusy}
                      onClick={cancelConfirm}
                      className="btn-ghost"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      ) : requests === null ? (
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
            else {
              void load()
              void loadGroups()
            }
          }}
          className="ml-auto cursor-pointer text-forest underline underline-offset-2"
        >
          {tab === 'demand' ? 'Reload demand' : 'Reload queue'}
        </button>
      </p>
    </div>
  )
}
