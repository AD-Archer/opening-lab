// The board. Hand-rolled on top of one CSS grid — no react-chessboard.
// The parent owns the game state; this component only reads `fen` and reports
// moves through `onMove`. All colors come from CSS vars / design tokens.
// Presentation: a wood frame around an inset playing surface, with file and
// rank coordinates printed in the frame's margin like a book diagram.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  /** a square to ring, e.g. the piece a hint says to move */
  markSquare?: string | null
  /** an arrow the app draws, e.g. where a hint says the piece goes */
  hintArrow?: { from: string; to: string } | null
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

/* ------------------------------------------------------------ move slide */

// How long a piece takes to slide to its new square. The pause before a reply
// belongs to the drill (the opponent's beat), so the slide starts at once.
const SLIDE_MS = 260
// how long your own last move stays tinted before it fades out
// How long each side's move tint stays before it fades. Yours goes quickly:
// you know what you just played. The reply stays a little longer so it can be
// read, then clears too, so the board is never left carrying stale color.
const TINT_MS = { mine: 1200, theirs: 2000 } as const
const SLIDE_DELAY_MS = 0

type Placement = Map<string, string>

const placementOf = (fen: string): Placement => {
  const out: Placement = new Map()
  try {
    for (const row of new Chess(fen).board())
      for (const cell of row) if (cell) out.set(cell.square, `${cell.color}${cell.type}`)
  } catch {
    // an unreadable fen just means nothing to animate
  }
  return out
}

/**
 * Which pieces of `color` moved between two positions, as destination square →
 * origin square. Reads the two placements rather than being told the move, so
 * it covers castling (two pieces), captures, and two moves landing at once.
 * A jump to an unrelated position (a new line) changes too many squares to be
 * a move, and animates nothing.
 */
const slidesBetween = (before: string, after: string, color: string): Map<string, string> => {
  const a = placementOf(before)
  const b = placementOf(after)
  const arrived: string[] = []
  const left: string[] = []
  for (const [sq, pc] of b) if (a.get(sq) !== pc) arrived.push(sq)
  for (const [sq, pc] of a) if (b.get(sq) !== pc) left.push(sq)
  const out = new Map<string, string>()
  if (arrived.length > 4 || left.length > 4) return out
  const dist = (x: string, y: string) =>
    Math.abs(x.charCodeAt(0) - y.charCodeAt(0)) + Math.abs(Number(x[1]) - Number(y[1]))
  const used = new Set<string>()
  for (const to of arrived) {
    const pc = b.get(to)!
    if (pc[0] !== color) continue
    const from = left
      .filter((sq) => !used.has(sq) && a.get(sq) === pc)
      .sort((x, y) => dist(x, to) - dist(y, to))[0]
    if (!from) continue
    used.add(from)
    out.set(to, from)
  }
  return out
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/* ---------------------------------------------------------------- shapes */

// Right-click annotations, as on any chess site: drag for an arrow, click for
// a circle. Modifier keys pick the color; a left click clears them all.
type ShapeColor = 'green' | 'red' | 'blue' | 'yellow'
interface Shape {
  from: string
  to: string
  color: ShapeColor
}
const SHAPE_FILL: Record<ShapeColor, string> = {
  green: '#15781b',
  red: '#b0281a',
  blue: '#003088',
  yellow: '#d49a00',
}
const shapeColor = (e: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }): ShapeColor =>
  e.shiftKey ? 'red' : e.altKey ? 'blue' : e.ctrlKey || e.metaKey ? 'yellow' : 'green'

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
  markSquare = null,
  hintArrow = null,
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
  const [shapes, setShapes] = useState<Shape[]>([])
  const [drawing, setDrawing] = useState<{ from: Square; to: Square; color: ShapeColor } | null>(null)

  // A new position invalidates any half-finished interaction, and the arrows
  // drawn on the old one.
  useEffect(() => {
    setSelected(null)
    setDrag(null)
    setPromo(null)
    setShapes([])
    setDrawing(null)
  }, [fen])

  /*
   * The opponent's pieces slide; yours land where you put them. Measured before
   * paint (layout effect), so the piece never flashes on its new square first:
   * frame one draws it offset back on its origin, frame two releases it.
   */
  /*
   * Move tints are a moment, not a state. Each one fades on its own clock from
   * the moment it appears, so the opponent's reply landing does not restart
   * the timer on the move you played just before it.
   */
  const mine = orientation === 'white' ? 'w' : 'b'
  const tintKey = (m: RecentMove) => `${m.side}:${m.from}${m.to}`
  const tintSig = (recentMoves ?? []).map(tintKey).join(',')
  const [faded, setFaded] = useState<ReadonlySet<string>>(() => new Set())
  const tintTimers = useRef(new Map<string, number>())
  useEffect(() => {
    const moves = recentMoves ?? []
    const live = new Set(moves.map(tintKey))
    for (const [k, t] of tintTimers.current) {
      if (live.has(k)) continue
      window.clearTimeout(t)
      tintTimers.current.delete(k)
    }
    // a move that comes back (a restarted line) must show again
    setFaded((prev) => {
      const kept = [...prev].filter((k) => live.has(k))
      return kept.length === prev.size ? prev : new Set(kept)
    })
    for (const m of moves) {
      const k = tintKey(m)
      if (tintTimers.current.has(k)) continue
      const ms = m.side === mine ? TINT_MS.mine : TINT_MS.theirs
      tintTimers.current.set(
        k,
        window.setTimeout(() => setFaded((prev) => new Set([...prev, k])), ms),
      )
    }
  }, [tintSig, mine])
  useEffect(() => {
    const timers = tintTimers.current
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [])

  const prevFen = useRef(fen)
  const [slides, setSlides] = useState<{ map: Map<string, string>; run: boolean } | null>(null)
  useLayoutEffect(() => {
    const before = prevFen.current
    prevFen.current = fen
    if (before === fen || prefersReducedMotion()) return
    const map = slidesBetween(before, fen, orientation === 'white' ? 'b' : 'w')
    if (!map.size) return void setSlides(null)
    setSlides({ map, run: false })
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setSlides((cur) => (cur && cur.map === map ? { map, run: true } : cur)))
    })
    const done = window.setTimeout(
      () => setSlides((cur) => (cur && cur.map === map ? null : cur)),
      SLIDE_MS + SLIDE_DELAY_MS + 80,
    )
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      window.clearTimeout(done)
    }
  }, [fen, orientation])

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
    if (e.button === 2) {
      e.preventDefault()
      gridRef.current?.setPointerCapture(e.pointerId)
      setDrawing({ from: square, to: square, color: shapeColor(e) })
      return
    }
    if (e.button === 0 && shapes.length) setShapes([])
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

  const squareAt = (x: number, y: number) =>
    (document.elementFromPoint(x, y)?.closest('[data-square]')?.getAttribute('data-square') ?? null) as Square | null

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drawing) {
      const to = squareAt(e.clientX, e.clientY)
      if (to && to !== drawing.to) setDrawing({ ...drawing, to })
      return
    }
    if (!drag) return
    if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 5) return
    setDrag({ ...drag, active: true, x: e.clientX, y: e.clientY })
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drawing) {
      const to = squareAt(e.clientX, e.clientY) ?? drawing.to
      const shape: Shape = { from: drawing.from, to, color: drawing.color }
      setDrawing(null)
      // drawing the same shape again erases it; a new color replaces the old
      setShapes((cur) => {
        const same = cur.find((s) => s.from === shape.from && s.to === shape.to)
        const rest = cur.filter((s) => s !== same)
        return same && same.color === shape.color ? rest : [...rest, shape]
      })
      return
    }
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
  const tints: {
    move: { from: string; to: string } | null | undefined
    cls: string
    fromCls?: string
    faded?: boolean
  }[] = [
    ...(recentMoves
      ? recentMoves.map((m) => ({
          move: m,
          cls: RECENT_CLS[m.side].to,
          fromCls: RECENT_CLS[m.side].from,
          faded: faded.has(tintKey(m)),
        }))
      : [{ move: lastMove, cls: 'bg-forest/22' }]),
    { move: hintMove, cls: 'bg-moss/30' },
    { move: wrongMove, cls: 'bg-clay/30' },
  ]

  /** grid column and row of a square as drawn, for slides and arrows */
  const cell = (sq: string) => {
    const i = squares.indexOf(sq as Square)
    return { c: i % 8, r: Math.floor(i / 8) }
  }

  const slideStyle = (square: Square) => {
    const from = slides?.map.get(square)
    if (!from) return {}
    const a = cell(from)
    const b = cell(square)
    return slides!.run
      ? { transform: 'none', transition: `transform ${SLIDE_MS}ms cubic-bezier(.2,.7,.3,1) ${SLIDE_DELAY_MS}ms` }
      : { transform: `translate(${(a.c - b.c) * 100}%, ${(a.r - b.r) * 100}%)`, transition: 'none' }
  }

  const drawn: Shape[] = [
    ...(hintArrow ? [{ from: hintArrow.from, to: hintArrow.to, color: 'green' as const }] : []),
    ...shapes,
    ...(drawing ? [drawing] : []),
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
              onPointerCancel={() => {
                setDrag(null)
                setDrawing(null)
              }}
              onContextMenu={(e) => e.preventDefault()}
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
                            } transition-opacity duration-500 ${t.faded ? 'opacity-0' : ''}`}
                            data-tint={t.faded ? 'faded' : 'on'}
                          />
                        ),
                    )}
                    {checkSquare === square && (
                      <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(142,59,46,0.45),transparent_72%)]" />
                    )}
                    {isSelected && <span className="pointer-events-none absolute inset-0 bg-forest/26" />}
                    {markSquare === square && (
                      <span
                        data-mark=""
                        className="pointer-events-none absolute inset-0 bg-white/25 shadow-[inset_0_0_0_3px_rgba(255,255,255,0.9),inset_0_0_0_6px_var(--color-forest)] motion-safe:animate-pulse"
                      />
                    )}

                    {piece && !(drag?.active && drag.from === square) && (
                      <img
                        key={shaking?.square === square ? `shake-${shaking.tick}` : `${piece.color}${piece.type}`}
                        src={pieceSrc(piece)}
                        alt=""
                        draggable={false}
                        style={{ WebkitTouchCallout: 'none', ...slideStyle(square) }}
                        className={`pointer-events-none absolute inset-0 size-full object-contain p-[3%] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] ${
                          shaking?.square === square ? 'animate-shake' : ''
                        } ${slides?.map.has(square) ? 'z-10' : ''}`}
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

              {drawn.length > 0 && (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 8 8"
                  className="pointer-events-none absolute inset-0 z-20 size-full"
                >
                  <defs>
                    {(Object.keys(SHAPE_FILL) as ShapeColor[]).map((c) => (
                      <marker
                        key={c}
                        id={`arrowhead-${c}`}
                        orient="auto"
                        markerWidth="4"
                        markerHeight="4"
                        refX="2.05"
                        refY="2"
                      >
                        <path d="M0,0 V4 L3,2 Z" fill={SHAPE_FILL[c]} />
                      </marker>
                    ))}
                  </defs>
                  {drawn.map((sh, i) => {
                    const a = cell(sh.from)
                    const b = cell(sh.to)
                    const ax = a.c + 0.5
                    const ay = a.r + 0.5
                    const bx = b.c + 0.5
                    const by = b.r + 0.5
                    if (sh.from === sh.to) {
                      return (
                        <circle
                          key={i}
                          cx={ax}
                          cy={ay}
                          r={0.45}
                          fill="none"
                          stroke={SHAPE_FILL[sh.color]}
                          strokeWidth={0.07}
                          opacity={0.8}
                        />
                      )
                    }
                    // stop short so the head lands inside the target square
                    const len = Math.hypot(bx - ax, by - ay)
                    const k = (len - 0.35) / len
                    return (
                      <line
                        key={i}
                        x1={ax}
                        y1={ay}
                        x2={ax + (bx - ax) * k}
                        y2={ay + (by - ay) * k}
                        stroke={SHAPE_FILL[sh.color]}
                        strokeWidth={0.16}
                        strokeLinecap="round"
                        markerEnd={`url(#arrowhead-${sh.color})`}
                        opacity={0.8}
                      />
                    )
                  })}
                </svg>
              )}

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
