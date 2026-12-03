// One small read-only board, used everywhere a position needs to be *seen*
// rather than named. The library rows, the dashboard's continue-learning list,
// and the game lists on Insights and the opening page all render through this,
// so they cannot drift apart.
//
// It exists because Board's own `size="sm"` caps at 320px — far too large for a
// list row — and its default wood frame eats a fifth of an 88px diagram. The
// frame padding is tightened here rather than in Board so the board component
// keeps one job.
import { Chess } from 'chess.js'
import { Board } from './Board'
import type { Opening } from '../lib/types'

export type PreviewSize = 'xs' | 'sm' | 'md'

const SIZES: Record<PreviewSize, { box: string; pad: string }> = {
  xs: { box: 'w-[56px] sm:w-[64px]', pad: '[&_.board-frame]:!p-[2px]' },
  sm: { box: 'w-[72px] sm:w-[88px]', pad: '[&_.board-frame]:!p-[3px]' },
  md: { box: 'w-[96px] sm:w-[112px]', pad: '[&_.board-frame]:!p-[4px]' },
}

/** Replay an opening's main line to a representative position. */
export function positionFor(opening: Opening, plies = 8): string {
  const chess = new Chess()
  const line = opening.lines[0] ?? ''
  const moves = line.trim().split(/\s+/).filter(Boolean)
  for (let i = 0; i < Math.min(plies, moves.length); i++) {
    try {
      chess.move(moves[i])
    } catch {
      break
    }
  }
  return chess.fen()
}

/**
 * A decorative board. Deliberately `aria-hidden` and `inert`: it adds no tab
 * stops and owns no hit area, so the row or card containing it stays the one
 * interactive element. Screen readers get the label from the surrounding text.
 */
export function BoardPreview({
  fen,
  orientation = 'white',
  size = 'sm',
  className = '',
}: {
  fen: string
  orientation?: 'white' | 'black'
  size?: PreviewSize
  className?: string
}) {
  const { box, pad } = SIZES[size]
  return (
    <div className={`${box} ${pad} shrink-0 ${className}`} aria-hidden="true" inert>
      <Board
        fen={fen}
        orientation={orientation}
        enabled={false}
        showCoordinates={false}
        size="sm"
      />
    </div>
  )
}

/** Convenience: the board for an opening's characteristic position. */
export function OpeningPreview({
  opening,
  size = 'sm',
  className = '',
}: {
  opening: Opening
  size?: PreviewSize
  className?: string
}) {
  return (
    <BoardPreview
      fen={positionFor(opening)}
      orientation={opening.side}
      size={size}
      className={className}
    />
  )
}
