// The study page for a single opening, laid out like a monograph page. Left: the
// board as a printed diagram with its caption, a move strip and the FEN. Right:
// one continuous ruled document — the theory first (explaining the opening is the
// point of the page), then the repertoire with the reason for the selected move
// directly under it, the plain-English guide, the principles glossary, progress
// and a quiet reset. Clicking a move in the line tree walks the board there.
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Chess } from 'chess.js'
import { useApp } from '../App'
import { cardsForOpening, getOpening, getTree } from '../lib/store'
import type { Opening } from '../lib/types'
import { isMature } from '../lib/srs'
import { maxDepth, nodeAt, renderLines } from '../lib/tree'
import { Board } from '../components/Board'
import { LineTree } from '../components/LineTree'
import { MoveTheory, PrinciplesGlossary, TheoryPanel } from '../components/Theory'
import { EmptyState, Progress, SectionTitle, Stat } from '../components/ui'

const START_FEN = new Chess().fen()

/** Replay a SAN path from the initial position. Returns FENs for every ply. */
const replay = (path: string[]) => {
  const chess = new Chess()
  const fens: string[] = [chess.fen()]
  for (const san of path) {
    try {
      chess.move(san)
    } catch {
      break
    }
    fens.push(chess.fen())
  }
  return fens
}

/** Trimmed string, or null when the field is absent/blank (the library is
 *  being extended by another agent, so every explanation field is optional at
 *  runtime and must degrade to "not rendered" rather than "undefined"). */
const text = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null

const listOf = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => text(x)).filter((x): x is string => x !== null) : []

export default function OpeningDetail() {
  const { id } = useParams<{ id: string }>()
  const { cards, settings, reset } = useApp()

  const opening = id ? getOpening(id) : undefined
  const tree = useMemo(() => (opening ? getTree(opening) : null), [opening])

  const [path, setPath] = useState<string[]>([])
  const [resetting, setResetting] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [copied, setCopied] = useState(false)

  // A different opening means a different board.
  useEffect(() => {
    setPath([])
    setConfirmReset(false)
  }, [opening?.id])

  const fens = useMemo(() => replay(path), [path])
  const fen = fens[fens.length - 1] ?? START_FEN

  const siblings = useMemo(() => {
    if (!tree) return { all: [] as string[], index: -1 }
    const node = nodeAt(tree, path.slice(0, -1))
    const all = node ? [...node.children.keys()] : []
    const last = path[path.length - 1]
    return { all, index: last ? all.indexOf(last) : -1 }
  }, [tree, path])

  const current = useMemo(() => (path.length ? nodeAt(tree!, path) : (tree?.root ?? null)), [tree, path])

  const openingCards = useMemo(
    () => (opening ? cardsForOpening(cards, opening.id) : []),
    [cards, opening],
  )
  const due = useMemo(
    () => openingCards.filter((c) => c.dueAt <= Date.now()).length,
    [openingCards],
  )
  const mature = openingCards.filter(isMature).length
  const mastery = openingCards.length ? Math.round((mature / openingCards.length) * 100) : 0

  // Arrow keys step through the line.
  useEffect(() => {
    if (!tree) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setPath((p) => p.slice(0, -1))
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setPath((p) => {
          const node = nodeAt(tree, p)
          const first = node ? [...node.children.keys()][0] : undefined
          return first ? [...p, first] : p
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tree])

  // The notation strip: "1.e4 e5 2.Nf3" — a number before every white move only.
  const notation = useMemo(
    () =>
      path.map((san, i) => ({
        san,
        no: i % 2 === 0 ? `${Math.floor(i / 2) + 1}.` : '',
      })),
    [path],
  )

  if (!opening || !tree) {
    return (
      <div className="max-w-xl pt-8">
        <EmptyState
          title="No such opening"
          body={
            id
              ? `We couldn't find a repertoire called “${id}”. It may have been renamed.`
              : 'That link is missing an opening.'
          }
          action={
            <Link to="/library" className="btn-primary">
              Back to openings
            </Link>
          }
        />
      </div>
    )
  }

  const depth = maxDepth(tree)
  const lines = renderLines(tree)

  // Highlight the move that produced the current position.
  const lastMove = (() => {
    const san = path[path.length - 1]
    const before = fens[fens.length - 2]
    if (!san || !before) return null
    try {
      const played = new Chess(before).move(san)
      return { from: played.from, to: played.to }
    } catch {
      return null
    }
  })()

  // "White to play after 3.Bc4" — a book-diagram caption from the path.
  const caption = (() => {
    if (path.length === 0) return 'Initial position'
    const turn = fen.split(' ')[1] === 'w' ? 'White' : 'Black'
    const ply = path.length - 1
    const dots = ply % 2 === 0 ? '.' : '…'
    return `${turn} to play after ${Math.floor(ply / 2) + 1}${dots}${path[ply]}`
  })()

  const copyFen = async () => {
    try {
      await navigator.clipboard.writeText(fen)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      /* clipboard blocked — the FEN is visible in the readout anyway */
    }
  }

  const doReset = async () => {
    setResetting(true)
    try {
      await reset(opening.id)
      setConfirmReset(false)
    } finally {
      setResetting(false)
    }
  }

  const selectedSan = path.length > 0 ? path[path.length - 1] : undefined
  const selectedPly = path.length - 1
  const lineCount = opening.lines.length

  return (
    <div className="flex flex-col gap-6">
      {/* -------------------------------------------------------- head */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-6">
        <div className="min-w-0 flex-1">
          <Link
            to="/library"
            className="font-sans text-[12.5px] text-ink-3 underline underline-offset-2 hover:text-ink"
          >
            Back to openings
          </Link>
          <h1 className="mt-2 break-words">{opening.name}</h1>
          <p className="diagram-caption mt-1.5">
            {opening.eco}. You play {opening.side === 'white' ? 'White' : 'Black'}. {depth} plies
            across {lineCount} {lineCount === 1 ? 'line' : 'lines'}.
          </p>
        </div>
        <Link to={`/drill/${opening.id}`} className="btn-primary w-full sm:w-auto">
          Drill this opening
        </Link>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)] lg:gap-10">
        {/* ------------------------------------------------- board */}
        <div className="min-w-0 lg:sticky lg:top-6 lg:self-start">
          <div className="board-frame mx-auto w-full max-w-[600px]">
            <Board
              fen={fen}
              orientation={opening.side}
              enabled={false}
              lastMove={lastMove}
              showCoordinates={settings.showCoordinates}
              size="lg"
            />
          </div>
          <p className="diagram-caption mx-auto mt-2 max-w-[600px]" aria-live="polite">
            {caption}
          </p>

          {/* move strip */}
          <div className="mx-auto mt-3 flex max-w-[600px] items-center gap-1 border-y border-rule py-1">
            <button
              type="button"
              onClick={() => setPath((p) => p.slice(0, -1))}
              disabled={path.length === 0}
              className="btn-quiet !min-h-9 !w-9 !p-0 text-[18px]"
              aria-label="Previous move"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => {
                const first = [...(current?.children.keys() ?? [])][0]
                if (first) setPath((p) => [...p, first])
              }}
              disabled={!current || current.children.size === 0}
              className="btn-quiet !min-h-9 !w-9 !p-0 text-[18px]"
              aria-label="Next move"
            >
              ›
            </button>

            <div className="min-w-0 flex-1 overflow-x-auto px-1">
              <div className="notation flex items-baseline gap-1.5 text-[15px] whitespace-nowrap">
                {notation.length === 0 ? (
                  <span className="diagram-caption">no moves played</span>
                ) : (
                  notation.map(({ san, no }, i) => (
                    <span key={i}>
                      {no && <span className="notation-no">{no}</span>}
                      {san}
                    </span>
                  ))
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPath([])}
              disabled={path.length === 0}
              className="btn-quiet !min-h-9 shrink-0 !px-2.5"
            >
              Reset
            </button>
          </div>

          <div className="mx-auto mt-2 flex max-w-[600px] items-center gap-2">
            <code className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-ink-4">{fen}</code>
            <button
              type="button"
              onClick={copyFen}
              className="btn-quiet !min-h-8 shrink-0 !px-2 !py-1"
              aria-label="Copy FEN"
            >
              {copied ? 'Copied' : 'Copy FEN'}
            </button>
          </div>
        </div>

        {/* -------------------------------------------------- the document */}
        <div className="flex min-w-0 flex-col gap-10">
          <TheoryPanel
            opening={opening}
            ply={path.length > 0 ? selectedPly : undefined}
            san={selectedSan}
          />

          <section>
            <SectionTitle
              hint="Click any move to jump to that position."
              action={
                <span className="font-serif text-[12.5px] text-ink-3 tabular-nums">
                  {path.length} of {depth}
                </span>
              }
            >
              The repertoire
            </SectionTitle>

            {siblings.all.length > 1 && (
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-y border-rule py-2">
                <span className="diagram-caption">Alternatives here</span>
                {siblings.all.map((san) => {
                  const on = san === path[path.length - 1]
                  return (
                    <button
                      key={san}
                      type="button"
                      onClick={() => setPath((p) => [...p.slice(0, -1), san])}
                      aria-pressed={on}
                      className={`notation cursor-pointer border-b-2 text-[14.5px] ${
                        on
                          ? 'border-forest font-semibold text-forest'
                          : 'border-transparent text-ink-2 hover:text-ink'
                      }`}
                    >
                      {san}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="max-h-[min(52vh,560px)] overflow-y-auto border-y border-rule pr-1">
              <LineTree lines={lines} selectedPath={path} onSelect={(next) => setPath(next)} />
            </div>

            {selectedSan && (
              <MoveTheory
                className="mt-4"
                openingId={opening.id}
                ply={selectedPly}
                san={selectedSan}
              />
            )}
          </section>

          <OpeningGuide opening={opening} depth={depth} />

          <PrinciplesGlossary />

          <section className="border-t border-rule-2 pt-4">
            <SectionTitle
              hint="Where you are with this opening. The scheduler keeps it moving."
              action={
                <span className="font-serif text-[14px] text-ink-3 tabular-nums">{mastery}%</span>
              }
            >
              Your progress
            </SectionTitle>

            <div className="grid grid-cols-3 gap-4">
              <Stat label="Cards" value={openingCards.length} sub={`${lineCount} lines`} />
              <Stat
                label="Due now"
                value={due}
                sub={due === 0 ? 'all clear' : 'ready to drill'}
                tone={due > 0 ? 'accent' : 'good'}
              />
              <Stat
                label="Mastery"
                value={`${mastery}%`}
                sub={`${mature} mature`}
                tone={mastery >= 60 ? 'good' : 'neutral'}
              />
            </div>
            <div className="mt-4">
              <Progress value={mastery} tone={mastery >= 60 ? 'good' : 'accent'} />
            </div>
            {opening.tags.length > 0 && (
              <p className="mt-3 font-serif text-[13px] text-ink-4 italic">{opening.tags.join(', ')}</p>
            )}
          </section>

          {/* -------------------------------------------------- reset */}
          <section className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-rule-2 pt-4">
            <p className="min-w-0 flex-1 basis-56 font-serif text-[13px] leading-normal text-ink-3">
              Reset progress clears scheduling for this opening only. The review history log is kept.
            </p>
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button type="button" onClick={doReset} disabled={resetting} className="btn-danger">
                  {resetting ? 'Resetting…' : 'Yes, reset'}
                </button>
                <button type="button" onClick={() => setConfirmReset(false)} className="btn-quiet">
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmReset(true)} className="btn-danger">
                Reset progress
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------- about this opening */

/**
 * The plain-English explanation of an opening, set as a ruled document. Ordering
 * is deliberate: why you would play it, what it feels like, what each side is
 * trying to do, the takeaways. Every block is optional: the library can grow
 * these fields at any time, and a missing one must simply not render.
 */
function OpeningGuide({ opening, depth }: { opening: Opening; depth: number }) {
  const summary = text(opening.summary)
  const idea = text(opening.idea)
  const character = text(opening.character)
  const structure = text(opening.structure)
  const whitePlan = text(opening.plans?.white)
  const blackPlan = text(opening.plans?.black)
  const keyIdeas = listOf(opening.keyIdeas)

  // Nothing beyond the bare title to say: don't leave an empty heading behind.
  if (!summary && !idea && !character && !structure && !whitePlan && !blackPlan && !keyIdeas.length) {
    return null
  }

  const facts: { label: string; value: string }[] = []
  if (character) facts.push({ label: 'Character', value: character })
  if (structure) facts.push({ label: 'Typical structure', value: structure })
  facts.push({ label: 'Depth', value: `${depth} plies across ${opening.lines.length} lines` })

  const plans = [
    { side: 'white' as const, plan: whitePlan },
    { side: 'black' as const, plan: blackPlan },
  ].filter((p): p is { side: 'white' | 'black'; plan: string } => p.plan !== null)

  return (
    <section className="min-w-0">
      <SectionTitle hint="Why it exists, what it feels like, and what you are trying to do.">
        About this opening
      </SectionTitle>

      {/* the lede: the one-sentence reason this opening exists */}
      {summary && (
        <p className="max-w-[60ch] font-serif text-[18px] leading-[1.6] break-words text-ink">
          {summary}
        </p>
      )}

      {/* the idea: why play it at all */}
      {idea && (
        <p className="mt-3 max-w-[60ch] font-serif text-[15px] leading-[1.65] break-words text-ink-2">
          {idea}
        </p>
      )}

      {/* facts as a definition list, a rule between rows */}
      <dl className="mt-5 border-t border-rule">
        {facts.map((f) => (
          <div
            key={f.label}
            className="grid gap-x-4 gap-y-0.5 border-b border-rule py-2.5 sm:grid-cols-[120px_minmax(0,1fr)]"
          >
            <dt className="font-sans text-[12px] font-medium text-ink-3">{f.label}</dt>
            <dd className="font-serif text-[14px] leading-[1.6] break-words text-ink-2">{f.value}</dd>
          </div>
        ))}
      </dl>

      {/* what each side wants: the most useful block, so it gets two ruled columns */}
      {plans.length > 0 && (
        <div className="mt-6">
          <h3 className="font-serif text-[15px] leading-tight font-semibold text-ink">
            What each side wants
          </h3>
          <p className="mt-1 font-serif text-[13px] leading-normal text-ink-3 italic">
            Both plans, so you know what your opponent is trying while you get on with yours.
          </p>
          <div
            className={`mt-3 grid gap-x-6 gap-y-4 ${plans.length > 1 ? 'sm:grid-cols-2' : ''}`}
          >
            {plans.map(({ side, plan }) => (
              <div key={side} className="min-w-0 border-t-2 border-rule-2 pt-2">
                <p className="font-sans text-[12px] font-medium text-ink">
                  {side === 'white' ? 'White plans' : 'Black plans'}
                  {opening.side === side && <span className="text-forest">, your side</span>}
                </p>
                <p className="mt-1 font-serif text-[14px] leading-[1.6] break-words text-ink-2">
                  {plan}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* takeaways: not a sequence, so ruled items with a hanging dash */}
      {keyIdeas.length > 0 && (
        <div className="mt-6">
          <h3 className="font-serif text-[15px] leading-tight font-semibold text-ink">Key ideas</h3>
          <ul className="mt-2.5 flex flex-col">
            {keyIdeas.map((k, i) => (
              <li
                key={`${i}-${k.slice(0, 12)}`}
                className="flex items-baseline gap-2 border-b border-rule py-2 first:border-t"
              >
                <span aria-hidden="true" className="w-3 shrink-0 text-ink-4">
                  –
                </span>
                <span className="min-w-0 font-serif text-[14px] leading-[1.6] break-words text-ink-2">
                  {k}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
