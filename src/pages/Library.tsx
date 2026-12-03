// The catalogue of openings — browse, filter, star, drill.
//
// Every row now carries a small read-only diagram of the opening's main line,
// so the catalogue can be scanned by *position* and not only by name. The
// diagram is decorative: the row's control is the link that wraps picture and
// title together, and the board itself is `inert` + `aria-hidden`, so it can
// never swallow a click or add 64 tab stops per row.
//
// The diagrams are static. An animated preview was considered and rejected: it
// would mount a fresh Chess instance and swap ~30 images per row on hover, and
// at 88–112px a moving picture is harder to read than a still one. DESIGN.md
// calls the board "a diagram on a page", and a diagram does not move.
//
// Positions are replayed once, in a `useMemo` with no dependencies, because the
// repertoire is a fixed list — nothing here is fetched, so filtering and sorting
// never recompute a diagram (measured: ~9ms for all 14, paid once).
//
// Stars are the one thing on this page that lives on the server: a star row is
// the practice queue, and the home page reads it. That makes the toggle the only
// optimistic write here. It flips the glyph first, fires one request, and puts
// the old set back if the request fails — a star that silently disappears is
// worse than one that is briefly wrong.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Chess } from 'chess.js'
import { useApp } from '../App'
import { OPENINGS, cardsForOpening, getTree } from '../lib/store'
import { isMature } from '../lib/srs'
import { maxDepth } from '../lib/tree'
import { api } from '../lib/api'
import type { Opening } from '../lib/types'
import { Board } from '../components/Board'
import { EmptyState, Progress, Spinner } from '../components/ui'

type SideFilter = 'all' | 'white' | 'black'
type DifficultyFilter = 'all' | 1 | 2 | 3
type SortMode = 'name' | 'mastery' | 'due' | 'starred'

/** Deep enough to show what the opening *is*, short enough to stay a diagram. */
const DIAGRAM_PLIES = 8

const SIDE_OPTIONS: { value: SideFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
]

const DIFFICULTY_OPTIONS: { value: DifficultyFilter; label: string }[] = [
  { value: 'all', label: 'Any level' },
  { value: 1, label: 'Beginner' },
  { value: 2, label: 'Intermediate' },
  { value: 3, label: 'Advanced' },
]

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: 'name', label: 'Sort by name' },
  { value: 'mastery', label: 'Sort by mastery' },
  { value: 'due', label: 'Sort by due' },
  { value: 'starred', label: 'Starred first' },
]

const DIFFICULTY_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Beginner',
  2: 'Intermediate',
  3: 'Advanced',
}

const sideWord = (side: 'white' | 'black') => (side === 'white' ? 'White' : 'Black')

/* ------------------------------------------------------------------- stars */

/** How long a failed-star note stays on the page. */
const STAR_NOTE_MS = 5000

/**
 * The queue, as a set of ids plus one toggle.
 *
 * `enabled` is false until the store has settled, so a page rendered outside a
 * session never fires a request that would 401. The list is held newest-first,
 * exactly as GET /api/starred returns it, so a toggle only has to prepend or
 * filter — no sort, no refetch.
 */
function useStarred(enabled: boolean) {
  const [ids, setIds] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  // Mirrors `ids` so a toggle reads the truth even when two clicks land before
  // React re-renders (which is exactly when a stale closure would bite).
  const idsRef = useRef<string[]>([])
  const noteTimer = useRef<number | null>(null)

  const apply = useCallback((next: string[]) => {
    idsRef.current = next
    setIds(next)
  }, [])

  const clearNote = useCallback(() => {
    if (noteTimer.current !== null) window.clearTimeout(noteTimer.current)
    noteTimer.current = null
    setNote(null)
  }, [])

  const warn = useCallback((message: string) => {
    if (noteTimer.current !== null) window.clearTimeout(noteTimer.current)
    setNote(message)
    noteTimer.current = window.setTimeout(() => {
      noteTimer.current = null
      setNote(null)
    }, STAR_NOTE_MS)
  }, [])

  useEffect(() => {
    if (!enabled) return
    let alive = true
    api
      .getStarred()
      .then((res) => {
        if (!alive) return
        apply(res.openingIds)
      })
      .catch(() => {
        /* the page still works unstarred; the toggle will report its own errors */
      })
      .finally(() => {
        if (alive) setLoaded(true)
      })
    return () => {
      alive = false
    }
  }, [enabled, apply])

  // Drop the timer if the page unmounts mid-note.
  useEffect(() => () => {
    if (noteTimer.current !== null) window.clearTimeout(noteTimer.current)
  }, [])

  const toggle = useCallback(
    (openingId: string, name: string) => {
      const previous = idsRef.current
      const wasStarred = previous.includes(openingId)
      const next = wasStarred ? previous.filter((id) => id !== openingId) : [openingId, ...previous]

      apply(next)
      clearNote()

      const request = wasStarred ? api.unstarOpening(openingId) : api.starOpening(openingId)
      void request
        .then(() => {
          /* the response only says `starred`, and we already know which way */
        })
        .catch((err: unknown) => {
          apply(previous)
          const reason = err instanceof Error ? err.message : 'the request failed'
          warn(`Could not ${wasStarred ? 'unstar' : 'star'} ${name}. ${reason}`)
        })
    },
    [apply, clearNote, warn],
  )

  const starred = useMemo(() => new Set(ids), [ids])

  return { ids, starred, loaded, note, toggle, clearNote }
}

/* -------------------------------------------------------------------- page */

/**
 * The FEN of an opening's main line, `plies` half-moves in (or the end of the
 * line, whichever comes first). Kept in this file because it is a catalogue
 * concern: one representative picture per row, not a browser.
 */
export function positionFor(opening: Opening, plies = DIAGRAM_PLIES): string {
  const chess = new Chess()
  const sans = (opening.lines[0] ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, plies)
  for (const san of sans) {
    try {
      chess.move(san)
    } catch {
      break // one bad SAN stops the replay; it must not blank the diagram
    }
  }
  return chess.fen()
}

/**
 * The classification line under the title. Facets are optional in the data
 * layer, so fall back to the freeform tags when they are absent.
 */
const facetLine = (opening: Opening): string => {
  const f = opening.facets
  if (!f) return opening.tags.slice(0, 3).join(', ')
  return [f.structure, f.style, f.method, `${f.theory} theory`].join(', ')
}

// Underlined text toggles: the active one is forest with a 2px rule.
const SideToggle = ({ value, onChange }: { value: SideFilter; onChange: (v: SideFilter) => void }) => (
  <div className="flex items-center gap-4" role="group" aria-label="Side">
    {SIDE_OPTIONS.map((o) => (
      <button
        key={o.value}
        type="button"
        onClick={() => onChange(o.value)}
        aria-pressed={value === o.value}
        className={`min-h-9 cursor-pointer border-b-2 font-sans text-[13px] transition-colors ${
          value === o.value
            ? 'border-forest text-forest'
            : 'border-transparent text-ink-3 hover:text-ink'
        }`}
      >
        {o.label}
      </button>
    ))}
  </div>
)

/**
 * A star, drawn rather than typed: the outline is the unstarred state, the
 * filled glyph the starred one. Two states, one shape, no color-only signal —
 * the fill is the difference, so it survives a grayscale screen.
 */
const StarGlyph = ({ filled, size = 15 }: { filled: boolean; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
    className="shrink-0"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth={filled ? 1 : 1.4}
    strokeLinejoin="round"
  >
    <path d="M12 3.4l2.65 5.7 6.2.82-4.55 4.26 1.14 6.12L12 17.4l-5.44 2.9 1.14-6.12L3.15 9.92l6.2-.82z" />
  </svg>
)

/**
 * One star toggle. A real button with `aria-pressed`, so it announces itself as
 * a toggle; the label names the opening in both states. It sits *beside* the
 * row's link, not inside it, so it cannot swallow a navigation — and it stops
 * propagation anyway, because the row will one day be clickable as a whole.
 *
 * The box is 36×40 — the same 40px floor `.btn` uses, so it is a real touch
 * target, while the glyph inside stays 15px and reads as printed punctuation
 * rather than as a button.
 */
const StarToggle = ({
  name,
  starred,
  onToggle,
}: {
  name: string
  starred: boolean
  onToggle: () => void
}) => (
  <button
    type="button"
    aria-pressed={starred}
    aria-label={starred ? `Unstar ${name}` : `Star ${name}`}
    title={starred ? 'Remove from your practice queue' : 'Add to your practice queue'}
    data-star-for={name}
    data-starred={starred ? 'true' : 'false'}
    onClick={(e) => {
      e.preventDefault()
      e.stopPropagation()
      onToggle()
    }}
    className={`inline-flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[2px] border border-transparent transition-colors ${
      starred
        ? 'text-forest hover:bg-forest/8'
        : 'text-ink-4 hover:border-rule-2 hover:text-forest'
    }`}
  >
    <StarGlyph filled={starred} />
  </button>
)

/**
 * One catalogue diagram. `aria-hidden` + `inert` keeps the 64 square buttons out
 * of the tab order and off the hit layer, so a click lands on the row's link and
 * a keyboard user only ever hits the link, the star, Study and Drill.
 *
 * The board caps at 320px but fills its container, so an explicit width here is
 * what scales it down; the frame padding is tightened to 3–4px so the diagram
 * gains squares instead of losing them to a 10px wood border at 88px wide.
 */
const PositionThumb = memo(function PositionThumb({
  fen,
  orientation,
}: {
  fen: string
  orientation: 'white' | 'black'
}) {
  return (
    <div
      aria-hidden="true"
      inert
      className="w-[88px] shrink-0 select-none md:w-[96px] lg:w-[112px] [&_.board-frame]:rounded-[2px] [&_.board-frame]:p-[3px] [&_.board-frame]:shadow-[0_1px_2px_rgba(23,21,18,0.22)] lg:[&_.board-frame]:p-[4px]"
    >
      <Board
        fen={fen}
        orientation={orientation}
        enabled={false}
        showCoordinates={false}
        size="sm"
      />
    </div>
  )
})

// Column widths for the wide catalogue, written once so the header row and the
// body rows can never drift apart. `progress` and `actions` also exist from md
// up (narrower), where ECO/side/level fold into the identity block instead.
const COL = {
  eco: 'w-[52px]',
  side: 'w-[56px]',
  level: 'w-[92px]',
  progress: 'md:w-[150px] lg:w-[168px]',
  actions: 'md:w-[120px] lg:w-[150px]',
} as const

const ACTION_LINK =
  'font-sans text-[13px] text-ink-2 underline underline-offset-2 hover:text-forest'
const DRILL_BUTTON = 'btn-primary !min-h-8 !py-1 whitespace-nowrap'

export default function LibraryPage() {
  const { cards, dueCount, ready, error, refresh } = useApp()
  const [side, setSide] = useState<SideFilter>('all')
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('all')
  const [sort, setSort] = useState<SortMode>('name')
  const [query, setQuery] = useState('')
  const [starredOnly, setStarredOnly] = useState(false)

  // Stars need a session. `settings` is only truthy once the store has read
  // from the API, but `ready` alone is enough: it flips after the first refresh
  // whether that succeeded or not, and a signed-out render never mounts here.
  const { starred, loaded, note, toggle, clearNote } = useStarred(ready)

  // One diagram per opening, computed once: the repertoire is static, so
  // filtering and sorting never replays a line.
  const positions = useMemo(() => {
    const out = new Map<string, string>()
    for (const opening of OPENINGS) {
      out.set(opening.id, positionFor(opening, DIAGRAM_PLIES))
    }
    return out
  }, [])

  const rows = useMemo(() => {
    const now = Date.now()
    const enriched = OPENINGS.map((opening) => {
      const list = cardsForOpening(cards, opening.id)
      const mature = list.filter(isMature).length
      const tree = getTree(opening)
      return {
        opening,
        total: list.length,
        due: list.filter((c) => c.dueAt <= now).length,
        mastery: list.length ? Math.round((mature / list.length) * 100) : 0,
        depth: maxDepth(tree),
        fen: positions.get(opening.id) ?? new Chess().fen(),
        starred: starred.has(opening.id),
      }
    })

    const q = query.trim().toLowerCase()
    const filtered = enriched.filter((r) => {
      if (starredOnly && !r.starred) return false
      if (side !== 'all' && r.opening.side !== side) return false
      if (difficulty !== 'all' && r.opening.difficulty !== difficulty) return false
      if (!q) return true
      const haystack = [
        r.opening.name,
        r.opening.eco,
        r.opening.family,
        r.opening.summary,
        ...r.opening.tags,
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })

    return [...filtered].sort((a, b) => {
      if (sort === 'due') return b.due - a.due || a.opening.name.localeCompare(b.opening.name)
      if (sort === 'mastery') return a.mastery - b.mastery || a.opening.name.localeCompare(b.opening.name)
      if (sort === 'starred') {
        // The queue first, then urgency inside each half: a starred opening is a
        // deliberate choice, so it is never buried under an untouched one.
        return (
          Number(b.starred) - Number(a.starred) ||
          b.due - a.due ||
          a.opening.name.localeCompare(b.opening.name)
        )
      }
      return a.opening.name.localeCompare(b.opening.name)
    })
  }, [cards, side, difficulty, sort, query, positions, starred, starredOnly])

  const filtersActive =
    side !== 'all' || difficulty !== 'all' || query.trim() !== '' || starredOnly

  const resetFilters = () => {
    setSide('all')
    setDifficulty('all')
    setQuery('')
    setStarredOnly(false)
  }

  if (OPENINGS.length === 0) {
    return (
      <div className="max-w-2xl pt-2">
        <EmptyState
          title="The repertoires haven't landed yet"
          body="The opening library is empty or still loading. Give it a moment and refresh."
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-serif text-ink">Openings</h1>
          <p className="prose mt-3 font-serif text-[18px] leading-[1.6] text-ink-2">
            {OPENINGS.length} openings in your repertoire, with {dueCount} card
            {dueCount === 1 ? '' : 's'} due across them.
          </p>
        </div>
        <Link to="/drill" className="btn-primary w-full md:ml-auto md:w-auto">
          Review all
        </Link>
      </div>

      {/* --------------------------------------------------- toolbar */}
      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule-2 pt-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, ECO, tag"
          aria-label="Search openings"
          className="field !w-full sm:!max-w-[280px]"
        />

        {/* The queue filter, set like the side toggles so the toolbar reads as
            one row of switches rather than a menu of unrelated controls. */}
        <button
          type="button"
          onClick={() => setStarredOnly((v) => !v)}
          aria-pressed={starredOnly}
          aria-label={
            starredOnly
              ? 'Show every opening, not only the starred ones'
              : `Show only starred openings (${starred.size})`
          }
          className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 border-b-2 font-sans text-[13px] transition-colors ${
            starredOnly
              ? 'border-forest text-forest'
              : starred.size > 0
                ? 'border-transparent text-ink-2 hover:border-rule-2 hover:text-ink'
                : 'border-transparent text-ink-3 hover:text-ink'
          }`}
        >
          <StarGlyph filled={starredOnly || starred.size > 0} size={13} />
          Starred{starred.size > 0 ? ` (${starred.size})` : ''}
        </button>

        <SideToggle value={side} onChange={setSide} />
        <div className="flex items-center gap-2 sm:ml-auto">
          <select
            value={String(difficulty)}
            onChange={(e) =>
              setDifficulty(e.target.value === 'all' ? 'all' : (Number(e.target.value) as 1 | 2 | 3))
            }
            aria-label="Filter by difficulty"
            className="field !w-auto cursor-pointer"
          >
            {DIFFICULTY_OPTIONS.map((o) => (
              <option key={String(o.value)} value={String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            aria-label="Sort openings"
            className="field !w-auto cursor-pointer"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-rule-2 pb-2 font-serif text-[12.5px] text-ink-3">
        <span className="tabular-nums">
          {rows.length} of {OPENINGS.length}
          {starredOnly ? ' starred' : ''}
        </span>
        {filtersActive && (
          <button
            type="button"
            onClick={resetFilters}
            className="cursor-pointer font-sans text-[12px] text-forest underline underline-offset-2"
          >
            Clear filters
          </button>
        )}
        <span className="ml-auto hidden items-center gap-2 italic sm:inline-flex">
          {!ready ? (
            <>
              <Spinner /> loading your progress
            </>
          ) : !loaded ? (
            'Reading your practice queue…'
          ) : starred.size > 0 ? (
            `${starred.size} starred, in the order you added them.`
          ) : (
            'Star an opening to put it in your practice queue.'
          )}
        </span>
      </div>

      {/* A failed star, said once and quietly. `role="status"` so a screen
          reader hears it without the page stealing focus. */}
      {note && (
        <p
          role="status"
          className="mt-2 flex flex-wrap items-center gap-x-3 font-serif text-[12.5px] text-clay"
        >
          {note}
          <button
            type="button"
            onClick={clearNote}
            className="cursor-pointer font-sans text-[12px] text-clay underline underline-offset-2"
          >
            Dismiss
          </button>
        </p>
      )}

      {error && (
        <p
          role="status"
          className="mt-2 flex flex-wrap items-center gap-x-3 font-serif text-[12.5px] text-clay"
        >
          Your progress could not be loaded. The diagrams and lines below are still correct.
          <button
            type="button"
            onClick={() => void refresh()}
            className="cursor-pointer font-sans text-[12px] text-clay underline underline-offset-2"
          >
            Try again
          </button>
        </p>
      )}

      {/* ------------------------------------------------------ list */}
      {rows.length === 0 ? (
        starredOnly && starred.size === 0 ? (
          <EmptyState
            title="Nothing starred yet"
            body="A star puts an opening in your practice queue, and the queue is what the home page recommends first."
            action={
              <button type="button" className="btn-ghost" onClick={resetFilters}>
                Show every opening
              </button>
            }
          />
        ) : (
          <EmptyState
            title="No openings match"
            body="Try a different side, a lower difficulty, or clear the search."
            action={
              <button type="button" className="btn-ghost" onClick={resetFilters}>
                Reset filters
              </button>
            }
          />
        )
      ) : (
        <>
          {/* the wide catalogue's column legend; decorative on a list, useful to the eye */}
          <div aria-hidden="true" className="hidden border-b border-rule-2 py-2 lg:flex lg:gap-x-5">
            <div className="min-w-0 flex-1 pl-[136px]">
              <span className="label">Opening</span>
            </div>
            <div className={`${COL.eco} shrink-0`}>
              <span className="label">ECO</span>
            </div>
            <div className={`${COL.side} shrink-0`}>
              <span className="label">Side</span>
            </div>
            <div className={`${COL.level} shrink-0`}>
              <span className="label">Level</span>
            </div>
            <div className={`${COL.progress} shrink-0`}>
              <span className="label">Progress</span>
            </div>
            <div className={`${COL.actions} shrink-0 text-right`}>
              <span className="label">Actions</span>
            </div>
          </div>

          <ul>
            {rows.map(({ opening, due, mastery, total, depth, fen, starred: isStarred }) => (
              <li
                key={opening.id}
                className="border-b border-rule transition-colors hover:bg-paper-2"
              >
                {/* `items-center` sits the identity, columns and actions
                    against the middle of the diagram, like a printed plate */}
                <div className="flex items-center gap-x-2 py-3.5 text-[14px] md:gap-x-3 lg:gap-x-5 lg:py-4">
                  {/* A sibling of the link, not a child: a button inside an
                      anchor is invalid, and this way neither control can steal
                      the other's click. */}
                  <StarToggle
                    name={opening.name}
                    starred={isStarred}
                    onToggle={() => toggle(opening.id, opening.name)}
                  />

                  {/* one control per row: picture + identity. The board inside is
                      inert, so this link owns every click over the diagram. */}
                  <Link
                    to={`/opening/${opening.id}`}
                    aria-label={`${opening.name}, ${sideWord(opening.side)}, ${opening.eco}`}
                    className="group flex min-w-0 flex-1 items-center gap-x-3 md:gap-x-4"
                  >
                    <PositionThumb fen={fen} orientation={opening.side} />
                    <div className="min-w-0 flex-1">
                      <span className="block min-w-0 font-serif text-[16px] font-medium text-ink group-hover:text-forest lg:text-[15px]">
                        {opening.name}
                      </span>
                      <p className="diagram-caption mt-0.5 line-clamp-2">{opening.character}</p>
                      <p className="mt-1 truncate font-sans text-[11.5px] text-ink-3">
                        {facetLine(opening)}
                      </p>
                      {/* below lg the table columns fold back into this block, so
                          the row keeps one reading order instead of two */}
                      <p className="mt-0.5 font-sans text-[11.5px] text-ink-3 tabular-nums lg:hidden">
                        {opening.eco}, {sideWord(opening.side)},{' '}
                        {DIFFICULTY_LABEL[opening.difficulty]}, {depth} plies
                      </p>
                    </div>
                  </Link>

                  {/* wide-screen columns (lg and up only: below that they live
                      in the footer strip) */}
                  <div className={`hidden ${COL.eco} shrink-0 lg:block`}>
                    <span className="label tabular-nums text-ink-3">{opening.eco}</span>
                  </div>
                  <div className={`hidden ${COL.side} shrink-0 lg:block`}>
                    {sideWord(opening.side)}
                  </div>
                  <div className={`hidden ${COL.level} shrink-0 lg:block`}>
                    <div>{DIFFICULTY_LABEL[opening.difficulty]}</div>
                    <div className="diagram-caption mt-0.5 tabular-nums">{depth} plies</div>
                  </div>
                  <div className={`hidden ${COL.progress} shrink-0 md:block`}>
                    <div className="flex items-center gap-3">
                      <Progress value={mastery} className="min-w-[64px] flex-1" />
                      <span className="w-10 text-right tabular-nums">{mastery}%</span>
                    </div>
                    <div className="diagram-caption mt-0.5 tabular-nums">
                      {total} cards, {due > 0 ? `${due} due` : 'none due'}
                    </div>
                  </div>
                  <div className={`hidden ${COL.actions} shrink-0 items-center justify-end gap-3 md:flex lg:gap-4`}>
                    <Link to={`/opening/${opening.id}`} className={ACTION_LINK}>
                      Study
                    </Link>
                    <Link to={`/drill/${opening.id}`} className={DRILL_BUTTON}>
                      Drill
                    </Link>
                  </div>
                </div>

                {/* phones: due count, progress and both actions under the picture */}
                <div className="flex items-center gap-x-3 pb-3.5 md:hidden">
                  <span className="diagram-caption shrink-0 tabular-nums">
                    <span className="hidden sm:inline">{total} cards, </span>
                    {due > 0 ? `${due} due` : 'none due'}
                  </span>
                  <Progress value={mastery} className="min-w-[28px] flex-1" />
                  <span className="w-9 shrink-0 text-right font-serif text-[13px] tabular-nums">
                    {mastery}%
                  </span>
                  <span className="ml-auto flex shrink-0 items-center gap-4">
                    <Link to={`/opening/${opening.id}`} className={ACTION_LINK}>
                      Study
                    </Link>
                    <Link to={`/drill/${opening.id}`} className={DRILL_BUTTON}>
                      Drill
                    </Link>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-6 font-serif text-[12.5px] text-ink-3 italic">
        Every opening is drillable even when nothing is due. Practice mode never blocks you.
      </p>
    </div>
  )
}
