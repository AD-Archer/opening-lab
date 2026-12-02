// Theory UI, set like an annotated opening monograph.
//
// Every component here degrades to nothing rather than to “undefined”: an
// opening without theory simply renders no panel, and a move the theory module
// cannot explain renders nothing at all. Nothing is a card: the premise is the
// lede, the per-move reason is an indented annotation with a forest rule, and
// lists are ruled like a printed page. Type follows DESIGN.md (serif for the
// reading, sans only for small labels; notation uses the .notation class).
import { useId, useState } from 'react'
import type { JSX } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import {
  getMoveTheory,
  getPrinciple,
  OPENING_THEORY,
  PRINCIPLES,
  type ModelGame,
  type OpeningTheory,
  type Principle,
} from '../data/theory'
import type { Opening } from '../lib/types'

const tidy = (v: unknown): string | null =>
  typeof v === 'string' && v.trim().length > 0 ? v.trim() : null

const listOf = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map((x) => tidy(x)).filter((x): x is string => x !== null)
    : []

/* --------------------------------------------------------------- chips */

/**
 * Tiny label naming the principle a move belongs to. Renders nothing for an
 * unknown id, so it can be dropped anywhere.
 */
export const PrincipleChip = ({
  principle,
  className = '',
}: {
  principle: string
  className?: string
}): JSX.Element | null => {
  const found = getPrinciple(principle)
  if (!found) return null
  return (
    <span title={found.summary} className={`chip text-forest ${className}`}>
      {found.name}
    </span>
  )
}

/* ----------------------------------------------------------- move theory */

/**
 * The reason for one move, with the principle it serves, as an indented
 * annotation: a forest rule on the left, the move label, then the reason.
 * Sits under a move list in the study/drill UI.
 *
 * Returns null when the theory module has nothing to say — the caller does not
 * need to check anything first.
 */
export const MoveTheory = ({
  openingId,
  ply,
  san,
  className = '',
}: {
  openingId: string
  /** 0-based index of the move inside its line */
  ply: number
  san?: string
  className?: string
}): JSX.Element | null => {
  const theory = getMoveTheory(openingId, ply, san)
  const reason = tidy(theory?.reason)
  if (!reason) return null

  const moveLabel = san ? san.replace(/0/g, 'O') : null
  const moveNumber = Math.floor(ply / 2) + 1
  const dots = ply % 2 === 0 ? '.' : '…'

  return (
    <div className={`min-w-0 border-l-2 border-forest py-0.5 pl-3.5 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {moveLabel && (
          <span className="notation text-[14px] font-semibold">
            {moveNumber}
            {dots}
            {moveLabel}
          </span>
        )}
        {theory?.principle && (
          <PrincipleChip principle={theory.principle} className="ml-auto shrink-0" />
        )}
      </div>
      <p className="mt-1 font-serif text-[14.5px] leading-[1.6] break-words text-ink-2">{reason}</p>
      {theory?.alternative && (
        <p className="mt-1.5 font-serif text-[13px] leading-normal text-ink-3 italic">
          The main line plays{' '}
          <span className="notation font-semibold not-italic text-ink-2">
            {theory.alternative.replace(/0/g, 'O')}
          </span>{' '}
          here instead.
        </p>
      )}
    </div>
  )
}

/* ------------------------------------------------------------ the panel */

const SubHeading = ({
  children,
  className = '',
}: {
  children: string
  className?: string
}): JSX.Element => (
  <h3 className={`font-serif text-[15px] leading-tight font-semibold text-ink ${className}`}>{children}</h3>
)

const TradeoffList = ({ items }: { items: string[] }): JSX.Element | null => {
  if (items.length === 0) return null
  return (
    <ul className="flex flex-col">
      {items.map((item, i) => (
        <li
          key={`${i}-${item.slice(0, 10)}`}
          className="flex items-baseline gap-2 border-b border-rule py-2 first:pt-0 last:border-b-0"
        >
          <span aria-hidden="true" className="w-3 shrink-0 text-[12px] text-ink-4">
            –
          </span>
          <span className="min-w-0 font-serif text-[14px] leading-[1.6] break-words text-ink-2">{item}</span>
        </li>
      ))}
    </ul>
  )
}

const MistakeList = ({ items }: { items: string[] }): JSX.Element | null => {
  if (items.length === 0) return null
  return (
    <ul className="flex flex-col">
      {items.map((item, i) => (
        <li
          key={`${i}-${item.slice(0, 10)}`}
          className="flex items-baseline gap-2 border-b border-rule py-2 first:pt-0 last:border-b-0"
        >
          <span aria-hidden="true" className="w-3 shrink-0 text-[13px] text-clay">
            ×
          </span>
          <span className="min-w-0 font-serif text-[14px] leading-[1.6] break-words text-ink-2">{item}</span>
        </li>
      ))}
    </ul>
  )
}

// The one list where numbers are earned: milestones really are a sequence.
const MilestoneList = ({ items }: { items: string[] }): JSX.Element | null => {
  if (items.length === 0) return null
  return (
    <ol className="flex flex-col">
      {items.map((item, i) => (
        <li
          key={`${i}-${item.slice(0, 10)}`}
          className="flex items-baseline gap-2 border-b border-rule py-2 first:pt-0 last:border-b-0"
        >
          <span
            aria-hidden="true"
            className="w-5 shrink-0 text-right font-serif text-[14px] text-forest tabular-nums"
          >
            {i + 1}.
          </span>
          <span className="min-w-0 font-serif text-[14px] leading-[1.6] break-words text-ink-2">{item}</span>
        </li>
      ))}
    </ol>
  )
}

const ModelGameCard = ({ game }: { game: ModelGame }): JSX.Element | null => {
  const white = tidy(game?.white)
  const black = tidy(game?.black)
  const event = tidy(game?.event)
  const watch = tidy(game?.watch)
  if (!white || !black) return null
  return (
    <div className="panel-flat min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="min-w-0 font-serif text-[15px] font-medium break-words text-ink">
          {white} – {black}
        </span>
        <span className="font-sans text-[11.5px] text-ink-3 tabular-nums">
          {game.year}
          {game.result ? `, ${game.result}` : ''}
        </span>
      </div>
      {event && <p className="mt-1 font-sans text-[11.5px] leading-normal break-words text-ink-3">{event}</p>}
      {watch && (
        <p className="mt-2 font-serif text-[14px] leading-[1.6] break-words text-ink-2">{watch}</p>
      )}
    </div>
  )
}

/**
 * The full theory block for one opening: the argument, what it costs, how it
 * usually goes wrong, what to aim for, and one real game to watch.
 *
 * `ply`/`san` optionally pin a single move's theory at the top, which is what
 * the study view passes when the user has stepped through the line.
 */
export const TheoryPanel = ({
  opening,
  ply,
  san,
  className = '',
}: {
  opening: Opening
  ply?: number
  san?: string
  className?: string
}): JSX.Element | null => {
  const theory: OpeningTheory | undefined = opening ? OPENING_THEORY[opening.id] : undefined
  if (!theory) return null

  const premise = tidy(theory.premise)
  const tradeoffs = listOf(theory.tradeoffs)
  const mistakes = listOf(theory.typicalMistakes)
  const milestones = listOf(theory.milestones)
  const hasGame = Boolean(theory.modelGame && tidy(theory.modelGame.white))
  const moveTheory = typeof ply === 'number' ? getMoveTheory(opening.id, ply, san) : null

  if (!premise && !tradeoffs.length && !mistakes.length && !milestones.length && !hasGame) {
    return null
  }

  return (
    <section className={`min-w-0 ${className}`} aria-labelledby={`theory-${opening.id}`}>
      <h2
        id={`theory-${opening.id}`}
        className="border-b border-rule-2 pb-2 font-serif text-[20px] leading-[1.25] font-[550] text-ink"
      >
        The theory
      </h2>

      {premise && (
        <p className="mt-4 max-w-[60ch] font-serif text-[18px] leading-[1.6] break-words text-ink">
          {premise}
        </p>
      )}

      {moveTheory?.reason && (
        <div className="mt-5">
          <MoveTheory openingId={opening.id} ply={ply as number} san={san} />
        </div>
      )}

      <div className="mt-6 grid gap-6 sm:grid-cols-2 sm:gap-8">
        {tradeoffs.length > 0 && (
          <div className="min-w-0">
            <SubHeading>What it costs</SubHeading>
            <div className="mt-2.5">
              <TradeoffList items={tradeoffs} />
            </div>
          </div>
        )}
        {mistakes.length > 0 && (
          <div className="min-w-0 border-l-2 border-clay pl-4">
            <h3 className="font-serif text-[15px] leading-tight font-semibold text-clay">
              How it goes wrong
            </h3>
            <div className="mt-2.5">
              <MistakeList items={mistakes} />
            </div>
          </div>
        )}
      </div>

      {milestones.length > 0 && (
        <div className="mt-6 min-w-0">
          <SubHeading>You have succeeded if, by move 10–12…</SubHeading>
          <div className="mt-2.5">
            <MilestoneList items={milestones} />
          </div>
        </div>
      )}

      {hasGame && (
        <div className="mt-6 min-w-0">
          <SubHeading className="mb-2.5">Watch a real game</SubHeading>
          <ModelGameCard game={theory.modelGame} />
        </div>
      )}
    </section>
  )
}

/* --------------------------------------------------------- the glossary */

const PrincipleRow = ({ principle }: { principle: Principle }): JSX.Element => (
  <li className="min-w-0 border-b border-rule py-3 first:pt-0 last:border-b-0">
    <span className="font-serif text-[14.5px] font-semibold text-ink">{principle.name}</span>
    <p className="mt-0.5 font-serif text-[13.5px] leading-normal break-words text-forest italic">
      {principle.summary}
    </p>
    <p className="mt-1.5 font-serif text-[13.5px] leading-[1.6] break-words text-ink-3">
      {principle.detail}
    </p>
  </li>
)

/**
 * Collapsible glossary of the eight principles — the vocabulary the per-move
 * explanations keep referring back to. Collapsed by default so it can sit at the
 * bottom of a study page without pushing the board off a phone screen.
 */
export const PrinciplesGlossary = ({
  defaultOpen = false,
  className = '',
}: {
  defaultOpen?: boolean
  className?: string
}): JSX.Element => {
  const [open, setOpen] = useState(defaultOpen)
  const panelId = useId()
  const count = PRINCIPLES.length

  return (
    <section className={`min-w-0 border-t border-rule-2 pt-4 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full cursor-pointer items-center gap-2 text-left"
      >
        {open ? (
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-ink-4" />
        ) : (
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-4" />
        )}
        <span className="min-w-0 font-serif text-[20px] leading-[1.25] font-[550] text-ink">
          The eight principles
        </span>
        <span className="ml-auto shrink-0 font-sans text-[12px] text-ink-4 tabular-nums">{count}</span>
      </button>

      <p className="mt-1.5 max-w-[60ch] pl-6 font-serif text-[13px] leading-normal text-ink-3 italic">
        Almost every opening move is serving one of these. Learn them and you can work out the moves
        instead of memorising them.
      </p>

      {open && (
        <ul id={panelId} className="mt-4 flex flex-col">
          {PRINCIPLES.map((principle) => (
            <PrincipleRow key={principle.id} principle={principle} />
          ))}
        </ul>
      )}
    </section>
  )
}
