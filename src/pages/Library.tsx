// The catalogue of openings — browse, filter, sort, drill.
//
// A toolbar under a rule (search, side, level, sort) over a ruled table on wide
// screens, or stacked ruled rows on narrow ones. All filtering is client-side
// over the (small, fixed) repertoire list, so it is instant and works with the
// API offline.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../App'
import { OPENINGS, cardsForOpening, getTree } from '../lib/store'
import { isMature } from '../lib/srs'
import { maxDepth } from '../lib/tree'
import { EmptyState, Progress } from '../components/ui'

type SideFilter = 'all' | 'white' | 'black'
type DifficultyFilter = 'all' | 1 | 2 | 3
type SortMode = 'name' | 'mastery' | 'due'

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
]

const DIFFICULTY_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Beginner',
  2: 'Intermediate',
  3: 'Advanced',
}

const sideWord = (side: 'white' | 'black') => (side === 'white' ? 'White' : 'Black')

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

const Tags = ({ tags }: { tags: string[] }) =>
  tags.length > 0 ? (
    <span className="truncate font-serif text-[12.5px] text-ink-4 italic">
      {tags.slice(0, 3).join(', ')}
    </span>
  ) : null

export default function LibraryPage() {
  const { cards, dueCount, settings } = useApp()
  const [side, setSide] = useState<SideFilter>('all')
  const [difficulty, setDifficulty] = useState<DifficultyFilter>('all')
  const [sort, setSort] = useState<SortMode>('name')
  const [query, setQuery] = useState('')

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
      }
    })

    const q = query.trim().toLowerCase()
    const filtered = enriched.filter((r) => {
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
      return a.opening.name.localeCompare(b.opening.name)
    })
  }, [cards, side, difficulty, sort, query])

  const filtersActive = side !== 'all' || difficulty !== 'all' || query.trim() !== ''

  const resetFilters = () => {
    setSide('all')
    setDifficulty('all')
    setQuery('')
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

      <div className="mt-3 flex items-center gap-3 border-b border-rule-2 pb-2 font-serif text-[12.5px] text-ink-3">
        <span className="tabular-nums">
          {rows.length} of {OPENINGS.length}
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
        <span className="ml-auto hidden italic sm:inline">
          Board coordinates are {settings.showCoordinates ? 'on' : 'off'}.
        </span>
      </div>

      {/* ------------------------------------------------------ list */}
      {rows.length === 0 ? (
        <EmptyState
          title="No openings match"
          body="Try a different side, a lower difficulty, or clear the search."
          action={
            <button type="button" className="btn-ghost" onClick={resetFilters}>
              Reset filters
            </button>
          }
        />
      ) : (
        <>
          <table className="tbl hidden lg:table">
            <thead>
              <tr>
                <th>Opening</th>
                <th>ECO</th>
                <th>Side</th>
                <th>Level</th>
                <th>Depth</th>
                <th className="w-[200px]">Progress</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ opening, due, mastery, total, depth }) => (
                <tr key={opening.id}>
                  <td className="max-w-[380px]">
                    <Link
                      to={`/opening/${opening.id}`}
                      className="font-serif text-[15px] font-medium text-ink hover:text-forest"
                    >
                      {opening.name}
                    </Link>
                    <div className="diagram-caption">{opening.character}</div>
                    <Tags tags={opening.tags} />
                  </td>
                  <td>
                    <span className="label tabular-nums text-ink-3">{opening.eco}</span>
                  </td>
                  <td>{sideWord(opening.side)}</td>
                  <td>{DIFFICULTY_LABEL[opening.difficulty]}</td>
                  <td className="tabular-nums">{depth} plies</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <Progress value={mastery} className="min-w-[64px] flex-1" />
                      <span className="w-10 text-right tabular-nums">{mastery}%</span>
                    </div>
                    <div className="diagram-caption mt-1 tabular-nums">
                      {total} cards, {due > 0 ? `${due} due` : 'none due'}
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-4">
                      <Link
                        to={`/opening/${opening.id}`}
                        className="font-sans text-[13px] text-ink-2 underline underline-offset-2 hover:text-forest"
                      >
                        Study
                      </Link>
                      <Link to={`/drill/${opening.id}`} className="btn-primary !min-h-8 !py-1">
                        Drill
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="lg:hidden">
            {rows.map(({ opening, due, mastery, total, depth }) => (
              <li key={opening.id} className="border-b border-rule py-4">
                <div className="flex items-baseline gap-3">
                  <Link
                    to={`/opening/${opening.id}`}
                    className="min-w-0 font-serif text-[16px] font-medium text-ink"
                  >
                    {opening.name}
                  </Link>
                  <span className="ml-auto shrink-0 font-sans text-[12px] text-ink-3">
                    {sideWord(opening.side)}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="label tabular-nums text-ink-3">{opening.eco}</span>
                  <span className="diagram-caption">{opening.character}</span>
                </div>
                <p className="mt-1 font-sans text-[12.5px] text-ink-3">
                  {DIFFICULTY_LABEL[opening.difficulty]}, {depth} plies
                </p>
                <Tags tags={opening.tags} />
                <div className="mt-2 flex items-center gap-3">
                  <Progress value={mastery} className="min-w-[64px] flex-1" />
                  <span className="w-10 text-right font-serif text-[13px] tabular-nums">{mastery}%</span>
                </div>
                <div className="mt-2 flex items-center gap-4">
                  <span className="diagram-caption tabular-nums">
                    {total} cards, {due > 0 ? `${due} due` : 'none due'}
                  </span>
                  <Link
                    to={`/opening/${opening.id}`}
                    className="ml-auto font-sans text-[13px] text-ink-2 underline underline-offset-2"
                  >
                    Study
                  </Link>
                  <Link to={`/drill/${opening.id}`} className="btn-primary !min-h-8 !py-1">
                    Drill
                  </Link>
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
