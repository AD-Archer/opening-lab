// The drill. Two modes over the same line-walking engine:
//
//   guided — the app plays the opponent's moves, you answer at your plies
//   blitz  — same, but every answer is on a clock
//
// A "line" is root -> leaf through the opening trie. Walking one line answers
// every card on it, which is how openings are actually remembered: as a
// sequence, not as isolated positions.
//
// Pacing: the drill should feel like a person replying, not like a page
// loading. Every wait below is a base number (normal speed) that gets
// multiplied by the user's speed choice; nothing waits without a reason.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Chess, type Square } from 'chess.js'
import { Check, Settings2 } from 'lucide-react'
import { useApp } from '../App'
import { OPENINGS, cardsForOpening, getOpening, getTree } from '../lib/store'
import { newCard, review as applyReview, gradeAnswer } from '../lib/srs'
import { cardKey, normalizeSan, sanMatches, type OpeningTree } from '../lib/tree'
import type { CardState, Grade, Opening } from '../lib/types'
import { Board, type RecentMove } from '../components/Board'
import { GradeButton, Progress, Spinner } from '../components/ui'
import { MoveTheory, PrincipleChip } from '../components/Theory'
import type { Clue } from '../lib/hints'
import { curatedClue } from '../data/clues'
import { LINE_NAMES } from '../data/lineNames'
import { getMoveTheory, getPrinciple } from '../data/theory'

type Mode = 'guided' | 'blitz'
type Phase =
  | 'setup'
  | 'question'
  | 'retry'
  | 'feedback'
  | 'opponent'
  /** a line just finished — an acknowledgement and a hand-off, never a modal */
  | 'lineDone'
  | 'done'
  | 'empty'
type Speed = 'snappy' | 'normal' | 'study'
/**
 * The session-level waits the app owns, so reduced-motion can treat them one
 * by one. Only the opponent's reply lives here.
 *
 * The confirmation beat after a correct move is a separate, opt-out timer (see
 * CONTINUE_MS). There is deliberately no 'hint' or 'wrong' wait: a hint is
 * reading material and a miss lands in 'retry' with the board live, so both
 * stay until the user acts.
 */
type Wait = 'opponent'

interface DrillPly {
  /** position before the move */
  fen: string
  /** the move this line expects */
  san: string
  /** every book move at this position (branches make more than one) */
  book: string[]
  userMove: boolean
}

interface Line {
  sig: string
  openingId: string
  plies: DrillPly[]
}

interface Pending {
  card: CardState
  ms: number
  grade: Grade
  /** stamped per answer so a position can never be graded twice */
  id: number
}

interface Feedback {
  ok: boolean
  timedOut: boolean
  /** the move was revealed on request — study, not a miss */
  hinted: boolean
  played: string | null
  expected: string
  grade: Grade
  interval: number
  /** wrong first, correct on the retry — celebrate the recovery, keep the lapse */
  recovered: boolean
  /** how many wrong attempts at this position (1 on the first miss) */
  misses: number
  /** answered right after asking for the piece or the arrow */
  assisted: boolean
}

/**
 * The boundary between two practice lines.
 *
 * The drill used to run straight past the end of a line into the next one, so
 * finishing a rep and starting another were the same invisible instant. This is
 * everything the hand-off needs to say: what you just finished, how it went, and
 * what is next — including the next line's first moves, because a line number
 * on its own tells you nothing.
 */
interface Boundary {
  /** where the finished line sat in the session */
  lineIndex: number
  lineNo: number
  lineCount: number
  openingName: string
  /** the variation that just finished, e.g. "Evans Gambit" */
  lineName: string | null
  /** the completed line, in SAN, for the notation strip */
  sans: string[]
  /** how many of those plies were the user's */
  userPlies: number
  /** nothing follows this line */
  last: boolean
  /** index of the next line, or null when `last` */
  nextIndex: number | null
  nextOpening: string | null
  nextLineName: string | null
  /** the next line's first plies, so the hand-off names a move and not a number */
  nextSans: string[] | null
  correct: number
  scored: number
}

interface Session {
  phase: Phase
  mode: Mode
  openingId: string | null
  lines: Line[]
  index: number
  ply: number
  qStart: number
  budget: number
  /** what we're waiting for, if anything — the ms come from the speed setting */
  wait: Wait | null
  /** the position actually drawn; advances with the user's move, not after it */
  boardFen: string
  pending: Pending | null
  feedback: Feedback | null
  lastMove: { from: string; to: string } | null
  wrongMove: { from: string; to: string } | null
  hintMove: { from: string; to: string } | null
  /**
   * The opponent's book reply to a move just answered, waiting to be played.
   * Your move lands alone first; the reply follows after the opponent's beat,
   * so a capture and its recapture read as two moves, not one jump.
   */
  queuedReply: { fen: string; lastMove: { from: string; to: string } | null } | null
  /**
   * How far up the hint ladder this position is: 0 none, 1 the piece that
   * moves is ringed, 2 an arrow shows where it goes. The user still plays it.
   */
  hintLevel: 0 | 1 | 2
  hinted: boolean
  answers: number
  /** lines finished — drives the line boundary beat */
  linesDone: number
  /** set only while phase is 'lineDone' */
  boundary: Boundary | null
  /** answers that were hints — counted as moves, kept out of accuracy */
  hintsUsed: number
  correct: number
  streak: number
  best: number
  startedAt: number
}

const START_FEN = new Chess().fen()

const EMPTY: Session = {
  phase: 'setup',
  mode: 'guided',
  openingId: null,
  lines: [],
  index: 0,
  ply: 0,
  qStart: 0,
  budget: 0,
  wait: null,
  boardFen: START_FEN,
  pending: null,
  feedback: null,
  lastMove: null,
  wrongMove: null,
  hintMove: null,
  queuedReply: null,
  hintLevel: 0,
  hinted: false,
  answers: 0,
  linesDone: 0,
  boundary: null,
  hintsUsed: 0,
  correct: 0,
  streak: 0,
  best: 0,
  startedAt: 0,
}

/** from/to of a SAN move in a position, or null when it isn't legal. */
const moveSquares = (fen: string, san: string): { from: string; to: string } | null => {
  try {
    const m = new Chess(fen).move(san)
    return m ? { from: m.from, to: m.to } : null
  } catch {
    return null
  }
}

/** the position after a legal SAN move, or the one we were given */
const fenAfter = (fen: string, san: string): string => {
  try {
    const chess = new Chess(fen)
    chess.move(san)
    return chess.fen()
  } catch {
    return fen
  }
}

const samePosition = (a: string, b: string): boolean =>
  a.split(' ').slice(0, 4).join(' ') === b.split(' ').slice(0, 4).join(' ')

/**
 * What the board does once a move is answered: the move just played lands now,
 * and when the line's next ply is the opponent's reply to exactly that move,
 * the reply is queued to follow after the opponent's beat. Once it lands it is
 * the user's turn again while the confirmation is still on screen (AGENTS.md):
 * the next move both dismisses the panel and answers the next question.
 *
 * If the user played a different book move than the line follows, the reply
 * may not fit the position, so nothing is queued.
 */
const stageAnswer = (
  line: Line,
  ply: number,
  played: string,
): Pick<Session, 'boardFen' | 'lastMove' | 'queuedReply'> => {
  const p = line.plies[ply]
  const afterPlayed = fenAfter(p.fen, played)
  const next = line.plies[ply + 1]
  const lastMove = moveSquares(p.fen, played)
  if (!next || next.userMove || !samePosition(afterPlayed, next.fen)) {
    return { boardFen: afterPlayed, lastMove, queuedReply: null }
  }
  return {
    boardFen: afterPlayed,
    lastMove,
    queuedReply: { fen: fenAfter(next.fen, next.san), lastMove: moveSquares(next.fen, next.san) },
  }
}

/**
 * The latest move by each side that led to `fen`, colored by who played it, so
 * both halves of the exchange stay marked when the reply lands at once.
 *
 * Read off the line: the position is found among the line's plies and the two
 * plies before it are the moves. When the user played a book move the line
 * does not follow, the position is not in the line, so it falls back to the
 * single move the session knows about.
 */
const recentMovesFor = (
  line: Line | undefined,
  fen: string,
  fallback: { from: string; to: string } | null,
): RecentMove[] => {
  const plies = line?.plies ?? []
  const k = plies.findIndex((p) => samePosition(fenAfter(p.fen, p.san), fen))
  if (k < 0) {
    if (!fallback) return []
    const piece = new Chess(fen).get(fallback.to as Square)
    return piece ? [{ ...fallback, side: piece.color }] : []
  }
  return plies
    .slice(Math.max(0, k - 1), k + 1)
    .flatMap((p) => {
      const m = moveSquares(p.fen, p.san)
      return m ? [{ ...m, side: new Chess(p.fen).turn() }] : []
    })
}

/**
 * The name of the variation a drill line follows. A drill line is always one
 * of the opening's authored lines (the card's path, then the first branch at
 * every node, which is the earliest authored line through it), so this is an
 * exact match on the moves; the longest shared prefix covers anything else.
 */
const lineNameFor = (line: Line | undefined): string | null => {
  if (!line) return null
  const opening = getOpening(line.openingId)
  const names = LINE_NAMES[line.openingId]
  if (!opening || !names) return null
  const sans = line.plies.map((p) => p.san)
  let best = -1
  let bestLen = 0
  opening.lines.forEach((text, i) => {
    const authored = text.trim().split(/\s+/)
    let n = 0
    while (n < sans.length && n < authored.length && sanMatches(sans[n], authored[n])) n++
    if (n > bestLen) {
      best = i
      bestLen = n
    }
  })
  return best >= 0 ? (names[best] ?? null) : null
}

/* ----------------------------------------------------------------- pacing */

// Base waits in ms at normal speed before the opponent replies. Long enough to
// see your own move land and then watch theirs: at 140ms a recapture arrived in
// the same instant as the capture and read as one jump.
//
// Nothing here covers a hint or a miss. A hint stays on screen until the user
// moves on: a hint that dissolved after 1.4s was the bug, because you cannot
// read a move and its reason in 1.4s. A miss lands in 'retry', where the board
// is live and the only way forward is a move or an explicit skip.
const BASE_WAIT: Record<Wait, Record<Mode, number>> = {
  // the opponent is thinking for a beat — long enough to read as a reply
  opponent: { guided: 450, blitz: 280 },
}

/** 0.5× / 1× / 2× of the base beats */
const SPEED_SCALE: Record<Speed, number> = { snappy: 0.5, normal: 1, study: 2 }

// Reduced motion drops the slide, not the pause: the pause is there so the two
// moves can be told apart, which matters just as much without animation. Hints
// and misses have no wait to shorten: they wait for a person.
const REDUCED_WAIT: Record<Wait, number> = {
  opponent: 350,
}

const waitMs = (wait: Wait, mode: Mode, speed: Speed, reduced: boolean) =>
  reduced ? REDUCED_WAIT[wait] : Math.round(BASE_WAIT[wait][mode] * SPEED_SCALE[speed])

// the chosen pace survives a reload
const SPEED_KEY = 'opening-lab:drillspeed:v1'
const SPEEDS: Speed[] = ['snappy', 'normal', 'study']
const isSpeed = (v: string | null): v is Speed => !!v && (SPEEDS as string[]).includes(v)

const loadSpeed = (): Speed => {
  try {
    const v = localStorage.getItem(SPEED_KEY)
    return isSpeed(v) ? v : 'normal'
  } catch {
    return 'normal'
  }
}

const saveSpeed = (speed: Speed) => {
  try {
    localStorage.setItem(SPEED_KEY, speed)
  } catch {
    // private mode / storage full: the pace just doesn't persist
  }
}

// The optional confirmation beat after a correct move (Auto-next, off by
// default). Only ever skippable, never the sole way on: see AGENTS.md pacing.
const CONTINUE_MS: Record<Speed, number> = { snappy: 250, normal: 900, study: 1800 }
const continueMs = (speed: Speed) => CONTINUE_MS[speed]

/*
 * History review.
 *
 * Stepping back through the moves already played is a read-only mode: it does
 * not grade, does not advance, and the beat and blitz clock are disarmed while it
 * is open (the drill is in 'question' or 'retry' when history can be entered, and
 * the blitz effect is gated on a `history` that is null). Bigger than the other
 * beats because it is reading a position, not acknowledgement.
 */
interface HistoryView {
  /** how many plies into the line the board is showing (0 = the start) */
  at: number
}

// Keys that must not be swallowed by the beat: Escape exits, Tab moves focus,
// modifiers are not gestures, and 1-4 grade the card instead of skipping.
const BEAT_SKIP_EXEMPT = new Set([
  'Tab',
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'Escape',
  '1',
  '2',
  '3',
  '4',
])

const AUTO_KEY = 'opening-lab:autoContinue:v1'

/*
 * Auto-advance is OFF by default, and that is the fix for "it moves on far too
 * fast".
 *
 * Three rounds of tuning the beat length did not help, because the problem was
 * never the number: the confirmation carries a 40-word reason, which is ~2.5s of
 * reading, and any timer short enough to feel like flow is too short to read it.
 * A timer and a readable explanation are in direct conflict, so the timer loses.
 *
 * Now: you play, the reason sits there, and you continue when you have read it.
 * Anyone who wants the old flow can turn Auto-next on, where a tap still skips
 * the beat immediately.
 */
const loadAutoContinue = (): boolean => {
  try {
    return localStorage.getItem(AUTO_KEY) === '1'
  } catch {
    return false
  }
}

const saveAutoContinue = (on: boolean) => {
  try {
    localStorage.setItem(AUTO_KEY, on ? '1' : '0')
  } catch {
    /* private mode — this session still honors the choice */
  }
}

/** dev-only timeline of answers and grades, same spirit as __drillTrace */
const devLog = (entry: Record<string, unknown>) => {
  const log = ((window as unknown as { __drillLog?: unknown[] }).__drillLog ??= [])
  log.push({ t: Math.round(performance.now() * 100) / 100, ...entry })
}

// Speed scales the opponent's reply and the confirmation beat after a correct
// move. It never shortens a correction: a miss waits in 'retry' at any pace.
const SPEED_META: Record<Speed, { label: string; hint: string }> = {
  snappy: { label: 'Snappy', hint: 'Half the wait — for lines you already know' },
  normal: { label: 'Normal', hint: 'The default pace' },
  study: { label: 'Study', hint: 'Double the wait — first time through a line' },
}

/** true when the OS asks us not to animate */
const useReducedMotion = () => {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return reduced
}

const budgetFor = (card: CardState) =>
  card.reps === 0 ? 5000 : card.intervalDays >= 7 ? 2000 : 3000

const pct = (n: number, d: number) => (d <= 0 ? 0 : Math.round((n / d) * 100))

const GRADE_LABEL: Record<Grade, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' }

const shortInterval = (days: number) => (days < 1 ? '<1d' : `${Math.round(days)}d`)

/** Walk the trie from the root, materialising every ply of one line. */
const buildLine = (tree: OpeningTree, sans: string[]): Line | null => {
  const chess = new Chess()
  const plies: DrillPly[] = []
  let node = tree.root

  for (const san of sans) {
    const child = [...node.children.values()].find((c) => sanMatches(c.san, san))
    if (!child) return null
    plies.push({
      fen: chess.fen(),
      san: child.san,
      book: [...node.children.keys()],
      userMove: tree.userIsWhite ? node.depth % 2 === 0 : node.depth % 2 === 1,
    })
    try {
      chess.move(child.san)
    } catch {
      return null
    }
    node = child
  }

  if (!plies.length) return null
  return { sig: `${tree.opening.id}|${plies.map((p) => p.san).join(' ')}`, openingId: tree.opening.id, plies }
}

/**
 * Turn a pool of cards into a queue of lines. Each card contributes the full
 * line it sits on (card prefix + the expected move + first-child continuation
 * to the leaf), deduplicated — one line grades every card along it.
 */
const linesFor = (pool: CardState[], max: number): Line[] => {
  const out: Line[] = []
  const seen = new Set<string>()

  for (const card of pool) {
    if (out.length >= max) break
    const opening = getOpening(card.openingId)
    if (!opening) continue
    const tree = getTree(opening)
    const entry = tree.cards.find((c) => cardKey(opening.id, c.fen, c.san) === card.key)
    if (!entry) continue

    const sans = [...entry.path, entry.san]
    // Follow the main line out to the leaf so the rep reads like a game.
    let node = tree.root
    for (const san of sans) {
      const next = [...node.children.values()].find((c) => sanMatches(c.san, san))
      if (!next) break
      node = next
    }
    for (;;) {
      if (node.children.size === 0) break
      const first = node.children.values().next().value
      if (!first) break
      sans.push(first.san)
      node = first
    }

    const line = buildLine(tree, sans)
    if (!line || seen.has(line.sig)) continue
    seen.add(line.sig)
    out.push(line)
  }

  return out
}

/* ------------------------------------------------------------------ audio */

const useBlip = (enabled: boolean) => {
  const ref = useRef<AudioContext | null>(null)

  const ensure = () => {
    if (ref.current) return ref.current
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    try {
      ref.current = new Ctor()
    } catch {
      ref.current = null
    }
    return ref.current
  }

  return useCallback(
    (tone: 'good' | 'bad' | 'soft') => {
      if (!enabled) return
      const ctx = ensure()
      if (!ctx) return
      try {
        if (ctx.state === 'suspended') void ctx.resume()
        const t = ctx.currentTime
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        if (tone === 'soft') {
          // a hint: quiet little lift, nothing that reads as an error
          osc.type = 'sine'
          osc.frequency.setValueAtTime(520, t)
          osc.frequency.exponentialRampToValueAtTime(660, t + 0.08)
          gain.gain.setValueAtTime(0.0001, t)
          gain.gain.exponentialRampToValueAtTime(0.05, t + 0.015)
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
          osc.connect(gain).connect(ctx.destination)
          osc.start(t)
          osc.stop(t + 0.1)
          return
        }
        const ok = tone === 'good'
        osc.type = ok ? 'sine' : 'triangle'
        osc.frequency.setValueAtTime(ok ? 660 : 220, t)
        if (ok) osc.frequency.exponentialRampToValueAtTime(990, t + 0.08)
        else osc.frequency.exponentialRampToValueAtTime(140, t + 0.16)
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.exponentialRampToValueAtTime(0.09, t + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + (ok ? 0.13 : 0.22))
        osc.connect(gain).connect(ctx.destination)
        osc.start(t)
        osc.stop(t + (ok ? 0.15 : 0.24))
      } catch {
        /* audio is a nicety — never let it break a rep */
      }
    },
    [enabled],
  )
}

/* ------------------------------------------------------------------- page */

export default function Drill() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const store = useApp()
  const { cards, settings, byKey, recordGrade, flush } = store

  const blip = useBlip(settings.soundOn)

  const routeOpening = id ? getOpening(id) : undefined
  const routeError = !!id && !routeOpening

  const [s, setS] = useState<Session>(EMPTY)
  const sRef = useRef<Session>(EMPTY)

  // 0.5× / 1× / 2× the base beats, remembered between sessions
  const [speed, setSpeedState] = useState<Speed>(loadSpeed)
  const setSpeed = useCallback((next: Speed) => {
    setSpeedState(next)
    saveSpeed(next)
  }, [])

  // carry on by itself after a correct move — OFF by default; see loadAutoContinue
  const [autoContinue, setAutoContinueState] = useState<boolean>(loadAutoContinue)
  const setAutoContinue = useCallback((on: boolean) => {
    setAutoContinueState(on)
    saveAutoContinue(on)
  }, [])
  // answer() reads it at call time; a ref keeps answer() (and the blitz clock
  // effect that depends on it) from re-subscribing when the toggle flips
  const autoRef = useRef(autoContinue)
  autoRef.current = autoContinue

  const reduced = useReducedMotion()

  // Scroll state to hold steady across a phase change (see the layout effect under
  // "timer-driven phases"). A phase change can replace the value but never shortens
  // the window, so a fast question -> feedback -> beat sequence cannot leave a
  // half-applied pin behind.
  const scrollPin = useRef<{ y: number; until: number } | null>(null)

  /**
   * Every phase flip goes through here, so the drill can be measured without
   * guessing: window.__drillTrace is a timeline of what the app did, when.
   * Cheap (one array push), dev-friendly, and used by the timing harness.
   */
  const commit = useCallback((next: Session) => {
    const prev = sRef.current
    sRef.current = next
    if (prev.phase !== next.phase) {
      const now = performance.now()
      const until = now + 450
      const live = scrollPin.current && now <= scrollPin.current.until ? scrollPin.current : null
      // Keep the y of a pin that is still live: the page may already have drifted a
      // few px toward the browser's adjustment, and that drift is what we undo.
      scrollPin.current = { y: live ? live.y : window.scrollY, until: Math.max(live?.until ?? 0, until) }
    }
    // the board alone changing (a queued reply landing) is a step worth timing too
    if (
      prev.phase !== next.phase ||
      prev.ply !== next.ply ||
      prev.index !== next.index ||
      prev.boardFen !== next.boardFen
    ) {
      const trace = ((window as unknown as { __drillTrace?: unknown[] }).__drillTrace ??= [])
      trace.push({
        t: Math.round(performance.now() * 100) / 100,
        phase: next.phase,
        ply: next.ply,
        index: next.index,
        wait: next.wait,
        boardFen: next.boardFen,
      })
    }
    setS(next)
  }, [])

  // keep a live reference to flush() without re-registering the unmount effect
  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => () => void flushRef.current(), [])

  /* ------------------------------------------------------- card lookup */

  const cardFor = useCallback(
    (openingId: string, p: DrillPly, san = p.san): CardState => {
      const key = cardKey(openingId, p.fen, san)
      return (
        byKey.get(key) ?? newCard({ key, openingId, fen: p.fen, expectedSan: normalizeSan(san) })
      )
    },
    [byKey],
  )

  /* ------------------------------------------------- session transitions */

  /**
   * The hand-off between lines: nothing here advances the board, it only says
   * what just ended and what is next.
   */
  const boundaryFor = useCallback((cur: Session, index: number): Session => {
    const line = cur.lines[index]
    if (!line) return { ...cur, phase: 'done', wait: null, pending: null, feedback: null }
    const last = line.plies[line.plies.length - 1]
    const nextIndex = index + 1 < cur.lines.length ? index + 1 : null
    const next = nextIndex === null ? null : cur.lines[nextIndex]
    const scored = Math.max(0, cur.answers - cur.hintsUsed)
    return {
      ...cur,
      phase: 'lineDone',
      wait: null,
      pending: null,
      feedback: null,
      hintMove: null,
      wrongMove: null,
      lastMove: null,
      queuedReply: null,
      // stay on the position the line finished in: the board must not move
      boardFen: last ? fenAfter(last.fen, last.san) : cur.boardFen,
      linesDone: cur.linesDone + 1,
      boundary: {
        lineIndex: index,
        lineNo: index + 1,
        lineCount: cur.lines.length,
        openingName: getOpening(line.openingId)?.name ?? '',
        lineName: lineNameFor(line),
        sans: line.plies.map((p) => p.san),
        userPlies: line.plies.filter((p) => p.userMove).length,
        last: nextIndex === null,
        nextIndex,
        nextOpening: next ? (getOpening(next.openingId)?.name ?? '') : null,
        nextLineName: next ? lineNameFor(next) : null,
        // the first moves of the next line, so the hand-off names a move
        nextSans: next ? next.plies.slice(0, 3).map((p) => p.san) : null,
        correct: cur.correct,
        scored,
      },
    }
  }, [])

  /**
   * Land on a ply. Board, prompt and phase all come from one state update, so
   * the piece and its last-move highlight are never out of sync.
   *
   * Running past the end of a line stops at the boundary (see boundaryFor)
   * instead of silently starting the next line. The loop that used to swallow
   * the boundary is gone: a line is over one ply at a time and the user is told.
   */
  const enterPly = useCallback(
    (
      base: Session,
      ply: number,
      lastMove: { from: string; to: string } | null = null,
      playedFen?: string,
    ): Session => {
      const line = base.lines[base.index]
      if (!line) return { ...base, phase: 'done', wait: null, pending: null, feedback: null }
      if (ply >= line.plies.length) return boundaryFor(base, base.index)

      const p = line.plies[ply]
      const card = cardFor(line.openingId, p)
      const common: Session = {
        ...base,
        ply,
        boundary: null,
        pending: null,
        feedback: null,
        lastMove,
        // the drawn position is always the pre-move fen of the ply we're on,
        // except while a just-played user move is being shown (playedFen)
        boardFen: playedFen ?? p.fen,
        wrongMove: null,
        hintMove: null,
        queuedReply: null,
        hintLevel: 0,
        hinted: false,
      }
      if (p.userMove) {
        return {
          ...common,
          phase: 'question',
          wait: null,
          qStart: Date.now(),
          budget: base.mode === 'blitz' ? budgetFor(card) : 0,
        }
      }
      return { ...common, phase: 'opponent', wait: 'opponent', budget: 0 }
    },
    [boundaryFor, cardFor],
  )

  const startSession = useCallback(
    (openingId: string | null, mode: Mode) => {
      const now = Date.now()
      const pool = openingId ? cards.filter((c) => c.openingId === openingId) : cards
      let chosen = pool.filter((c) => c.dueAt <= now)
      if (!chosen.length) chosen = pool.filter((c) => c.reps === 0)
      if (!chosen.length) chosen = pool
      const sorted = [...chosen].sort((a, b) => a.dueAt - b.dueAt)
      const lines = linesFor(sorted, mode === 'blitz' ? 8 : 14)

      if (!lines.length) {
        commit({ ...EMPTY, mode, openingId, phase: 'empty' })
        return
      }
      const base: Session = {
        ...EMPTY,
        mode,
        openingId,
        lines,
        index: 0,
        ply: 0,
        startedAt: now,
        phase: 'opponent',
      }
      commit(enterPly(base, 0))
    },
    [cards, commit, enterPly],
  )

  const startFromSetup = useCallback(
    (openingId: string | null, mode: Mode) => {
      startSession(openingId, mode)
    },
    [startSession],
  )

  /* ---------------------------------------------------------- answering */

  /*
   * THE INTERACTION CONTRACT. One rule underneath all of it: only a committed
   * move is an answer. Selecting a piece, showing dots, cancelling a drag or
   * tapping an empty square never grades and never moves the session on.
   *
   * question phase
   *   · tap/drag onto a legal  → COMMITS the answer and grades it once.
   *     destination
   *   · right                  → 'feedback' (ok). The move is already on the
   *                              board. With auto-continue on (the default) the
   *                              confirmation beat (CONTINUE_MS) draws a thin rule
   *                              that fills for the beat, then the line carries on
   *                              by itself. Any key or tap skips the rest of it.
   *   · wrong                  → 'retry' (any real move). The
   *                              board stays on the pre-move position, the book
   *                              move is shown in green, and the board is LIVE:
   *                              play again from here.
   *   · out of time (blitz)    → 'feedback' (wrong) on the pre-move position. A
   *                              move there is a retry; Next / Space / Enter
   *                              skips.
   *
   * retry phase (a miss is on screen, the board is live)
   *   · the position already took its lapse: ONE pending grade (Again) was
   *     created on the first miss and every retry reuses it, so retrying can
   *     never stack lapses or grade the position twice.
   *   · right on the retry     → 'feedback' (ok, recovered). Same pending, same
   *                              id; the confirmation beat carries it on.
   *   · wrong again            → stays in 'retry', misses + 1, same pending.
   *   · Show me (H)            → 'feedback' (hinted), same pending.
   *   · Skip ahead (Space)     → records the lapse and moves on.
   *   · the blitz clock never runs here.
   *
   * feedback phase — the panel stays until a piece moves or Next is pressed:
   *   · a hint (from 'question' or from 'retry')
   *   · a blitz timeout
   *   · a correct or recovered answer
   *   After a correct answer or a hint the board already shows the opponent's
   *   reply once its beat has passed (stageAnswer), so it is the user's turn. Moving a piece
   *   records the grade, leaves the panel, and answers the next question with
   *   that same move. Next, Space/Enter or a grade (1-4) also leave.
   *
   *   A correct answer with auto-continue on is the one timed state: a thin rule
   *   fills for the beat (CONTINUE_MS, 900ms at normal), so the transition can be
   *   seen rather than suffered. It is instantly skippable — Space/Enter/N, any
   *   other key, or any tap that is not a control — and recordOnce makes that
   *   race harmless. Nothing is ever required to escape, and nothing pressed
   *   during the beat is swallowed.
   *
   * opponent phase
   *   · moves are disabled while the other side replies, but nothing is greyed
   *     out or covered: the position is not draggable for ~140ms.
   */

  const finish = useCallback(() => {
    commit({ ...sRef.current, phase: 'done', wait: null })
    void flushRef.current()
  }, [commit])

  /**
   * The state that follows the feedback you're looking at. Pure with respect to
   * grading — callers decide what gets recorded.
   *
   * After a right answer the confirmation beat IS the opponent's beat: we don't
   * sit for 260ms and then sit again for 140ms while a spinner claims the
   * opponent is "replying". The reply lands when the beat ends, so the next
   * question is one short wait away instead of two.
   */
  const depart = useCallback(
    (cur: Session): Session => {
      const line = cur.lines[cur.index]
      const p = line?.plies[cur.ply]
      const next = enterPly(cur, cur.ply + 1, p ? moveSquares(p.fen, p.san) : null)
      // The opponent's reply is folded into the same beat as the confirmation,
      // but never across a line boundary: a hand-off stays a hand-off.
      if (next.phase === 'opponent') {
        const op = next.lines[next.index]?.plies[next.ply]
        const shownReply = !!op && samePosition(cur.boardFen, fenAfter(op.fen, op.san))
        if (op && (shownReply || cur.feedback?.ok || cur.feedback?.recovered)) {
          return enterPly(next, next.ply + 1, moveSquares(op.fen, op.san))
        }
      }
      return next
    },
    [enterPly],
  )

  /**
   * One grade per answered position.
   *
   * Every answer and every hint stamps its pending grade with a fresh id. The
   * first path to record it marks the id spent; any other path (a second Next, a
   * grade key pressed in the same frame, a stray event that slipped through)
   * finds it spent and does nothing. That is the double-grading guard, and it
   * does not depend on React having re-rendered yet.
   */
  const gradedIds = useRef(new Set<number>())
  const answerSeq = useRef(0)
  const recordOnce = useCallback(
    (pending: Pending, grade: Grade = pending.grade) => {
      if (gradedIds.current.has(pending.id)) return
      gradedIds.current.add(pending.id)
      devLog({ event: 'grade', key: pending.card.key, grade })
      recordGrade(pending.card, grade, pending.ms)
    },
    [recordGrade],
  )

  /**
   * The hand-off lands. Dropping the boundary means the next line opens on its
   * own first move, with the usual opponent beat.
   */
  const advanceLine = useCallback(() => {
    const cur = sRef.current
    if (cur.phase !== 'lineDone' || !cur.boundary) return
    if (cur.boundary.last || cur.boundary.nextIndex === null) {
      commit({ ...cur, phase: 'done', wait: null, boundary: null })
      void flushRef.current()
      return
    }
    const next: Session = {
      ...cur,
      index: cur.boundary.nextIndex,
      ply: 0,
      boundary: null,
      phase: 'opponent',
    }
    commit(enterPly(next, 0))
  }, [commit, enterPly])

  /**
   * Leave 'feedback', 'retry' or the line boundary — the single departure.
   *
   * The Next / Skip ahead button, Space/Enter, the confirmation beat after a
   * correct move, and the boundary beat all land here. A board tap does not. The
   * pending grade goes through recordOnce, so two of those racing each other
   * grade once.
   */
  const advance = useCallback(() => {
    const cur = sRef.current
    if (cur.phase === 'lineDone') {
      advanceLine()
      return
    }
    if (cur.phase !== 'feedback' && cur.phase !== 'retry') return
    if (cur.pending) recordOnce(cur.pending)
    commit(depart(cur))
  }, [advanceLine, commit, depart, recordOnce])

  /* ---------------------------------------------------------- history */

  /*
   * Reviewing moves already played, read-only.
   *
   * Entering is only possible while the drill is waiting for the user
   * ('question' or 'retry'), which is exactly when there is no beat running and
   * no opponent reply pending — so there is no timer to pause. The blitz clock
   * is gated on `history === null` and re-mounts with the same `qStart` on return,
   * so the remaining time is preserved rather than restarted.
   */
  const [history, setHistory] = useState<HistoryView | null>(null)
  // when the blitz clock was paused by entering history (0 = not paused)
  const pausedAt = useRef(0)

  /** Hand the paused time back to the question's clock, so nothing was lost. */
  const resumeClock = useCallback(() => {
    if (!pausedAt.current) return
    const delta = Date.now() - pausedAt.current
    pausedAt.current = 0
    const cur = sRef.current
    if (cur.phase !== 'question' || cur.mode !== 'blitz') return
    commit({ ...cur, qStart: cur.qStart + delta })
  }, [commit])

  const openHistory = useCallback((at?: number) => {
    const cur = sRef.current
    if (cur.phase !== 'question' && cur.phase !== 'retry') return
    const line = cur.lines[cur.index]
    if (!line) return
    // Only genuinely past positions. The position on the board is already the
    // one after the last ply played, so "reviewing" that ply would be a no-op
    // with a caption claiming otherwise.
    const last = cur.ply - 2
    if (last < 0) return
    const clamped = Math.max(0, Math.min(last, at ?? last))
    if (cur.mode === 'blitz' && cur.phase === 'question') pausedAt.current = Date.now()
    devLog({ event: 'history-open', at: clamped, of: last })
    setHistory({ at: clamped })
  }, [])

  const stepHistory = useCallback(
    (dir: -1 | 1) => {
      const h = history
      if (!h) return
      // the position on the board is the one after the last ply played, so the
      // last reviewable ply is ply - 2. One step past it is "back to now".
      const last = sRef.current.ply - 2
      const at = h.at + dir
      if (at > last) {
        devLog({ event: 'history-close', at: h.at })
        setHistory(null)
        resumeClock()
        return
      }
      setHistory({ at: Math.max(0, Math.min(last, at)) })
    },
    [history, resumeClock],
  )

  const closeHistory = useCallback(() => {
    if (!history) return
    devLog({ event: 'history-close', at: history.at })
    setHistory(null)
    resumeClock()
  }, [history, resumeClock])

  /** Explicit grade (grade buttons / 1-4 keys) — records, then moves on. */
  const commitGrade = useCallback(
    (grade: Grade) => {
      const cur = sRef.current
      if ((cur.phase !== 'feedback' && cur.phase !== 'retry') || !cur.pending) return
      recordOnce(cur.pending, grade)
      commit(depart(cur))
    },
    [commit, depart, recordOnce],
  )

  const answer = useCallback(
    (played: string | null) => {
      const cur = sRef.current
      if (cur.phase !== 'question') return
      const line = cur.lines[cur.index]
      const p = line?.plies[cur.ply]
      if (!line || !p) return

      const ms = Math.max(0, Date.now() - cur.qStart)
      const matched = played ? p.book.find((b) => sanMatches(b, played)) : undefined
      const correct = !!matched
      const card = cardFor(line.openingId, p, matched ?? p.san)
      const budget = cur.mode === 'blitz' ? budgetFor(card) : 0

      let grade: Grade =
        cur.mode === 'blitz'
          ? correct
            ? ms <= budget * 0.5
              ? 4
              : 3
            : 1
          : gradeAnswer(card, correct, ms, false)

      // Asking for the piece or the arrow is a hint: a right answer after it is
      // graded as guided, never as recalled. It is study, not failure, so it
      // neither breaks nor extends the streak, and stays out of accuracy.
      const assisted = correct && cur.hintLevel > 0
      const helped: Grade = cur.mode === 'blitz' ? 2 : 3
      if (assisted && grade > helped) grade = helped

      const interval = applyReview(card, grade).intervalDays
      const bookMove = moveSquares(p.fen, p.san)
      const playedMove = played ? moveSquares(p.fen, played) : null

      // blip and piece land in the same frame: one perceived event, no echo
      blip(correct ? 'good' : 'bad')
      devLog({ event: 'answer', ok: correct, retried: false })

      const counts = assisted
        ? { answers: cur.answers + 1, hintsUsed: cur.hintsUsed + 1, wait: null }
        : {
            answers: cur.answers + 1,
            correct: cur.correct + (correct ? 1 : 0),
            streak: correct ? cur.streak + 1 : 0,
            best: Math.max(cur.best, correct ? cur.streak + 1 : cur.streak),
            wait: null,
          }

      if (correct) {
        const staged = stageAnswer(line, cur.ply, played ?? p.san)
        // The move lands on the board in the same frame as the input, so the
        // piece never sits still waiting for the app to catch up. With
        // auto-continue on, the beat effect below carries it on.
        commit({
          ...cur,
          ...counts,
          phase: 'feedback',
          pending: { card, ms, grade, id: (answerSeq.current += 1) },
          feedback: {
            ok: true,
            timedOut: false,
            hinted: false,
            played,
            expected: p.san,
            grade,
            interval,
            recovered: false,
            misses: 0,
            assisted,
          },
          // Your move lands now; the opponent's reply follows after its beat.
          // See stageAnswer.
          ...staged,
          wrongMove: null,
          hintMove: null,
        })
        return
      }

      if (played !== null) {
        // A miss with the board left live. The pre-move position stays drawn,
        // with your move in red and the book's in green, so trying again is a
        // move away. This pending is the position's ONE grade: a lapse, created
        // here and reused untouched by every retry.
        const lapse: Grade = 1
        commit({
          ...cur,
          ...counts,
          phase: 'retry',
          pending: { card, ms, grade: lapse, id: (answerSeq.current += 1) },
          feedback: {
            ok: false,
            timedOut: false,
            hinted: false,
            played,
            expected: p.san,
            grade: lapse,
            interval: applyReview(card, lapse).intervalDays,
            recovered: false,
            misses: 1,
            assisted: false,
          },
          boardFen: p.fen,
          wrongMove: playedMove,
          // the book move stays hidden: the hint ladder is how to get it
          hintMove: null,
          lastMove: null,
        })
        return
      }

      // A blitz timeout: the correction panel waits for a move (handled as a
      // retry, see onBoardMove) or Next / Space / Enter. The red and green squares show what you
      // tried and what the book plays, on the pre-move position.
      commit({
        ...cur,
        ...counts,
        phase: 'feedback',
        pending: { card, ms, grade, id: (answerSeq.current += 1) },
        feedback: {
          ok: false,
          timedOut: played === null,
          hinted: false,
          played,
          expected: p.san,
          grade,
          interval,
          recovered: false,
          misses: 1,
          assisted: false,
        },
        boardFen: p.fen,
        wrongMove: playedMove,
        hintMove: bookMove,
        lastMove: null,
      })
    },
    [blip, cardFor, commit],
  )

  /**
   * Another try at a position you already missed ('retry' only).
   *
   * Nothing is graded here. The position took its lapse on the first miss and
   * that pending is carried along unchanged — same id, same Again — so neither
   * a recovery nor a run of further misses can grade it a second time. The
   * session counters are left alone for the same reason: the rep was counted
   * once, as a miss.
   */
  const retry = useCallback(
    (played: string) => {
      const cur = sRef.current
      if (cur.phase !== 'retry' || !cur.feedback) return
      const line = cur.lines[cur.index]
      const p = line?.plies[cur.ply]
      if (!line || !p) return

      const matched = p.book.find((b) => sanMatches(b, played))
      const playedMove = moveSquares(p.fen, played)
      blip(matched ? 'good' : 'bad')
      devLog({ event: 'answer', ok: !!matched, retried: true })

      if (matched) {
        const staged = stageAnswer(line, cur.ply, played)
        commit({
          ...cur,
          phase: 'feedback',
          feedback: { ...cur.feedback, ok: true, recovered: true, played },
          ...staged,
          wrongMove: null,
          hintMove: null,
          wait: null,
        })
        return
      }

      commit({
        ...cur,
        feedback: { ...cur.feedback, misses: cur.feedback.misses + 1, played },
        boardFen: p.fen,
        wrongMove: playedMove,
        hintMove: null,
        lastMove: null,
      })
    },
    [blip, commit],
  )

  /**
   * A move committed on the board — the only thing that can advance a rep.
   *
   * 'question': the answer.
   * 'retry': another try at the missed position.
   * 'feedback' / 'lineDone': this is the acknowledgement. The position was
   * already graded, so the move does NOT grade again — it simply leaves the
   * confirmation and carries on. That is what makes the rep feel fluid: a
   * correct answer never requires finding the Next button, because moving any
   * piece is itself a way of saying "read it, go on".
   *
   * Selecting a piece, or cancelling a drag, never reaches here at all — the
   * board only reports a move once a piece has actually landed on a legal
   * destination. That is why the confirmation can safely stay on screen until
   * a piece moves: nothing else can dismiss it.
   */
  const onBoardMove = useCallback(
    ({ san }: { san: string }) => {
      const cur = sRef.current
      if (cur.phase === 'question') return answer(san)
      if (cur.phase === 'retry') return retry(san)
      if (cur.phase === 'lineDone') return advance()
      if (cur.phase !== 'feedback') return
      // A timeout leaves the pre-move position up: a move there is another
      // try, exactly as after a miss.
      if (!cur.feedback?.ok && !cur.feedback?.recovered && !cur.feedback?.hinted) {
        if (!samePosition(cur.boardFen, cur.lines[cur.index]?.plies[cur.ply]?.fen ?? '')) return advance()
        if (cur.feedback) commit({ ...cur, phase: 'retry', feedback: { ...cur.feedback, timedOut: false } })
        return retry(san)
      }
      // Otherwise the move acknowledges the panel (recording its grade once),
      // and when it was played on the position the next question asks about,
      // it is that question's answer — so the piece stays where it landed.
      const from = cur.boardFen
      advance()
      const next = sRef.current
      if (next.phase === 'question' && samePosition(next.boardFen, from)) answer(san)
    },
    [answer, retry, advance, commit],
  )

  /**
   * The hint ladder: H, or the button, climbs one rung. First the piece that
   * moves is ringed, then an arrow shows where it goes. The user always plays
   * the move: a hint that played it for them was not a hint. Works on a fresh
   * question and after a miss, where the book move is not otherwise revealed.
   */
  const hintStep = useCallback(() => {
    const cur = sRef.current
    if (cur.phase !== 'question' && cur.phase !== 'retry') return
    if (cur.hintLevel >= 2) return
    blip('soft')
    devLog({ event: 'hint', level: cur.hintLevel + 1, ply: cur.ply })
    commit({ ...cur, hintLevel: (cur.hintLevel + 1) as 1 | 2 })
  }, [blip, commit])

  /**
   * Back to the first move of the line being drilled, at any point in it.
   * Like skipping, it is not an answer: an unanswered position is not graded,
   * and one that was answered keeps the grade it already has.
   */
  const restartLine = useCallback(() => {
    const cur = sRef.current
    if (cur.phase === 'setup' || cur.phase === 'done' || cur.phase === 'empty') return
    if ((cur.phase === 'retry' || cur.phase === 'feedback') && cur.pending) recordOnce(cur.pending)
    setHistory(null)
    devLog({ event: 'restart-line', index: cur.index })
    commit(
      enterPly(
        {
          ...cur,
          ply: 0,
          boundary: null,
          // a finished line that is played again is not finished twice
          linesDone: cur.phase === 'lineDone' ? Math.max(0, cur.linesDone - 1) : cur.linesDone,
        },
        0,
      ),
    )
  }, [commit, enterPly, recordOnce])

  const skipLine = useCallback(() => {
    const cur = sRef.current
    if (cur.phase === 'setup' || cur.phase === 'done' || cur.phase === 'empty') return
    // a boundary that is already showing is its own hand-off: stepping past it
    // is the same as letting the beat finish
    if (cur.phase === 'lineDone') {
      advanceLine()
      return
    }
    // Skipping a line is not answering it, so an unanswered position is not
    // graded. A position that WAS answered (a miss waiting in 'retry', or any
    // feedback) keeps its grade, so bailing out of a retry cannot erase a lapse.
    if ((cur.phase === 'retry' || cur.phase === 'feedback') && cur.pending) recordOnce(cur.pending)
    const nextIndex = cur.index + 1
    if (nextIndex >= cur.lines.length) {
      finish()
      return
    }
    commit(enterPly({ ...cur, index: nextIndex, ply: 0, linesDone: cur.linesDone + 1, boundary: null }, 0))
  }, [advanceLine, commit, enterPly, finish, recordOnce])

  /* ------------------------------------------------------ scroll anchor */

  // The prompt panel changes height between phases (a hint carries MoveTheory, the
  // question does not). On a short viewport that is enough for the browser to adjust
  // the scroll when the clicked button unmounts, which slides the board up under the
  // user's finger. The board's document position never changes, so pin the scroll
  // briefly after a phase change and let ordinary scrolling work everywhere else.
  useLayoutEffect(() => {
    const pin = scrollPin.current
    if (!pin) return
    if (performance.now() > pin.until) {
      scrollPin.current = null
      return
    }

    // The browser's "reveal the focused element" scroll is a separate task that lands
    // after the phase swap (measured ~97ms), so a one-shot correction here misses it.
    // Keep correcting until the deadline instead, and only bail out when the page has
    // moved somewhere the user clearly meant to be. This effect never disarms a live
    // pin: commit() only ever extends the deadline, and each frame re-reads it.
    let raf = 0
    const settle = () => {
      const cur = scrollPin.current
      if (!cur) return
      if (performance.now() > cur.until) {
        scrollPin.current = null
        return
      }
      if (Math.abs(window.scrollY - cur.y) > 40) {
        // A real scroll: let it win, and drop the pin so a later run cannot undo it.
        scrollPin.current = null
        return
      }
      if (window.scrollY !== cur.y || window.scrollX !== 0) window.scrollTo(0, cur.y)
      raf = requestAnimationFrame(settle)
    }
    settle()
    return () => cancelAnimationFrame(raf)
  }, [s.phase, s.ply, s.index])

  /* ------------------------------------------------- timer-driven phases */

  // The opponent replies. The move and its highlight land together in one
  // commit, so the board never shows "something is about to happen" first.
  // The only other timer is the confirmation beat after a correct move (see
  // below). A miss and a hint have no wait at all.
  useEffect(() => {
    if (s.phase !== 'opponent') return
    const t = window.setTimeout(
      () => {
        const cur = sRef.current
        if (cur.phase !== 'opponent') return
        const line = cur.lines[cur.index]
        const p = line?.plies[cur.ply]
        if (!p) return
        commit(enterPly(cur, cur.ply + 1, moveSquares(p.fen, p.san)))
      },
      waitMs('opponent', s.mode, speed, reduced),
    )
    return () => window.clearTimeout(t)
  }, [s.phase, s.ply, s.index, s.mode, speed, reduced, commit, enterPly])

  // The reply to a move just answered. Same beat as any opponent move, so a
  // capture and its recapture are two moves you can follow, not one jump. It
  // only moves the opponent's piece: it never grades, never leaves feedback,
  // and the panel stays until the user moves or presses Next.
  useEffect(() => {
    const queued = s.queuedReply
    if (!queued) return
    const t = window.setTimeout(
      () => {
        const cur = sRef.current
        if (cur.queuedReply !== queued) return
        commit({ ...cur, boardFen: queued.fen, lastMove: queued.lastMove, queuedReply: null })
      },
      waitMs('opponent', s.mode, speed, reduced),
    )
    return () => window.clearTimeout(t)
  }, [s.queuedReply, s.mode, speed, reduced, commit])

  /* ------------------------------------------------ the line boundary */

  // No timer here: the hand-off waits for a move, the Next line button or
  // Space/Enter. A card that dissolved after 1.3s was the reason it went unseen.

  /* ------------------------------------------------------- blitz clock */

  const [remain, setRemain] = useState(0)
  useEffect(() => {
    if (s.phase !== 'question' || s.mode !== 'blitz' || s.budget <= 0) return
    // Reviewing history pauses the clock instead of letting it run out under a
    // read-only board. `qStart` is untouched, so returning resumes the same
    // budget where it was rather than restarting it.
    if (history) return
    let raf = 0
    const qStart = s.qStart
    const budget = s.budget
    const loop = () => {
      const left = Math.max(0, budget - (Date.now() - qStart))
      setRemain(left)
      if (left <= 0) {
        answer(null)
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    setRemain(budget)
    return () => cancelAnimationFrame(raf)
  }, [s.phase, s.qStart, s.budget, s.mode, answer, history])

  /* -------------------------------------------------------- keyboard */

  const keyActions = useRef({ hintStep, restartLine, advance, commitGrade, skipLine, setSpeed, flush, openHistory, stepHistory, closeHistory, advanceLine })
  keyActions.current = { hintStep, restartLine, advance, commitGrade, skipLine, setSpeed, flush, openHistory, stepHistory, closeHistory, advanceLine }

  // read by the key listener and the beat's skip listener without re-binding
  const historyRef = useRef<HistoryView | null>(null)
  historyRef.current = history

  /* ------------------------------------------------ confirmation beat */

  // A correct (or recovered) answer with auto-continue on carries itself on
  // after a beat: long enough to see the tick, read the move and read the first
  // line of the reason; never long enough to matter, because every keypress and
  // every tap ends it on the spot (below). A miss ('retry') and a hint are never
  // on this timer. advance() is read through the key-action ref so a re-render
  // cannot reschedule the beat and recordOnce keeps a skipped beat to one grade.
  const okNow = s.phase === 'feedback' && !!s.feedback?.ok
  const recoveredNow = s.phase === 'feedback' && !!s.feedback?.recovered
  const beatLive = autoContinue && (okNow || recoveredNow)
  // What the progress rule draws, or null when there is no beat to show.
  const beatMs = beatLive ? continueMs(speed) : null

  // The beat's filling rule is driven straight from a rAF loop: a 60fps setState
  // would re-render the whole board sixty times for one confirmation.
  const beatFill = useRef<HTMLDivElement | null>(null)
  // A press AND HOLD on the reason freezes the beat. A tap is a promise to leave
  // now; a hold is a request to stay, and it is the only way a 4-line reason can
  // be read inside a beat that also has to be skippable in one gesture.
  const beatHold = useRef(false)

  useEffect(() => {
    if (beatMs === null) return
    beatHold.current = false
    const startedAt = performance.now()
    let elapsed = 0
    let last = startedAt
    let first = true
    let raf = 0
    let ended = false
    // dev-only timeline, next to the answer/grade entries: the beat's real length
    // (timer) and how early a skip cut it short (skip) are both measurable
    // without a MutationObserver in the way.
    const end = (by: 'timer' | 'skip') => {
      if (ended) return
      ended = true
      const at = Math.round(performance.now() - startedAt)
      devLog({ event: 'beat-end', by, at, budget: beatMs })
      const log = (window as unknown as { __drillBeat?: unknown[] }).__drillBeat ??= []
      log.push({ at, by, budget: beatMs, speed, reduced })
    }
    devLog({ event: 'beat-start', budget: beatMs, speed, reduced })
    const tick = (now: number) => {
      // seed from the effect, not from the first frame: otherwise the ~16ms before
      // the first paint is silently added to every beat.
      if (first) {
        first = false
        elapsed = now - startedAt
      } else if (!beatHold.current) {
        elapsed += now - last
      }
      last = now
      const frac = Math.min(1, elapsed / beatMs)
      const el = beatFill.current
      if (el) el.style.width = `${(frac * 100).toFixed(2)}%`
      if (frac >= 1) {
        const cur = sRef.current
        if (cur.phase === 'feedback' && (cur.feedback?.ok || cur.feedback?.recovered)) {
          end('timer')
          keyActions.current.advance()
        }
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      // leaving before the budget: a key, a tap or a grade cut the beat short
      end('skip')
      beatHold.current = false
      cancelAnimationFrame(raf)
    }
  }, [beatMs, s.phase, s.ply, s.index, speed, reduced])

  /*
   * Skip the rest of the beat on any tap; hold to read.
   *
   * A tap, not a press: the old board tap-to-advance was removed because a press
   * is also how a scroll begins, and a correction dissolving under a scrolling
   * thumb was the bug. So the beat ends on pointerUP within a few pixels of the
   * pointerDOWN — a scroll or a drag is never mistaken for "carry on".
   *
   * Almost nothing is exempt: the board (inert during feedback) and the paper
   * around the panel both skip. Only controls that already do something are
   * exempt, so nothing double-fires.
   *
   * The one thing a tap cannot express is "I am still reading". A press held on
   * the reason (`data-beat-hold`) for longer than HOLD_MS pauses the beat for as
   * long as it is held, so a four-line theory block can be read without turning
   * the beat into a reading timer. Letting go carries on — one gesture, two
   * meanings: hold to stay, release to go.
   */
  useEffect(() => {
    if (!beatLive) return
    const TAP_SLOP = 10
    const HOLD_MS = 220
    let down: { id: number; x: number; y: number } | null = null
    let holdTimer = 0
    const at = (target: EventTarget | null) => target as HTMLElement | null
    // A board square is a button element, but the board is inert during feedback
    // (canPlay is false), so a tap on it is a tap on paper: it skips.
    const onBoard = (target: EventTarget | null) => !!at(target)?.closest?.('.board-surface')
    const control = (target: EventTarget | null) =>
      !onBoard(target) &&
      !!at(target)?.closest?.(
        'button, a, select, input, textarea, [role="menu"], [contenteditable="true"]',
      )
    const reading = (target: EventTarget | null) => !!at(target)?.closest?.('[data-beat-hold]')
    const clearHold = () => {
      window.clearTimeout(holdTimer)
      holdTimer = 0
      beatHold.current = false
    }
    const onDown = (e: PointerEvent) => {
      clearHold()
      if (e.button !== 0 || control(e.target)) return
      down = { id: e.pointerId, x: e.clientX, y: e.clientY }
      if (reading(e.target)) {
        holdTimer = window.setTimeout(() => {
          beatHold.current = true
        }, HOLD_MS)
      }
    }
    const onUp = (e: PointerEvent) => {
      const start = down
      down = null
      clearHold()
      if (!start || start.id !== e.pointerId || control(e.target)) return
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP) return
      // a tap skips, on the reason or anywhere else; only a real hold pauses
      keyActions.current.advance()
    }
    const onCancel = () => {
      down = null
      clearHold()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onCancel, true)
    return () => {
      down = null
      clearHold()
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onCancel, true)
    }
  }, [beatLive, s.phase, s.ply, s.index])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // history is read-only: a modifier chord still belongs to the browser/OS
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      const cur = sRef.current
      if (e.metaKey || e.ctrlKey || e.altKey) return

      // Reviewing history is read-only: the only keys that mean anything are the
      // ones that move through history or leave it.
      if (historyRef.current) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault()
          keyActions.current.stepHistory(-1)
          return
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault()
          keyActions.current.stepHistory(1)
          return
        }
        if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          keyActions.current.closeHistory()
          return
        }
        // nothing else may grade, hint, grade or advance while reviewing
        if (['h', 'H', 'n', 'N', '1', '2', '3', '4'].includes(e.key)) e.preventDefault()
        return
      }

      // R restarts the line from any phase of it, so it sits above the
      // per-phase branches that return early
      if ((e.key === 'r' || e.key === 'R') && cur.phase !== 'setup' && cur.phase !== 'done' && cur.phase !== 'empty') {
        e.preventDefault()
        keyActions.current.restartLine()
        return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        // Leaving from a state that already holds a grade records it first. The
        // beat is longer than it used to be, so Esc landing inside it must not be
        // the difference between a correct answer counting and evaporating.
        if ((cur.phase === 'feedback' || cur.phase === 'retry') && cur.pending) {
          keyActions.current.advance()
          void keyActions.current.flush()
        }
        navigate(cur.openingId ? `/opening/${cur.openingId}` : '/library')
        return
      }
      // The line boundary: any key lands the hand-off, exactly like the beat.
      if (cur.phase === 'lineDone') {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'n' || e.key === 'N') {
          e.preventDefault()
          keyActions.current.advance()
        }
        return
      }
      if (cur.phase === 'question' || cur.phase === 'retry') {
        // stepping back through the moves already played in this line
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          keyActions.current.openHistory()
          return
        }
        if (e.key === 'h' || e.key === 'H') {
          e.preventDefault()
          keyActions.current.hintStep()
          return
        }
        // in 'retry' Space/Enter is "skip ahead": records the lapse, moves on
        if (cur.phase === 'retry' && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault()
          keyActions.current.advance()
          return
        }
      }
      if (cur.phase === 'feedback') {
        const beating = autoRef.current && !!cur.feedback?.ok
        if (['1', '2', '3', '4'].includes(e.key) && !cur.feedback?.hinted && !cur.feedback?.recovered) {
          // Grading is an answer, not a skip: a hint is already graded, and a
          // recovery is a lapse that stays a lapse.
          e.preventDefault()
          keyActions.current.commitGrade(Number(e.key) as Grade)
          return
        }
        // Space/Enter continue, and during the beat ANY other key does too —
        // including N, which must never be swallowed here. Nothing a user can
        // press is ever required to escape, and nothing they press is ignored.
        if (e.key === ' ' || e.key === 'Enter' || (beating && !BEAT_SKIP_EXEMPT.has(e.key))) {
          e.preventDefault()
          keyActions.current.advance()
          return
        }
        return
      }
      // Skipping a line takes a deliberate key so a stray space can't bin a rep.
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        keyActions.current.skipLine()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  /* ------------------------------------------------------- derived bits */

  const line = s.lines[s.index]
  const ply = line?.plies[s.ply]
  const opening = line ? getOpening(line.openingId) : routeOpening
  const answers = s.answers
  // hints count as moves, not as misses: accuracy is over clean answers only
  const scored = Math.max(0, answers - s.hintsUsed)
  const accuracy = scored ? pct(s.correct, scored) : null
  const elapsed = s.startedAt ? (Date.now() - s.startedAt) / 1000 : 0

  /* ------------------------------------------------------------ history */

  // In history the drill is read-only: no grading, no advancing, no timer. The
  // board shows the position *after* the ply that was clicked, which is what
  // "see how I got here" means.
  const reviewing = !!history && !!line && s.phase !== 'lineDone'
  const historyPly = reviewing && line ? line.plies[history!.at] : undefined
  // the position *after* the ply being reviewed: the next ply's pre-move fen,
  // or the played-out move when the reviewed ply is the last one in the line
  const historyFen =
    reviewing && line && historyPly && history
      ? (line.plies[history.at + 1]?.fen ?? fenAfter(historyPly.fen, historyPly.san))
      : undefined

  // each side's latest move on the drawn position, amber for White, blue for Black
  const shownFen = historyFen ?? s.boardFen
  const recentMoves = useMemo(
    () => recentMovesFor(line, shownFen, reviewing ? null : s.lastMove),
    [line, shownFen, reviewing, s.lastMove],
  )

  // The board is live in EVERY phase. This is the interaction contract in
  // AGENTS.md: nothing stops the user from using the board during practice.
  //
  // An earlier version disabled the board during 'feedback' so a second move
  // could not re-grade an already-answered position. That protected the
  // scheduler at the cost of the product feeling dead — you answered, and the
  // pieces you could see stopped responding. The guard belongs in onBoardMove
  // instead: feedback accepts the move, and uses it as an acknowledgement to
  // continue. History is the one exception, because it is a view of the past
  // rather than the live rep.
  const canPlay = !reviewing && s.phase !== 'opponent' && s.phase !== 'done'
  const hinted = s.phase === 'feedback' && !!s.feedback?.hinted

  // A coaching clue read off the pre-move position: it names the idea, never
  // the move, and is deterministic per position so it cannot drift mid-rep.
  //
  // `prevFen` is the position two plies back — the last time the user was asked
  // something in this line — so the clue engine can prefer what just changed
  // over a fact that has been true for six plies. `recent` is every clue this
  // line has already shown, so a fact cannot be repeated back to back.
  //
  // The chain is computed whole, from the first asking ply of the line to this
  // one, rather than read from a ref: the engine's output depends on the clues
  // before it, so the honest way to get the current one is to replay them. It is
  // at most eight cheap position reads, memoized on the line, and it is the one
  // source both the question panel and the review panel read from — reviewing a
  // past move shows the clue that move got, not the one on screen now.
  const clues = useMemo<Record<number, Clue>>(() => {
    if (!line) return {}
    const out: Record<number, Clue> = {}
    line.plies.forEach((p, i) => {
      if (!p.userMove) return
      // Only the opening's own clue for this move. The old board-reading engine
      // is not a fallback: its facts were true but unrelated to the move asked
      // for, and an unrelated clue is worse than none.
      const curated = curatedClue(line.openingId, p.fen, p.san)
      if (curated) out[i] = { principle: curated.principle, text: curated.text, specific: true, key: `curated:${i}` }
    })
    return out
  }, [line])

  const clue = ply ? (clues[s.ply] ?? null) : null
  // the clue that was showing when the reviewed ply was the question on screen
  const historyClue = reviewing ? (clues[history!.at] ?? null) : null

  /*
   * There is deliberately no tap handler on the board.
   *
   * There used to be one: a tap on an empty square during feedback counted as
   * "I've read it, carry on". It fired on the same gesture people use to look
   * at the position, so the correction vanished mid-thought. Board gestures
   * only ever mean chess: select, show dots, move a piece. A correct move
   * carries on by itself (auto-continue); a miss waits for another move.
   */

  /*
   * Keep the newest move in view.
   *
   * The strip scrolls sideways on a narrow phone, so a line that has run past the
   * visible width would otherwise leave the move you just played off screen. This
   * scrolls the scroller itself and never the page: the board's document position
   * is untouched, which is the property the box test pins down.
   */
  const stripRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = stripRef.current
    if (!el) return
    el.scrollLeft = el.scrollWidth
  }, [s.ply, s.phase, s.index, history?.at])

  const setMode = (mode: Mode) => {
    if (s.phase === 'setup' || s.phase === 'empty' || s.phase === 'done') {
      commit({ ...sRef.current, mode })
      return
    }
    startSession(s.openingId, mode)
  }

  /* --------------------------------------------------------- render */

  if (routeError) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-3 px-5">
        <h1 className="font-serif text-[28px] leading-[1.1] font-[550] text-ink">No such opening</h1>
        <p className="font-serif text-[16px] text-ink-3">&ldquo;{id}&rdquo; isn&apos;t in your repertoire.</p>
        <Link to="/library" className="btn-primary mt-2">
          Back to openings
        </Link>
      </div>
    )
  }

  if (s.phase === 'setup' || s.phase === 'empty') {
    return (
      <Setup
        mode={s.mode}
        setMode={setMode}
        fixedOpening={routeOpening ?? null}
        empty={s.phase === 'empty'}
        onStart={startFromSetup}
        onCancel={() => navigate(routeOpening ? '/library' : '/')}
      />
    )
  }

  if (s.phase === 'done') {
    return (
      <Summary
        mode={s.mode}
        title={opening?.name ?? 'Mixed review'}
        answers={s.answers}
        hintsUsed={s.hintsUsed}
        correct={s.correct}
        best={s.best}
        elapsed={elapsed}
        openingId={s.openingId}
        onAgain={() => startSession(s.openingId, s.mode)}
        onExit={() => navigate(s.openingId ? `/opening/${s.openingId}` : '/')}
      />
    )
  }

  const lineNo = Math.min(s.index + 1, s.lines.length)
  const lineName = lineNameFor(line)
  // the move the hint ladder points at, while the position is still being asked
  const hintSquares =
    !reviewing && (s.phase === 'question' || s.phase === 'retry') && ply ? moveSquares(ply.fen, ply.san) : null
  const budget = s.budget
  const timerPct = budget > 0 ? Math.min(100, (remain / budget) * 100) : 0
  const exit = () => navigate(s.openingId ? `/opening/${s.openingId}` : '/')

  // Under-board status, desktop only — on mobile the prompt sits right there.
  //
  // Only states what the panel above does not already say. Nothing here narrates
  // the mechanics of the app: "the board is live" and "nothing moves on until you
  // do" describe what the user can already see, and both are gone. In history the
  // panel already counts the moves, so the caption says nothing at all rather
  // than saying it twice.
  const status = reviewing
    ? ''
    : s.phase === 'retry'
      ? ''
      : s.phase === 'feedback'
        ? hinted
          ? 'The book move, played out'
          : s.feedback?.ok
            ? autoContinue
              ? 'Moving on'
              : ''
            : 'Book move in green'
        : s.phase === 'lineDone'
          ? s.boundary?.last
            ? 'Last line'
            : 'Next line'
          : ' '

  // red only for a genuine miss; a hint is study, so no flash at all
  const miss =
    (s.phase === 'feedback' || s.phase === 'retry') &&
    !!s.feedback &&
    !s.feedback.ok &&
    !s.feedback.hinted

  return (
    <div className="flex min-h-dvh flex-col">
      {/* ------------------------------------------------------ top bar */}
      <header className="relative z-30">
        <div className="border-b border-rule-2">
          <div className="mx-auto flex w-full max-w-[1180px] items-center gap-2 px-1 sm:px-4 lg:gap-4">
            <button
              type="button"
              onClick={exit}
              className="btn-quiet h-11 w-11 shrink-0 !px-0 !py-0 !text-[22px] !leading-none"
              aria-label="Exit drill"
              title="Exit (Esc)"
            >
              <span aria-hidden="true">&times;</span>
            </button>

            <span className="min-w-0 truncate font-serif text-[15px] font-medium text-ink" title={lineName ?? undefined}>
              {opening?.name ?? 'Mixed review'}
              {lineName && (
                <>
                  <span className="text-ink-4"> · </span>
                  <span className="font-normal text-ink-2" data-line-name="">
                    {lineName}
                  </span>
                </>
              )}
            </span>
            <span className="shrink-0 font-serif text-[14px] text-ink-3 tabular-nums">
              Line {lineNo} of {s.lines.length}
            </span>

            <div className="ml-auto flex shrink-0 items-center gap-4">
              {/* the two line actions stay one click away on desktop; everything
                  that is a preference lives behind the gear */}
              <div className="hidden items-center gap-4 lg:flex">
                <button
                  type="button"
                  onClick={restartLine}
                  className="flex cursor-pointer items-center gap-1.5 font-sans text-[13px] text-ink-3 underline underline-offset-4 hover:text-ink"
                  title="Restart this line from its first move (R)"
                >
                  Restart line
                </button>
                <button
                  type="button"
                  onClick={skipLine}
                  className="flex cursor-pointer items-center gap-1.5 font-sans text-[13px] text-ink-3 underline underline-offset-4 hover:text-ink"
                  title="Skip this line (N)"
                >
                  Skip line
                </button>
              </div>

              <DrillSettings
                mode={s.mode}
                onMode={setMode}
                speed={speed}
                onSpeed={setSpeed}
                autoContinue={autoContinue}
                onAutoContinue={setAutoContinue}
                onRestart={restartLine}
                onSkip={skipLine}
              />
            </div>
          </div>
        </div>

        {/* session progress */}
        <Progress value={s.index} max={s.lines.length} tone="accent" />
      </header>

      {/* mobile: one column, board then prompt. lg: board left, 380px column right.
          the 1fr last row soaks up the board's height so the right column packs to the top */}
      <div className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-3 px-3 py-3 sm:px-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_auto_auto_1fr] lg:items-center lg:gap-x-8 lg:gap-y-5 lg:py-5">
        {/* ----------------------------------------------------- board */}
        <div className="flex min-w-0 flex-col gap-2 lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:gap-3 lg:self-start">
          {/*
            The board's width is decided by the SHORTER of the available column
            and a cap derived from `vh` — never `dvh`.

            `dvh` is the dynamic viewport height: on mobile it changes while the
            browser chrome hides and shows during a tap or a scroll. Sizing the
            board from it meant the board could resize mid-gesture, which moved
            every square out from under the user's finger. `vh` is the large
            viewport and only changes on a real window resize, so the board's
            box is fixed for the whole interaction. Everything below it is a
            fixed footprint for the same reason, and the prompt slot below has a
            minimum height, so feedback appearing cannot push the board.
          */}
          {/*
            `touch-none` lives on this wrapper as a workaround: Board.tsx only
            gives its squares `touch-none` while `enabled`, so on a read-only
            board (feedback panel up, opponent replying) a finger on a piece
            scrolled the page. `touch-action` is inherited, so setting it here
            covers the board in every phase. Dragging still works because
            Board.tsx drives it with Pointer Events, not native scrolling.
          */}
          <div className="mx-auto w-full max-w-[min(100%,62vh,560px)] touch-none">
            {/*
              Deliberately nothing above the board. A history caption lived here
              for one revision and made the whole board drop 48px the moment
              reviewing started; the affordance lives in the fixed-height strip
              below instead, which the board's box does not react to at all.
            */}
            <div className="board-frame relative">
              {s.phase === 'lineDone' && s.boundary && !reviewing && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 ${reduced ? '' : 'animate-pop'}`}
                >
                  <div className="mx-auto w-fit rounded-[4px] bg-forest px-8 py-4 text-center text-paper shadow-[0_6px_24px_rgba(23,21,18,0.4)]">
                    <p className="font-serif text-[28px] leading-tight font-[600] sm:text-[34px]">
                      {s.boundary.last ? 'All lines complete' : 'Line complete'}
                    </p>
                    <p className="mt-0.5 font-sans text-[14px] text-paper/80">
                      Line {s.boundary.lineNo} of {s.boundary.lineCount}
                    </p>
                  </div>
                </div>
              )}
              <Board
                fen={historyFen ?? s.boardFen}
                orientation={opening?.side ?? 'white'}
                onMove={onBoardMove}
                enabled={canPlay}
                recentMoves={recentMoves}
                markSquare={hintSquares && s.hintLevel >= 1 ? hintSquares.from : null}
                hintArrow={hintSquares && s.hintLevel >= 2 ? hintSquares : null}
                wrongMove={reviewing ? null : s.wrongMove}
                hintMove={reviewing ? null : s.hintMove}
                shake={!reduced && !reviewing && !!s.wrongMove}
                showCoordinates={settings.showCoordinates}
                size="lg"
              />
            </div>

            {/* blitz clock: a rule that shortens — always laid out, so the
                board never shifts when the mode changes */}
            <div aria-hidden={s.mode !== 'blitz'} className="mt-2 h-[3px] w-full bg-paper-3">
              <div
                className={`h-full transition-[width] duration-75 ease-linear ${
                  timerPct > 50 ? 'bg-moss' : timerPct > 20 ? 'bg-forest' : 'bg-clay'
                }`}
                style={{ width: `${s.mode === 'blitz' && s.phase === 'question' ? timerPct : 0}%` }}
              />
            </div>

            {/*
              The move strip: the moves already played in this line, in the
              editorial notation style, in a fixed-height slot so the board never
              moves as plies come in.

              Only played plies are rendered — the rest of the line would be the
              answer to the question on screen. Each played ply is a button: click
              one to see the board after it, and step through with the arrow keys.

              The notation scrolls sideways at 320px rather than wrapping (a
              second row would change the height of everything under the board),
              and it scrolls to the newest move itself. The way back to the live
              position sits OUTSIDE that scroller, pinned right, so it can never
              be scrolled out of reach on a narrow phone.
            */}
            {line && (
              <div className="mt-2 flex h-11 items-center gap-1">
                <div
                  ref={stripRef}
                  data-move-strip=""
                  aria-label="Moves so far"
                  className="flex h-11 min-w-0 flex-1 items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {s.ply === 0 && <span className="diagram-caption shrink-0">Your first move</span>}
                  {line.plies.map((p, i) => {
                    // the position on the board is the one after the last played
                    // ply, so at a line boundary every ply is already played
                    const played =
                      s.phase === 'lineDone' || i < s.ply || (i === s.ply && s.phase === 'feedback')
                    if (!played) return null
                    const active = reviewing ? history?.at === i : i === s.ply - 1
                    const num = Math.floor(i / 2) + 1
                    return (
                      <span key={`${line.sig}-${i}`} className="flex shrink-0 items-baseline gap-0.5">
                        {i % 2 === 0 && <span className="notation-no">{num}.</span>}
                        <button
                          type="button"
                          onClick={() => openHistory(i)}
                          data-history-ply={i}
                          aria-current={active ? 'true' : undefined}
                          className={`notation cursor-pointer rounded-[2px] px-1 text-[14px] leading-6 hover:bg-paper-3 ${
                            active ? 'bg-forest/10 font-semibold text-forest' : 'text-ink-2'
                          }`}
                          title={`Move ${i + 1}${p.userMove ? ' (yours)' : ''}: ${p.san}. Click to review`}
                        >
                          {p.san}
                        </button>
                      </span>
                    )
                  })}
                </div>

                {reviewing && (
                  <button
                    type="button"
                    onClick={closeHistory}
                    data-history-return=""
                    title="Back to the current position"
                    className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-[2px] border border-forest/40 px-2 font-sans text-[12px] font-medium text-forest hover:bg-forest/5"
                  >
                    Now<span aria-hidden="true">&rarr;</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <p className="diagram-caption hidden text-center lg:block">{status}</p>
        </div>

        {/* ------------------------------------- prompt / feedback, one slot
            the slot carries a minimum height so the question prompt and the
            (taller) feedback card occupy the same footprint, and the board
            above it never has to move when the panel grows */}
        <div className="min-h-[236px] min-w-0 lg:col-start-2 lg:row-start-1 lg:min-h-[280px]">
          {reviewing && line ? (
            <HistoryPanel
              line={line}
              at={history?.at ?? 0}
              max={s.ply}
              clue={historyClue}
              onClose={closeHistory}
              onStep={stepHistory}
            />
          ) : s.phase === 'lineDone' && s.boundary ? (
            <BoundaryCard boundary={s.boundary} reduced={reduced} onNext={advanceLine} />
          ) : (
            <PromptCard
              phase={s.phase}
              mode={s.mode}
              feedback={s.feedback}
              pending={s.pending}
              openingId={line?.openingId ?? ''}
              plyIndex={s.ply}
              clue={clue}
              autoContinue={autoContinue}
              beatMs={beatMs}
              reduced={reduced}
              beatFill={beatFill}
              onGrade={commitGrade}
              onNext={advance}
              hintLevel={s.hintLevel}
              onHint={hintStep}
            />
          )}
        </div>

        {/* ------------------------------------------------ ruled stats strip */}
        <div className="grid grid-cols-4 divide-x divide-rule border-y border-rule-2 py-2.5 lg:col-start-2 lg:row-start-2">
          <MiniStat label="Moves" value={answers} className="pr-2" />
          <MiniStat
            label="Accuracy"
            value={accuracy === null ? '—' : `${accuracy}%`}
            tone={accuracy === null ? 'neutral' : accuracy >= 80 ? 'good' : accuracy >= 60 ? 'accent' : 'bad'}
            className="px-2 sm:px-3"
          />
          <MiniStat label="Best run" value={s.best} tone="accent" className="px-2 sm:px-3" />
          <MiniStat
            label="Hints"
            value={s.hintsUsed}
            tone={s.hintsUsed > 0 ? 'accent' : 'neutral'}
            className="pl-2 sm:pl-3"
          />
        </div>

        {/* keyboard legend, desktop only */}
        <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 font-sans text-[11px] text-ink-3 lg:col-start-2 lg:row-start-3 lg:flex">
          <span className="flex items-center gap-1">
            <kbd className="kbd">H</kbd> hint
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">
              <span aria-hidden="true">&larr;</span>
            </kbd>
            review
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">Space</kbd> continue
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">1</kbd>
            <kbd className="kbd">4</kbd> grade
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">Esc</kbd> exit
          </span>
        </div>
      </div>

      {/* wrong-move flash — misses only, never hints */}
      <div
        aria-hidden
        className={`pointer-events-none fixed inset-0 z-20 transition-opacity duration-200 ${
          miss ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          boxShadow: miss
            ? 'inset 0 0 120px 0 rgba(142,59,46,0.2)'
            : hinted
              ? 'none'
              : 'inset 0 0 120px 0 rgba(63,107,74,0.14)',
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------- subviews */

const MiniStat = ({
  label,
  value,
  tone = 'neutral',
  className = '',
}: {
  label: string
  value: string | number
  tone?: 'neutral' | 'good' | 'bad' | 'accent'
  className?: string
}) => (
  <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
    <span className="label truncate">{label}</span>
    <span
      className={`font-serif text-[20px] leading-none font-medium tabular-nums ${
        tone === 'good'
          ? 'text-moss'
          : tone === 'bad'
            ? 'text-clay'
            : tone === 'accent'
              ? 'text-forest'
              : 'text-ink'
      }`}
    >
      {value}
    </span>
  </div>
)

/**
 * The drill's preferences, behind one gear.
 *
 * Mode, pace and Auto-next are set once and left alone, so they do not belong
 * in the header next to the line name. On a phone the panel also carries the
 * two line actions, which have no room in the bar there.
 */
const DrillSettings = ({
  mode,
  onMode,
  speed,
  onSpeed,
  autoContinue,
  onAutoContinue,
  onRestart,
  onSkip,
}: {
  mode: Mode
  onMode: (m: Mode) => void
  speed: Speed
  onSpeed: (s: Speed) => void
  autoContinue: boolean
  onAutoContinue: (on: boolean) => void
  onRestart: () => void
  onSkip: () => void
}) => {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const panelId = useId()

  // a press anywhere else closes it, the board included (and the board still
  // gets the press: it is never locked)
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // While it is open, keys belong to the panel: Escape closes it instead of
  // leaving the drill, and Space or Enter on an option must not advance a line.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      buttonRef.current?.focus()
    }
  }

  const act = (fn: () => void) => () => {
    setOpen(false)
    fn()
  }

  return (
    <div ref={wrapRef} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`btn-quiet h-11 w-11 !px-0 !py-0 ${open ? 'text-ink' : ''}`}
        aria-label="Drill settings"
        title="Drill settings"
        aria-expanded={open}
        aria-controls={panelId}
      >
        <Settings2 aria-hidden="true" className="size-[18px]" />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Drill settings"
          className="animate-pop absolute top-full right-0 z-40 mt-1 w-[min(20rem,calc(100vw-1rem))] rounded-[2px] border border-rule-2 bg-paper-2 p-3"
        >
          <SettingsGroup label="Mode" note="Switching starts the session again.">
            {(['guided', 'blitz'] as Mode[]).map((m) => (
              <SettingsOption
                key={m}
                name="drill-mode"
                checked={mode === m}
                onChange={() => m !== mode && onMode(m)}
                label={m === 'guided' ? 'Guided' : 'Blitz'}
                hint={m === 'guided' ? 'No clock, learn the lines.' : '5s / 3s / 2s per move.'}
              />
            ))}
          </SettingsGroup>

          <SettingsGroup label="Opponent pace">
            {SPEEDS.map((sp) => (
              <SettingsOption
                key={sp}
                name="drill-speed"
                checked={speed === sp}
                onChange={() => onSpeed(sp)}
                label={SPEED_META[sp].label}
                hint={SPEED_META[sp].hint}
              />
            ))}
          </SettingsGroup>

          <label className="flex min-h-11 cursor-pointer items-start gap-3 border-t border-rule px-1 pt-3">
            <input
              type="checkbox"
              checked={autoContinue}
              onChange={(e) => onAutoContinue(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 cursor-pointer accent-forest"
            />
            <span className="min-w-0">
              <span className="block font-sans text-[13.5px] text-ink">Auto-next</span>
              <span className="block font-serif text-[12.5px] leading-snug text-ink-3">
                Move on by itself after a correct move. Any tap or key skips the wait.
              </span>
            </span>
          </label>

          <div className="mt-3 flex flex-col border-t border-rule pt-2 lg:hidden">
            <button
              type="button"
              onClick={act(onRestart)}
              className="flex min-h-11 cursor-pointer items-center px-1 text-left font-sans text-[13.5px] text-ink-2 hover:text-ink"
            >
              Restart line
            </button>
            <button
              type="button"
              onClick={act(onSkip)}
              className="flex min-h-11 cursor-pointer items-center px-1 text-left font-sans text-[13.5px] text-ink-2 hover:text-ink"
            >
              Skip line
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const SettingsGroup = ({ label, note, children }: { label: string; note?: string; children: ReactNode }) => (
  <fieldset className="mb-3 min-w-0">
    <legend className="label px-1 pb-1">{label}</legend>
    <div className="flex flex-col">{children}</div>
    {note && <p className="px-1 pt-1 font-serif text-[12px] text-ink-4 italic">{note}</p>}
  </fieldset>
)

const SettingsOption = ({
  name,
  checked,
  onChange,
  label,
  hint,
}: {
  name: string
  checked: boolean
  onChange: () => void
  label: string
  hint: string
}) => (
  <label
    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[2px] px-1 py-1.5 hover:bg-paper-3 ${
      checked ? 'text-forest' : 'text-ink-2'
    }`}
  >
    <input type="radio" name={name} checked={checked} onChange={onChange} className="size-4 shrink-0 cursor-pointer accent-forest" />
    <span className="min-w-0">
      <span className="block font-sans text-[13.5px]">{label}</span>
      <span className="block font-serif text-[12.5px] leading-snug text-ink-3">{hint}</span>
    </span>
  </label>
)

/**
 * The line boundary.
 *
 * Finishing a line is a real moment, so it gets a block that cannot be missed:
 * filled in the brand green, a large heading, the run of lines so far, and the
 * first moves of what comes next. It replaces the prompt card in the same slot,
 * so the board never moves, and a banner over the board (pointer-events: none)
 * says the same thing where the eyes already are.
 *
 * It waits. Nothing here is on a timer: a move on the board, the button, or
 * Space/Enter carries on (AGENTS.md: feedback stays until acknowledged).
 */
const BoundaryCard = ({
  boundary,
  reduced,
  onNext,
}: {
  boundary: Boundary
  reduced: boolean
  onNext: () => void
}) => (
  <section
    data-boundary=""
    aria-live="polite"
    className={`${reduced ? '' : 'animate-pop'} rounded-[4px] bg-forest px-5 py-6 text-paper shadow-[0_4px_18px_rgba(23,21,18,0.25)] lg:px-7 lg:py-8`}
  >
    <div className="flex items-center gap-3">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-paper text-forest lg:size-14">
        <Check className="size-7" strokeWidth={2.5} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="font-serif text-[30px] leading-[1.1] font-[600] lg:text-[36px]">
          {boundary.last ? 'All lines complete' : 'Line complete'}
        </p>
        <p className="mt-1 font-sans text-[14px] text-paper/80 lg:text-[15px]">
          {boundary.lineName ? `${boundary.openingName}, ${boundary.lineName}` : boundary.openingName} · line{' '}
          {boundary.lineNo} of {boundary.lineCount}
        </p>
      </div>
    </div>

    {/* one pip per line: done, this one, still to come */}
    <div className="mt-5 flex gap-1.5" aria-hidden="true">
      {Array.from({ length: boundary.lineCount }, (_, i) => (
        <span
          key={i}
          className={`h-2 flex-1 rounded-full ${i < boundary.lineNo ? 'bg-paper' : 'bg-paper/25'}`}
        />
      ))}
    </div>

    <p className="notation mt-4 line-clamp-3 font-serif text-[15px] leading-[1.5] text-paper/85!">
      {boundary.sans.join(' ')}
    </p>

    <p className="mt-4 border-t border-paper/25 pt-4 font-serif text-[18px] leading-normal lg:text-[20px]">
      {boundary.last ? (
        <>
          {boundary.correct} of {boundary.scored} correct across {boundary.lineCount} lines.
        </>
      ) : (
        <>
          Next: {boundary.nextLineName ?? `line ${(boundary.nextIndex ?? 0) + 1}`}
          {boundary.nextSans && boundary.nextSans.length > 0 && (
            <>
              {' — '}
              <span className="notation text-paper">
                {boundary.nextSans.map((san, i) => (
                  <span key={i}>
                    {i % 2 === 0 && (
                      <span className="notation-no text-paper/60">{Math.floor(i / 2) + 1}.</span>
                    )}
                    {san}{' '}
                  </span>
                ))}
              </span>
            </>
          )}
        </>
      )}
    </p>

    <button
      type="button"
      data-next=""
      onClick={onNext}
      className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-[3px] bg-paper font-sans text-[17px] font-semibold text-forest transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
    >
      {boundary.last ? 'See the summary' : 'Next line'}
      <kbd className="font-sans text-[11px] font-medium text-forest/70">Space</kbd>
    </button>
  </section>
)

/**
 * Reviewing a move already played.
 *
 * Read-only by construction: there is no board to touch (canPlay is false while
 * this is open), no grade button, and no timer. The only affordances are the two
 * arrows — which step through the moves of this line — and the way back to the
 * live position.
 */
const HistoryPanel = ({
  line,
  at,
  max,
  clue,
  onClose,
  onStep,
}: {
  line: Line
  at: number
  max: number
  clue: Clue | null
  onClose: () => void
  onStep: (dir: -1 | 1) => void
}) => {
  /** how many plies have actually been played, so "of M" is a real count */
  const played = Math.max(0, max - 1)
  const ply = line.plies[at]
  const principle = clue ? getPrinciple(clue.principle) : null
  return (
    <section data-history-panel="" className="border-t-2 border-forest pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">Reviewing</p>
        <span className="shrink-0 font-sans text-[12px] text-ink-3 tabular-nums">
          Move {at + 1} of {played}
        </span>
      </div>
      <p className="mt-0.5 font-serif text-[14px] leading-normal text-ink-3">
        {ply ? (
          <>
            <span className="notation font-semibold text-ink">{ply.san}</span>
            {ply.userMove ? ', yours' : ''}
            {' — this is where the line stood after it.'}
          </>
        ) : (
          <>The position after that move.</>
        )}
      </p>

      {/* the clue for the move that was played, so the reason is reviewable too */}
      {clue ? (
        <div className="mt-1 min-h-[58px]">
          <p className="truncate font-sans text-[12px] leading-4 font-medium text-forest">
            {clue.specific ? (principle?.name ?? 'Think about') : 'Think about'}
          </p>
          <p className="mt-0.5 line-clamp-2 font-serif text-[13.5px] leading-[1.45] text-ink-2">
            {clue.text}
          </p>
        </div>
      ) : (
        // an opponent's ply never had a clue, so the panel shows the reason the
        // move itself serves instead of leaving the slot empty
        <div className="mt-1 min-h-[58px]">
          <MoveTheory openingId={line.openingId} ply={at} san={ply?.san ?? ''} />
        </div>
      )}

      <div className="mt-3 flex items-stretch gap-2">
        <button
          type="button"
          onClick={() => onStep(-1)}
          disabled={at <= 0}
          className="btn-ghost min-h-11 w-11 shrink-0 !px-0 disabled:opacity-40"
          aria-label="Previous move"
        >
          <span aria-hidden="true">&larr;</span>
        </button>
        <button
          type="button"
          onClick={() => onStep(1)}
          className="btn-ghost min-h-11 w-11 shrink-0 !px-0"
          aria-label={at >= played - 1 ? 'Back to the current position' : 'Next move'}
        >
          <span aria-hidden="true">&rarr;</span>
        </button>
        <button type="button" onClick={onClose} className="btn-primary min-h-11 flex-1">
          Back to the current position
        </button>
      </div>
    </section>
  )
}

/**
 * The confirmation beat, made visible.
 *
 * A silent, automatic advance is what made a correct move feel like the app
 * yanking the position away: nothing on screen said a transition was coming. This
 * is that statement, kept quiet — a hairline that fills over exactly the beat, so
 * the user can see the change taking shape and can end it with any key or tap.
 *
 * The fill itself is written straight to the element from the parent's rAF loop
 * (`fillRef`), never through state: sixty re-renders of a chessboard to animate
 * one 2px rule is not a trade worth making. This component is only the geometry.
 *
 * Under reduced motion nothing animates, so there is no filling to watch; the
 * static "Next" affordance carries the meaning instead.
 */
const BeatRule = ({
  ms,
  reduced,
  fillRef,
}: {
  ms: number
  reduced: boolean
  fillRef: RefObject<HTMLDivElement | null>
}) => {
  if (reduced) {
    return (
      <div
        data-beat=""
        data-beat-static=""
        className="mt-2 flex items-center gap-2"
        title="The drill carries on by itself"
      >
        <span aria-hidden="true" className="h-[2px] w-9 shrink-0 bg-forest/40" />
        <span className="diagram-caption">Next</span>
      </div>
    )
  }

  return (
    <div
      data-beat=""
      data-beat-rule=""
      data-beat-ms={ms}
      aria-hidden="true"
      className="mt-2 h-[2px] w-full bg-rule"
    >
      <div ref={fillRef} className="h-full w-0 bg-forest" />
    </div>
  )
}

/**
 * The one slot under (mobile) or beside (lg) the board. Every phase renders
 * here, so feedback replaces the prompt in place and the board never moves.
 * The reason for the move (MoveTheory) lives inside the feedback and retry
 * blocks, so it adds no wait: it is more text in the same panel.
 */
const PromptCard = ({
  phase,
  mode,
  feedback,
  pending,
  openingId,
  plyIndex,
  clue,
  autoContinue,
  beatMs,
  reduced,
  beatFill,
  onGrade,
  onNext,
  hintLevel,
  onHint,
}: {
  phase: Phase
  mode: Mode
  feedback: Feedback | null
  pending: Pending | null
  /** opening of the line being drilled, for the per-move theory */
  openingId: string
  /** 0-based ply inside that line */
  plyIndex: number
  /** what to think about in this position — never the move itself */
  clue: Clue | null
  /** a correct move carries on by itself after a short beat */
  autoContinue: boolean
  /** length of the live confirmation beat, or null when there is none */
  beatMs: number | null
  /** OS asked for no animation: the beat shows a static affordance instead */
  reduced: boolean
  /** the filling rule's element, written to by the parent's rAF loop */
  beatFill: RefObject<HTMLDivElement | null>
  onGrade: (g: Grade) => void
  onNext: () => void
  /** rungs of the hint ladder already shown: 1 the piece, 2 the arrow */
  hintLevel: 0 | 1 | 2
  onHint: () => void
}) => {
  const card = pending?.card
  // the grade buttons open on request, and close again for the next answer
  const [regrade, setRegrade] = useState(false)
  useEffect(() => setRegrade(false), [pending?.id])

  /*
   * The clue: what to think about, never what to play. It is read off the
   * pre-move position and names no move and no square. 'question' and 'retry'
   * show the same position, so they render this one block. It has a fixed
   * footprint (label + two clamped lines), so what sits below it stays put
   * whether the clue runs one line or two.
   */
  const principle = clue ? getPrinciple(clue.principle) : null
  const clueBlock = (
    <div
      className="mt-1 min-h-[58px]"
      title={clue && !clue.specific ? `${principle?.name ?? ''}` : undefined}
    >
      {clue && (
        <>
          <p className="truncate font-sans text-[12px] leading-4 font-medium text-forest">
            {/* a generic clue must not wear a principle name it never verified: the name reads as an instruction about which piece to move */}
            {clue.specific ? (principle?.name ?? 'Think about') : 'Think about'}
          </p>
          <p
            title={clue.text}
            className="mt-0.5 line-clamp-2 font-serif text-[13.5px] leading-[1.45] text-ink-2"
          >
            {clue.text}
          </p>
        </>
      )}
    </div>
  )

  // One rung per press; after the arrow there is nothing left to give away.
  const hintButton = (className: string) =>
    hintLevel < 2 ? (
      <button type="button" onClick={onHint} className={className}>
        {hintLevel === 0 ? 'Show the piece' : 'Show where it goes'}
        <span className="kbd hidden sm:inline-flex">H</span>
      </button>
    ) : null

  if (phase === 'question') {
    return (
      <section className="border-t-2 border-forest pt-3">
        <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">Your move</h2>

        {clueBlock}

        <p className="mt-1 font-serif text-[14px] leading-normal text-ink-3">
          {mode === 'blitz' ? 'Beat the clock.' : 'Tap or drag the book move.'}
        </p>
        {hintButton('btn-ghost mt-3 min-h-11 w-full')}
      </section>
    )
  }

  /*
   * A miss with the board left live. The card already took its lapse, so
   * there is nothing to grade here and no grade buttons: the obvious next
   * action is another move on the board. Showing the move and skipping ahead
   * are the two ways out that are not a move.
   */
  if (phase === 'retry' && feedback) {
    const again = feedback.misses > 1
    return (
      <section className="animate-pop border-t-2 border-clay pt-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-serif text-[20px] leading-[1.25] font-[550] text-clay">
            {again ? 'Still not the book move' : 'Not the book move'}
          </p>
          <span className="shrink-0 font-sans text-[12px] text-ink-3 tabular-nums">
            Attempt {feedback.misses}
          </span>
        </div>
        {feedback.played && (
          <p className="mt-0.5 font-serif text-[14px] leading-normal text-ink-3">
            You played <span className="notation font-semibold text-clay">{feedback.played}</span>. Try
            again, or take a hint.
          </p>
        )}

        {/* the same position as the question, so the same clue */}
        {clueBlock}

        <div className="mt-3 flex gap-2">
          {hintButton('btn-ghost min-h-11 flex-1')}
          <button
            type="button"
            data-next=""
            onClick={onNext}
            className={`btn-quiet min-h-11 text-ink-3 ${hintLevel < 2 ? 'shrink-0' : 'flex-1'}`}
          >
            Skip ahead
            <span className="kbd">Space</span>
          </button>
        </div>

        <p className="mt-3 font-sans text-[12px] text-ink-3">
          One miss, however many tries. Back in{' '}
          <span className="text-ink-2">{shortInterval(feedback.interval)}</span>
        </p>
      </section>
    )
  }

  if (phase !== 'feedback' || !feedback) {
    return (
      <section className="border-t-2 border-rule-2 pt-3">
        <div className="flex items-center gap-2">
          <Spinner className="size-3.5" />
          <span className="font-serif text-[20px] leading-[1.25] font-[550] text-ink-2">Opponent replying</span>
        </div>
      </section>
    )
  }

  const expected = feedback.expected
  // The principle behind the move, as a one-line chip. The full reason is the
  // MoveTheory block below; naming the principle here means the beat's payload is
  // two short rows that fit in 900ms, not a paragraph that does not.
  const why = getMoveTheory(openingId, plyIndex, expected)

  /*
   * The Next affordance, shared by every feedback path.
   *
   * It sits directly under the verdict — not at the bottom of the panel —
   * because on a short phone the explanation runs past the fold, and a primary
   * action you have to scroll to find makes a waiting drill look frozen. It
   * names the key that also works. On the auto-continue beat it reads
   * "Moving on…" and stays clickable, so a tap skips the rest of the beat.
   * `data-next` is one stable hook for tests and assistive tech.
   */
  const nextButton = (label: string, caption?: string, quiet = false) => (
    <div className="mt-3">
      <button
        type="button"
        data-next=""
        onClick={onNext}
        className={`${quiet ? 'btn-ghost' : 'btn-primary'} min-h-11 w-full`}
      >
        {label}
        <span className={quiet ? 'kbd' : 'kbd !border-paper/40 !bg-transparent !text-paper/90'}>Space</span>
      </button>
      {caption && <p className="diagram-caption mt-1.5">{caption}</p>}
    </div>
  )
  // The caption under the beat's Next button. The button already prints the key
  // that works, so the caption only has to say what holding does — the one thing
  // a gesture cannot show on its own.
  const autoCaption = 'Press and hold the reason to keep it.'

  // The confirmation the auto-continue beat is showing: a tick and the move.
  const tick = (san: string | null) => (
    <span
      aria-live="polite"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-[2px] border border-moss/40 px-2 py-0.5 font-sans text-[13px] font-medium text-moss"
    >
      <Check className="size-3.5" aria-hidden />
      <span className="notation">{san}</span>
    </span>
  )

  // A hint: calm, the reason is the payload. No red anywhere on this path.
  // It stays on screen until the user has actually read it — no timer, and no
  // board gesture moves it on (reading the note IS the hint's whole value).
  if (feedback.hinted) {
    return (
      <section className="animate-pop border-t-2 border-forest pt-3">
        <p className="font-serif text-[20px] leading-[1.25] font-[550] text-forest">
          Here it is: <span className="notation">{expected}</span>
        </p>

        {nextButton('Got it — next move')}

        <div className="mt-3 border-t-2 border-rule pt-3">
          <MoveTheory openingId={openingId} ply={plyIndex} san={expected} />
        </div>

        <p className="mt-3 font-sans text-[12px] text-ink-3">
          Graded <span className="font-medium text-ink-2">{GRADE_LABEL[feedback.grade].toLowerCase()}</span>. Back in{' '}
          {shortInterval(feedback.interval)}
        </p>
      </section>
    )
  }

  // Wrong first, right on the retry. Celebrate it, but the card keeps the
  // lapse it took on the miss, so there are no grade buttons to re-score it.
  if (feedback.ok && feedback.recovered) {
    return (
      <section className="animate-pop border-t-2 border-moss pt-3">
        <div className="flex items-center justify-between gap-3">
          <p className="font-serif text-[20px] leading-[1.25] font-[550] text-moss">There it is</p>
          {tick(feedback.played)}
        </div>
        <p className="mt-0.5 font-serif text-[14px] leading-normal text-ink-3">
          You played <span className="notation font-semibold text-ink">{feedback.played}</span>.
        </p>

        {/* the beat, visible: fills over the exact ms before the line carries on */}
        {beatMs !== null && (
          <BeatRule
            key={`beat-${pending?.id ?? 0}-${beatMs}`}
            ms={beatMs}
            reduced={reduced}
            fillRef={beatFill}
          />
        )}

        {autoContinue ? nextButton('Moving on…', autoCaption, true) : nextButton('Next move')}

        {/* `data-beat-hold`: press and hold the reason to pause the beat */}
        <div data-beat-hold="" className="mt-3 border-t-2 border-rule pt-3">
          <MoveTheory openingId={openingId} ply={plyIndex} san={expected} />
        </div>

        <p className="mt-3 font-sans text-[12px] text-ink-3">
          Still counted as a miss, so it comes back in{' '}
          <span className="text-ink-2">{shortInterval(feedback.interval)}</span>
        </p>
      </section>
    )
  }

  const ok = feedback.ok
  return (
    // A correct answer with auto-continue on leaves on the beat. Everything
    // else here (a timeout, a miss with auto-continue off, a correct answer
    // with it off) stays until Next, Space/Enter or a grade.
    <section className={`animate-pop border-t-2 pt-3 ${ok ? 'border-moss' : 'border-clay'}`}>
      <div className="flex items-center justify-between gap-3">
        <p className={`font-serif text-[20px] leading-[1.25] font-[550] ${ok ? 'text-moss' : 'text-clay'}`}>
          {ok ? (feedback.assisted ? 'Correct, with a hint' : 'Correct') : feedback.timedOut ? 'Out of time' : 'Not the book move'}
        </p>
        {ok && tick(feedback.played)}
      </div>
      {/*
        A correct answer says everything it needs to in the tick and the reason
        chip: the tick names the move in notation, the chip names the principle it
        served. There is deliberately no second sentence here — "You played e4."
        spent 540ms of a 900ms beat repeating the tick, and prose under prose is
        what made the payload too long to read in the beat it was given.
      */}
      {!ok && (
        <p className="mt-0.5 font-serif text-[14px] leading-normal text-ink-3">
          The book plays <span className="notation font-semibold text-ink">{expected}</span>.
          {feedback.played && feedback.played !== expected && (
            <>
              {' '}
              You played <span className="notation font-semibold text-clay">{feedback.played}</span>.
            </>
          )}
        </p>
      )}

      {ok && why?.principle && (
        <p className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="label">Because</span>
          <PrincipleChip principle={why.principle} />
        </p>
      )}

      {ok && autoContinue && beatMs !== null && (
        <BeatRule
          key={`beat-${pending?.id ?? 0}-${beatMs}`}
          ms={beatMs}
          reduced={reduced}
          fillRef={beatFill}
        />
      )}

      {ok && autoContinue ? nextButton('Moving on…', autoCaption) : nextButton('Next move')}

      {/* `data-beat-hold`: press and hold the reason to pause the beat */}
      <div data-beat-hold="" className="mt-3 border-t-2 border-rule pt-3">
        <MoveTheory openingId={openingId} ply={plyIndex} san={expected} />
      </div>

      {/*
        The grade is a quiet line, not a panel: the drill grades the answer on
        its own, and re-grading is the rare case. "Change" opens the buttons
        (the 1-4 keys work either way).
      */}
      <div className="mt-3 font-sans text-[12px] text-ink-3">
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <span>
            Graded <span className="font-medium text-ink-2">{GRADE_LABEL[feedback.grade].toLowerCase()}</span> · back in{' '}
            <span className="text-ink-2">{shortInterval(feedback.interval)}</span>
          </span>
          {mode === 'guided' && card && !regrade && (
            <button
              type="button"
              onClick={() => setRegrade(true)}
              className="cursor-pointer text-ink-3 underline underline-offset-4 hover:text-ink"
            >
              Change
            </button>
          )}
        </p>
        {mode === 'guided' && card && regrade && (
          <div className="mt-2 grid grid-cols-4 gap-1.5 [&>button]:min-h-11">
            {([1, 2, 3, 4] as Grade[]).map((g) => (
              <GradeButton
                key={g}
                grade={g}
                label={GRADE_LABEL[g]}
                interval={applyReview(card, g).intervalDays}
                onClick={() => onGrade(g)}
                primary={feedback.grade === g}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

/* --------------------------------------------------------------- setup */

const Setup = ({
  mode,
  setMode,
  fixedOpening,
  empty,
  onStart,
  onCancel,
}: {
  mode: Mode
  setMode: (m: Mode) => void
  fixedOpening: Opening | null
  empty: boolean
  onStart: (openingId: string | null, mode: Mode) => void
  onCancel: () => void
}) => {
  const { cards, dueCount, ready } = useApp()

  const ranked = useMemo(() => {
    const now = Date.now()
    return OPENINGS.map((o) => {
      const list = cardsForOpening(cards, o.id)
      return {
        opening: o,
        due: list.filter((c) => c.dueAt <= now).length,
        reps: list.reduce((n, c) => n + c.reps, 0),
        total: list.length,
      }
    })
  }, [cards])

  const autoId = useMemo(() => {
    if (fixedOpening) return fixedOpening.id
    const withDue = [...ranked].sort((a, b) => b.due - a.due)
    if (withDue[0] && withDue[0].due > 0) return withDue[0].opening.id
    const least = [...ranked].sort((a, b) => a.reps - b.reps)
    return least[0]?.opening.id ?? null
  }, [ranked, fixedOpening])

  const [choice, setChoice] = useState<string>(autoId ?? 'mixed')
  useEffect(() => {
    if (autoId && choice === 'mixed' && fixedOpening) setChoice(autoId)
  }, [autoId, choice, fixedOpening])

  const selected = ranked.find((r) => r.opening.id === choice)
  const totalDue = fixedOpening ? (selected?.due ?? 0) : dueCount

  if (!ready && OPENINGS.length === 0) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="flex items-center gap-2 font-serif text-[14px] text-ink-3">
          <Spinner /> Loading the library
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-start px-5 pt-10 pb-8">
      <div className="flex items-start gap-3 border-b border-rule-2 pb-4">
        <div className="min-w-0 flex-1">
          <p className="diagram-caption">{mode === 'blitz' ? 'Blitz drill' : 'Guided drill'}</p>
          <h1 className="mt-1 font-serif text-[28px] leading-[1.1] font-[550] text-ink">
            {fixedOpening ? fixedOpening.name : choice === 'mixed' ? 'Mixed review' : selected?.opening.name ?? 'Review'}
          </h1>
          <p className="mt-2 font-serif text-[18px] leading-[1.6] text-ink-2">
            {totalDue > 0
              ? `${totalDue} card${totalDue === 1 ? ' is' : 's are'} due`
              : 'Nothing is due, so this will be practice'}
            {fixedOpening ? '.' : ' across your repertoire.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="btn-quiet h-11 w-11 shrink-0 !px-0 !py-0 !text-[22px] !leading-none"
          aria-label="Cancel"
        >
          <span aria-hidden="true">&times;</span>
        </button>
      </div>

      <div className="flex flex-col gap-5 pt-5">
        {empty && (
          <p className="border-l-2 border-clay pl-3 font-serif text-[14px] text-clay">
            No lines could be built for that selection. Try another opening.
          </p>
        )}

        {!fixedOpening && (
          <label className="flex flex-col gap-1.5">
            <span className="label">Opening</span>
            <select value={choice} onChange={(e) => setChoice(e.target.value)} className="field cursor-pointer">
              <option value="mixed">Mixed: everything due ({dueCount})</option>
              {ranked.map((r) => (
                <option key={r.opening.id} value={r.opening.id}>
                  {r.opening.name}: {r.due > 0 ? `${r.due} due` : `${r.total} cards`}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="flex flex-col gap-1.5">
          <span className="label">Mode</span>
          <div className="grid grid-cols-2 gap-5 border-t border-rule">
            {(['guided', 'blitz'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`-mt-px flex min-h-11 cursor-pointer flex-col items-start gap-0.5 border-t-2 pt-2.5 text-left ${
                  mode === m ? 'border-forest' : 'border-transparent hover:border-rule-2'
                }`}
              >
                <span className={`font-serif text-[16px] font-medium ${mode === m ? 'text-forest' : 'text-ink'}`}>
                  {m === 'guided' ? 'Guided' : 'Blitz'}
                </span>
                <span className="font-serif text-[13px] leading-snug text-ink-3">
                  {m === 'guided' ? 'No clock, learn the lines.' : '5s / 3s / 2s per move.'}
                </span>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onStart(choice === 'mixed' ? null : choice, mode)}
          className="btn-primary min-h-11"
          autoFocus
        >
          Start session
        </button>

        <p className="diagram-caption">The app plays the opponent. Wrong moves are graded and shown.</p>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------- summary */

const Summary = ({
  mode,
  title,
  answers,
  hintsUsed,
  correct,
  best,
  elapsed,
  openingId,
  onAgain,
  onExit,
}: {
  mode: Mode
  title: string
  answers: number
  hintsUsed: number
  correct: number
  best: number
  elapsed: number
  openingId: string | null
  onAgain: () => void
  onExit: () => void
}) => {
  // same rule as the live panel: hints are moves, not misses
  const scored = Math.max(0, answers - hintsUsed)
  const accuracy = scored ? pct(correct, scored) : 0
  const perMin = elapsed > 0 ? (answers / elapsed) * 60 : 0

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-start px-5 pt-10 pb-8">
      <div className="animate-pop border-b border-rule-2 pb-4">
        <h1 className="font-serif text-[28px] leading-[1.1] font-[550] text-ink">Session complete</h1>
        <p className="diagram-caption mt-1">
          {title}, {mode === 'blitz' ? 'blitz' : 'guided'}.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-x-5 gap-y-4 border-b border-rule py-5">
        <MiniStat label="Moves" value={answers} />
        <MiniStat
          label="Accuracy"
          value={scored ? `${accuracy}%` : '—'}
          tone={!scored ? 'neutral' : accuracy >= 80 ? 'good' : accuracy >= 60 ? 'accent' : 'bad'}
        />
        <MiniStat label="Best streak" value={best} tone="accent" />
        <MiniStat
          label={mode === 'blitz' ? 'Moves per minute' : 'Seconds'}
          value={mode === 'blitz' ? perMin.toFixed(1) : Math.round(elapsed)}
        />
        {hintsUsed > 0 && <MiniStat label="Hints" value={hintsUsed} tone="accent" />}
      </div>

      <div className="pt-5">
        <div className="mb-5">
          <Progress value={accuracy} tone={!scored ? 'neutral' : accuracy >= 80 ? 'good' : accuracy >= 60 ? 'accent' : 'bad'} />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onAgain} className="btn-primary min-h-11 flex-1">
            Run again
          </button>
          <button type="button" onClick={onExit} className="btn-ghost min-h-11">
            Done
          </button>
        </div>
        {openingId && (
          <Link
            to={`/opening/${openingId}`}
            className="mt-4 inline-block font-serif text-[14px] text-forest underline underline-offset-4 hover:text-forest-2"
          >
            Review the lines for this opening
          </Link>
        )}
      </div>
    </div>
  )
}
