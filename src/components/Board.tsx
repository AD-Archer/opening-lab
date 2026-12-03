// The board. Hand-rolled on top of one CSS grid — no react-chessboard.
// The parent owns the game state; this component only reads `fen` and reports
// moves through `onMove`. All colors come from CSS vars / design tokens.
// Presentation: a wood frame around an inset playing surface, with file and
// rank coordinates printed in the frame's margin like a book diagram.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { JSX, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'

type Orientation = 'white' | 'black'

export interface RecentMove {
  from: string
  to: string
  side: 'w' | 'b'
}

// origin lighter than destination, so the direction of the move reads too
const RECENT_CLS: Record<RecentMove['side'], { from: string; to: string }> = {
  w: { from: 'bg-move-white/40', to: 'bg-move-white/65' },
  b: { from: 'bg-move-black/35', to: 'bg-move-black/55' },
}

export interface BoardProps {
  fen: string
  orientation?: Orientation
  /** legal destination squares for the currently selected/hovered piece */
  onMove?: (move: { from: string; to: string; san: string; promotion?: string }) => void
  /** restrict moves to these squares; if omitted the board is read-only */
  enabled?: boolean
  /** highlight the last move played */
  lastMove?: { from: string; to: string } | null
  /**
   * Each side's most recent move, tinted by the side that played it. When
   * given, it replaces the single `lastMove` tint.
   */
  recentMoves?: RecentMove[]
  /** the move the user got wrong, flashed red */
  wrongMove?: { from: string; to: string } | null
  /** the correct answer, shown in green after a miss */
  hintMove?: { from: string; to: string } | null
  /** clicking a piece you shouldn't move shakes it — set from parent */
  shake?: boolean
  showCoordinates?: boolean
  size?: 'sm' | 'md' | 'lg'
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1']
// max-width per size; `w-full` inside means "fill the container, up to this"
const SIZES = { sm: 'max-w-[320px]', md: 'max-w-[480px]', lg: 'max-w-[640px]' } as const
const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const COLORS: Record<string, string> = { w: 'white', b: 'black' }
const PROMOS = ['q', 'n', 'r', 'b'] as const
const SQ = 12.5 // one square, in % of the board

const buildSquares = (o: Orientation): Square[] => {
  const files = o === 'white' ? FILES : [...FILES].reverse()
  const ranks = o === 'white' ? RANKS : [...RANKS].reverse()
  return ranks.flatMap((r) => files.map((f) => `${f}${r}` as Square))
}
const SQUARES: Record<Orientation, Square[]> = { white: buildSquares('white'), black: buildSquares('black') }

const pieceSrc = (p: { color: string; type: string }) => `/pieces/${p.color}${p.type.toUpperCase()}.svg`

/**
 * Rank/file label, printed in the frame margin rather than on the squares. The
 * frame is `--board-frame`, so the ink is the light square lifted toward white: `--board-coord` itself would vanish into the wood it sits on.
 */
const Coord = ({ text }: { text: string }): JSX.Element => (
  <span
    className="flex items-center justify-center font-serif text-[11px] leading-none font-medium select-none"
    style={{
      color: 'color-mix(in srgb, var(--board-light) 92%, white)',
      fontVariantNumeric: 'tabular-nums',
    }}
  >
    {text}
  </span>
)

interface Drag {
  from: Square
  x: number
  y: number
  size: number
  active: boolean
}

export const Board = ({
  fen,
  orientation = 'white',
  onMove,
  enabled = false,
  lastMove,
  recentMoves,
  wrongMove,
  hintMove,
  shake = false,
  showCoordinates = true,
  size = 'md',
}: BoardProps): JSX.Element => {
  const [selected, setSelected] = useState<Square | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [cursor, setCursor] = useState<Square>('e2')
  const [shaking, setShaking] = useState<{ square: Square; tick: number } | null>(null)
  const touched = useRef<Square | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  // A new position invalidates any half-finished interaction.
  useEffect(() => {
    setSelected(null)
    setDrag(null)
    setPromo(null)
  }, [fen])

  // Esc clears a selection even when focus has drifted off the grid.
  useEffect(() => {
    if (!selected && !promo) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setSelected(null)
      setPromo(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, promo])

  // `shake` is a trigger, not a state: pulse the piece the user last touched.
  useEffect(() => {
    const square = touched.current
    if (!shake || !square) return
    setShaking((prev) => ({ square, tick: (prev?.tick ?? 0) + 1 }))
    const t = window.setTimeout(() => setShaking(null), 450)
    return () => window.clearTimeout(t)
  }, [shake])

  const chess = useMemo(() => {
    try {
      return new Chess(fen)
    } catch {
      return new Chess()
    }
  }, [fen])

  const squares = SQUARES[orientation]
  const targets = useMemo(
    () => (selected && enabled ? chess.moves({ square: selected, verbose: true }) : []),
    [chess, selected, enabled],
  )
  const dests = useMemo(() => new Set(targets.map((m) => m.to as string)), [targets])
  const legal = (from: Square, to: Square) =>
    chess.moves({ square: from, verbose: true }).filter((m) => m.to === to)

  /** Resolve from/to and hand it to the parent — never mutate game state here. */
  const play = (from: Square, to: Square, promotion?: string) => {
    const candidates = legal(from, to)
    if (!candidates.length) return
    // A pawn landing on the last rank: let the user choose before we commit.
    if (!promotion && candidates.some((m) => m.promotion)) return setPromo({ from, to })
    const chosen = promotion ? candidates.find((m) => m.promotion === promotion) : candidates[0]
    if (!chosen) return
    onMove?.({ from, to, san: chosen.san, promotion })
    setSelected(null)
    setPromo(null)
  }

  /** Click semantics, shared by pointer and keyboard. */
  const activate = (square: Square) => {
    if (promo) return void setPromo(null)
    if (selected === square) return void setSelected(null)
    if (selected && dests.has(square)) return void play(selected, square)
    const piece = chess.get(square)
    setSelected(piece && piece.color === chess.turn() ? square : null)
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>, square: Square) => {
    touched.current = square
    if (!enabled) return
    e.preventDefault()
    if (promo) return void setPromo(null)
    const piece = chess.get(square)
    if (!piece || piece.color !== chess.turn() || selected === square) return void activate(square)
    setSelected(square)
    const rect = gridRef.current?.getBoundingClientRect()
    if (!rect) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ from: square, x: e.clientX, y: e.clientY, size: rect.width / 8, active: false })
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return
    if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 5) return
    setDrag({ ...drag, active: true, x: e.clientX, y: e.clientY })
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag
    setDrag(null)
    if (!d?.active) return
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-square]')
    const to = el?.getAttribute('data-square') as Square | null | undefined
    if (!to || to === d.from) return
    if (dests.has(to)) return void play(d.from, to)
    const piece = chess.get(to)
    setSelected(piece && piece.color === chess.turn() ? to : null)
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, square: Square) => {
    const idx = squares.indexOf(square)
    const step = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (step !== undefined) {
      e.preventDefault()
      if ((step === -1 && idx % 8 === 0) || (step === 1 && idx % 8 === 7)) return
      const next = squares[idx + step]
      if (!next) return
      setCursor(next)
      gridRef.current?.querySelector<HTMLElement>(`[data-square="${next}"]`)?.focus()
      return
    }
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (enabled) activate(square)
  }

  // In check? Ring the king's square — cheap, and it reads well at a glance.
  const checkSquare = useMemo(
    () => (chess.isCheck() ? (chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? null) : null),
    [chess],
  )

  // Newest cue wins: the wrong move is drawn last so it covers the hint.
  const tints: { move: { from: string; to: string } | null | undefined; cls: string; fromCls?: string }[] = [
    ...(recentMoves
      ? recentMoves.map((m) => ({ move: m, cls: RECENT_CLS[m.side].to, fromCls: RECENT_CLS[m.side].from }))
      : [{ move: lastMove, cls: 'bg-forest/22' }]),
    { move: hintMove, cls: 'bg-moss/30' },
    { move: wrongMove, cls: 'bg-clay/30' },
  ]

  const ranks = orientation === 'white' ? RANKS : [...RANKS].reverse()
  const files = orientation === 'white' ? FILES : [...FILES].reverse()
  const margin = showCoordinates ? '14px' : '0px'

  return (
    <div className={`relative mx-auto w-full select-none ${SIZES[size]}`}>
      <div className="board-frame">
        {/* corner spacer, rank labels, board, file labels */}
        <div className="grid" style={{ gridTemplateColumns: `${margin} 1fr`, gridTemplateRows: `1fr ${margin}` }}>
          {showCoordinates ? (
            <div aria-hidden="true" className="grid grid-rows-8 pr-[3px]">
              {ranks.map((r) => (
                <Coord key={r} text={r} />
              ))}
            </div>
          ) : (
            <div />
          )}
          <div className="board-surface">
            <div
              ref={gridRef}
              className="relative grid aspect-square w-full grid-cols-8"
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
            >
              {squares.map((square) => {
                const piece = chess.get(square)
                const white = (FILES.indexOf(square[0]) + Number(square[1])) % 2 === 0 // a1 is dark
                const isSelected = selected === square
                const isDest = enabled && dests.has(square)
                const isCapture =
                  isDest && (!!piece || targets.some((m) => m.to === square && m.isEnPassant()))
                const canGrab = enabled && !!piece && piece.color === chess.turn()

                return (
                  <button
                    key={square}
                    type="button"
                    data-square={square}
                    tabIndex={cursor === square ? 0 : -1}
                    aria-label={`${square}, ${piece ? `${COLORS[piece.color]} ${NAMES[piece.type]}` : 'empty'}`}
                    aria-pressed={isSelected}
                    onPointerDown={(e) => onPointerDown(e, square)}
                    onKeyDown={(e) => onKeyDown(e, square)}
                    onFocus={() => setCursor(square)}
                    className={[
                      'relative flex items-center justify-center focus-visible:outline-offset-[-2px]',
                      white ? 'sq-light' : 'sq-dark',
                      enabled ? 'touch-none' : '',
                      canGrab ? 'cursor-grab' : isDest ? 'cursor-pointer' : '',
                      drag?.active && canGrab ? 'cursor-grabbing' : '',
                    ].join(' ')}
                  >
                    {tints.map(
                      (t, i) =>
                        t.move &&
                        (t.move.from === square || t.move.to === square) && (
                          <span
                            key={i}
                            className={`pointer-events-none absolute inset-0 ${
                              t.move.from === square && t.fromCls ? t.fromCls : t.cls
                            }`}
                          />
                        ),
                    )}
                    {checkSquare === square && (
                      <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(142,59,46,0.45),transparent_72%)]" />
                    )}
                    {isSelected && <span className="pointer-events-none absolute inset-0 bg-forest/26" />}

                    {piece && !(drag?.active && drag.from === square) && (
                      <img
                        key={shaking?.square === square ? `shake-${shaking.tick}` : `${piece.color}${piece.type}`}
                        src={pieceSrc(piece)}
                        alt=""
                        draggable={false}
                        style={{ WebkitTouchCallout: 'none' }}
                        className={`pointer-events-none absolute inset-0 size-full object-contain p-[3%] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] ${
                          shaking?.square === square ? 'animate-shake' : ''
                        }`}
                      />
                    )}

                    {isDest && !isCapture && (
                      <span className="pointer-events-none absolute size-[24%] rounded-full bg-forest/40" />
                    )}
                    {isCapture && (
                      <span className="pointer-events-none absolute inset-[7%] rounded-full border-2 border-forest/55" />
                    )}
                  </button>
                )
              })}

              {promo && (
                <>
                  <div className="absolute inset-0 z-20" onClick={() => setPromo(null)} />
                  <div
                    className="animate-pop absolute z-30 overflow-hidden rounded-[2px] border border-rule-2 bg-paper-2"
                    style={{
                      left: `${(squares.indexOf(promo.to) % 8) * SQ}%`,
                      top: `${Math.min(squares.indexOf(promo.to) / 8, 4) * SQ}%`,
                      width: `${SQ}%`,
                      height: '50%',
                    }}
                  >
                    {PROMOS.map((p, i) => (
                      <button
                        key={p}
                        type="button"
                        aria-label={`Promote to ${NAMES[p]}`}
                        onClick={() => play(promo.from, promo.to, p)}
                        className={`flex h-1/4 w-full cursor-pointer items-center justify-center transition-colors hover:bg-forest/20 ${
                          i === 0 ? 'bg-forest/8' : ''
                        }`}
                      >
                        <img
                          src={pieceSrc({ color: chess.get(promo.from)?.color ?? 'w', type: p })}
                          alt=""
                          draggable={false}
                          className="pointer-events-none size-full object-contain p-[6%]"
                        />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
          <div />
          {showCoordinates ? (
            <div aria-hidden="true" className="grid grid-cols-8 pt-[3px]">
              {files.map((f) => (
                <Coord key={f} text={f} />
              ))}
            </div>
          ) : (
            <div />
          )}
        </div>
      </div>

      {/* floating piece while dragging — pointer events, not the HTML5 drag API */}
      {drag?.active &&
        (() => {
          const p = chess.get(drag.from)
          if (!p) return null
          return (
            <img
              src={pieceSrc(p)}
              alt=""
              draggable={false}
              className="pointer-events-none fixed z-50 object-contain p-[3%] drop-shadow-[0_8px_14px_rgba(0,0,0,0.6)]"
              style={{
                left: drag.x - drag.size / 2,
                top: drag.y - drag.size / 2,
                width: drag.size,
                height: drag.size,
              }}
            />
          )
        })()}
    </div>
  )
}
