// Shared UI primitives. Deliberately dumb: no state, no data fetching, just
// the design-system vocabulary from src/index.css wrapped in typed components.
// Nothing here makes a card: structure comes from hairline rules on bare paper.
import type { JSX, ReactNode } from 'react'
import type { Grade } from '../lib/types'
import { humanInterval } from '../lib/srs'

export type Tone = 'neutral' | 'good' | 'bad' | 'accent'

const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-ink',
  good: 'text-moss',
  bad: 'text-clay',
  accent: 'text-forest',
}

const TONE_BAR: Record<Tone, string> = {
  neutral: 'bg-ink-4',
  good: 'bg-moss',
  bad: 'bg-clay',
  accent: 'bg-forest',
}

// Squared, outlined chips: tone is carried by the hairline and the text color.
const TONE_BADGE: Record<Tone, string> = {
  neutral: 'border-rule-2 text-ink-2',
  good: 'border-moss/45 text-moss',
  bad: 'border-clay/45 text-clay',
  accent: 'border-forest/45 text-forest',
}

/* --------------------------------------------------------------- containers */

export const Panel = ({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}): JSX.Element => <div className={`panel ${className}`}>{children}</div>

export const SectionTitle = ({
  children,
  hint,
  action,
}: {
  children: ReactNode
  hint?: ReactNode
  action?: ReactNode
}): JSX.Element => (
  <div className="mb-4 flex items-start gap-3">
    <div className="min-w-0">
      <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-balance text-ink">
        {children}
      </h2>
      {hint && <p className="mt-1 font-serif text-[13px] leading-normal text-ink-3 italic">{hint}</p>}
    </div>
    {action && <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div>}
  </div>
)

/* -------------------------------------------------------------------- data */

export const Stat = ({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  tone?: Tone
}): JSX.Element => (
  <div className="flex min-w-0 flex-col gap-1">
    <span className="label">{label}</span>
    <span className={`font-serif text-[30px] leading-none font-medium tabular-nums ${TONE_TEXT[tone]}`}>
      {value}
    </span>
    {sub && <span className="truncate font-sans text-[12px] text-ink-3">{sub}</span>}
  </div>
)

export const Progress = ({
  value,
  max = 100,
  tone = 'accent',
  className = '',
}: {
  value: number
  max?: number
  tone?: Tone
  className?: string
}): JSX.Element => {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100))
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={`meter ${className}`}
    >
      <span className={TONE_BAR[tone]} style={{ width: `${pct}%` }} />
    </div>
  )
}

export const Badge = ({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: Tone
  className?: string
}): JSX.Element => (
  <span
    className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 font-sans text-[11.5px] font-medium whitespace-nowrap ${TONE_BADGE[tone]} ${className}`}
  >
    {children}
  </span>
)

/* ------------------------------------------------------------------ states */

export const Spinner = ({ className = '' }: { className?: string }): JSX.Element => (
  <span
    role="status"
    aria-label="Loading"
    className={`inline-block size-3.5 shrink-0 animate-spin rounded-full border-[1.5px] border-forest/20 border-t-forest ${className}`}
  />
)

export const EmptyState = ({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode
  title: ReactNode
  body?: ReactNode
  action?: ReactNode
}): JSX.Element => (
  <div className="flex flex-col items-start gap-2 py-7">
    <div className="flex items-center gap-2">
      {icon && (
        <span aria-hidden="true" className="inline-flex size-[18px] shrink-0 items-center justify-center text-ink-4 [&>svg]:size-[18px]">
          {icon}
        </span>
      )}
      <h3 className="font-serif text-[18px] leading-tight font-medium text-ink">{title}</h3>
    </div>
    {body && <p className="max-w-[46ch] font-serif text-[14px] leading-relaxed text-ink-3">{body}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>
)

/* -------------------------------------------------------------------- srs */

const GRADE_STYLE: Record<Grade, string> = {
  1: 'border-clay/45 text-clay hover:border-clay hover:bg-clay/8',
  2: 'border-forest/45 text-forest hover:border-forest hover:bg-forest/8',
  3: 'border-rule-2 text-ink-2 hover:border-ink-4 hover:bg-paper-3',
  4: 'border-forest/45 text-forest hover:border-forest hover:bg-forest/8',
}

/**
 * One of the four SRS answers. Sized to sit in a `flex gap-2` row (it is
 * `flex-1`), with the human interval underneath and the 1/2/3/4 hint top-right.
 */
export const GradeButton = ({
  grade,
  label,
  interval,
  onClick,
  primary = false,
}: {
  grade: Grade
  label: string
  /** interval in days, as produced by srs.review() */
  interval: number
  onClick: () => void
  primary?: boolean
}): JSX.Element => (
  <button
    type="button"
    onClick={onClick}
    data-grade={grade}
    aria-keyshortcuts={String(grade)}
    aria-label={`${label}, next review in ${humanInterval(interval)}`}
    className={[
      'relative flex min-h-[52px] min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[2px] border bg-transparent px-2 py-2 transition-colors duration-[120ms] select-none',
      GRADE_STYLE[grade],
      primary ? 'border-[1.5px] font-semibold' : '',
    ].join(' ')}
  >
    <span className="kbd absolute top-1 right-1 !min-w-0 !px-1 !py-0 !text-[10px]">{grade}</span>
    <span className="w-full truncate text-center font-sans text-[12px] font-medium">{label}</span>
    <span className="font-serif text-[12px] tabular-nums">{humanInterval(interval)}</span>
  </button>
)
