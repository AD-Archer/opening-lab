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
// multiplied by the user's speed choice; nothing waits "just because".
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Chess } from 'chess.js'
import { Check, Ellipsis } from 'lucide-react'
import { useApp } from '../App'
import { OPENINGS, cardsForOpening, getOpening, getTree } from '../lib/store'
import { newCard, review as applyReview, gradeAnswer } from '../lib/srs'
import { cardKey, normalizeSan, sanMatches, type OpeningTree } from '../lib/tree'
import type { CardState, Grade, Opening } from '../lib/types'
import { Board } from '../components/Board'
import { GradeButton, Progress, Spinner } from '../components/ui'
import { MoveTheory } from '../components/Theory'

type Mode = 'guided' | 'blitz'
type Phase = 'setup' | 'question' | 'feedback' | 'opponent' | 'done' | 'empty'
type Speed = 'snappy' | 'normal' | 'study'
/**
 * Every wait the app itself owns, so reduced-motion can treat them one by one.
 * Exactly one is left: the opponent's reply.
 *
 * There is deliberately no 'hint', 'correct' or 'wrong' entry. Feedback never
 * advances on a timer — reading the explanation IS the value of a hint, so a
 * clock on it defeats the point, and a correction nobody finished reading is a
 * miss twice. Feedback waits for the user (Next, Space/Enter).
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
  hinted: boolean
  answers: number
  /** lines finished — drives the non-blocking "line complete" toast */
  linesDone: number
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
  hinted: false,
  answers: 0,
  linesDone: 0,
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

/* ----------------------------------------------------------------- pacing */

// Base waits in ms at normal speed, for the one beat that is still the app's
// own: the opponent's reply. Replying after 140ms reads as a person thinking
// for a beat rather than a page loading.
//
// Nothing here covers a hint or an answer. Both are feedback, and feedback has
// no timer at all: it stays on screen until the user moves on. A hint that
// dissolved after 1.4s was the bug — you cannot read a move and its reason in
// 1.4s, so the one thing a hint exists to deliver arrived already gone.
const BASE_WAIT: Record<Wait, Record<Mode, number>> = {
  // the opponent is thinking for a beat — long enough to read as a reply
  opponent: { guided: 140, blitz: 110 },
}

/** 0.5× / 1× / 2× of the base beats */
const SPEED_SCALE: Record<Speed, number> = { snappy: 0.5, normal: 1, study: 2 }

// Reduced motion kills the transition that used to carry the beat, so a wait
// that only exists to pace animation collapses to a frame. This does not touch
// feedback: that has no wait to shorten, it waits for a person.
const REDUCED_WAIT: Record<Wait, number> = {
  opponent: 30,
}

const waitMs = (wait: Wait, mode: Mode, speed: Speed, reduced: boolean) =>
  reduced ? REDUCED_WAIT[wait] : Math.round(BASE_WAIT[wait][mode] * SPEED_SCALE[speed])

const SPEED_KEY = 'opening-lab:drillspeed:v1'
const SPEEDS: Speed[] = ['snappy', 'normal', 'study']
const isSpeed = (v: string | null): v is Speed => !!v && (SPEEDS as string[]).includes(v)

const loadSpeed = (): Speed => {
  try {
    const raw = localStorage.getItem(SPEED_KEY)
    return isSpeed(raw) ? raw : 'normal'
  } catch {
    return 'normal'
  }
}

const saveSpeed = (speed: Speed) => {
  try {
    localStorage.setItem(SPEED_KEY, speed)
  } catch {
    /* private mode — the session still respects the choice */
  }
}

// Speed only scales the opponent's reply. It used to also buy an auto-advance
// on feedback at 'snappy'; that is gone, because no pace gets to read a
// correction for you. Feedback always waits for the user.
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
  const reduced = useReducedMotion()

  /**
   * Every phase flip goes through here, so the drill can be measured without
   * guessing: window.__drillTrace is a timeline of what the app did, when.
   * Cheap (one array push), dev-friendly, and used by the timing harness.
   */
  const commit = useCallback((next: Session) => {
    const prev = sRef.current
    sRef.current = next
    if (prev.phase !== next.phase || prev.ply !== next.ply || prev.index !== next.index) {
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
   * Land on a ply. Board, prompt and phase all come from one state update, so
   * the piece and its last-move highlight are never out of sync.
   *
   * Running past the end of a line does NOT stop to show a "line complete"
   * screen — the next line is the information, so we just start it.
   */
  const enterPly = useCallback(
    (
      base: Session,
      ply: number,
      lastMove: { from: string; to: string } | null = null,
      playedFen?: string,
    ): Session => {
      let cur = base
      let at = ply
      let finished = 0

      for (;;) {
        const line = cur.lines[cur.index]
        if (!line) return { ...cur, phase: 'done', wait: null, pending: null, feedback: null }
        if (at < line.plies.length) break
        // the line is over: move the counter, keep the board where it is
        finished += 1
        const nextIndex = cur.index + 1
        if (nextIndex >= cur.lines.length) {
          return {
            ...cur,
            phase: 'done',
            wait: null,
            pending: null,
            feedback: null,
            lastMove: null,
            wrongMove: null,
            hintMove: null,
            linesDone: cur.linesDone + finished,
          }
        }
        cur = { ...cur, index: nextIndex }
        at = 0
        lastMove = null
        playedFen = undefined
      }

      const line = cur.lines[cur.index]
      const p = line.plies[at]
      const card = cardFor(line.openingId, p)
      const common: Session = {
        ...cur,
        ply: at,
        linesDone: cur.linesDone + finished,
        pending: null,
        feedback: null,
        lastMove,
        // the drawn position is always the pre-move fen of the ply we're on,
        // except while a just-played user move is being shown (playedFen)
        boardFen: playedFen ?? p.fen,
        wrongMove: null,
        hintMove: null,
        hinted: false,
      }
      if (p.userMove) {
        return {
          ...common,
          phase: 'question',
          wait: null,
          qStart: Date.now(),
          budget: cur.mode === 'blitz' ? budgetFor(card) : 0,
        }
      }
      return { ...common, phase: 'opponent', wait: 'opponent', budget: 0 }
    },
    [cardFor],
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
   * move is an answer, and only an explicit Next is a departure. Nothing that
   * merely touches the board can grade you or move the session on.
   *
   * question phase
   *   · tap a piece            → selects it, shows legal dots. No grade, no
   *                              feedback, no advance.
   *   · tap/drag onto a legal  → COMMITS: grade it, show feedback, play it.
   *     destination
   *   · tap an illegal square, → cancels. No grade, no feedback, no advance.
   *     deselect, drag back home
   *   · tap an empty square    → nothing at all. It must not grade and must not
   *     with nothing selected     advance (this was the bug: a stray tap used
   *                              to carry the rep forward).
   *
   * feedback phase (right or wrong already on screen)
   *   · the board stays fully interactive — select, see dots, drag pieces
   *     around — but NONE of that grades and NONE of that advances.
   *   · the only ways out are the Next button, Space/Enter, or an explicit tap
   *     on that Next affordance. A board tap is not one of them.
   *   · one grade per answered position: onBoardMove() is a no-op here and the
   *     pending grade is keyed by a per-answer id, so a second path to
   *     recordGrade() finds the id already spent (see recordOnce).
   *
   * opponent phase
   *   · moves are disabled while the other side replies, but nothing is greyed
   *     out or covered: the position just isn't draggable for ~140ms.
   *
   * blitz mode keeps its clock, and the same rule holds on it: the timer can
   * run out (that IS an answer — 'Out of time'), but a stray tap is not one.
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
      let next = enterPly(cur, cur.ply + 1, p ? moveSquares(p.fen, p.san) : null)
      if (cur.feedback?.ok && next.phase === 'opponent') {
        const op = next.lines[next.index]?.plies[next.ply]
        if (op) next = enterPly(next, next.ply + 1, moveSquares(op.fen, op.san))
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
      recordGrade(pending.card, grade, pending.ms)
    },
    [recordGrade],
  )

  /**
   * Leave the feedback state — the ONLY departure from it.
   *
   * There is no auto-advance timer for feedback (see the contract above): the
   * Next button, Space/Enter and a tap on that button all land here. A board tap
   * does not, which is the point.
   */
  const advance = useCallback(() => {
    const cur = sRef.current
    if (cur.phase !== 'feedback') return
    if (cur.pending) recordOnce(cur.pending)
    commit(depart(cur))
  }, [commit, depart, recordOnce])

  /** Explicit grade (grade buttons / 1-4 keys) — records, then moves on. */
  const commitGrade = useCallback(
    (grade: Grade) => {
      const cur = sRef.current
      if (cur.phase !== 'feedback' || !cur.pending) return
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

      const grade: Grade =
        cur.mode === 'blitz'
          ? correct
            ? ms <= budget * 0.5
              ? 4
              : 3
            : 1
          : gradeAnswer(card, correct, ms, false)

      const interval = applyReview(card, grade).intervalDays
      const bookMove = moveSquares(p.fen, p.san)
      const playedMove = played ? moveSquares(p.fen, played) : null

      // blip and piece land in the same frame: one perceived event, no echo
      blip(correct ? 'good' : 'bad')

      commit({
        ...cur,
        phase: 'feedback',
        pending: { card, ms, grade, id: (answerSeq.current += 1) },
        feedback: {
          ok: correct,
          timedOut: played === null,
          hinted: false,
          played,
          expected: p.san,
          grade,
          interval,
        },
        // A right answer lands on the board in the same frame as the keypress,
        // so your piece never sits still waiting for the app to catch up. A
        // miss stays on the pre-move position: the red and green squares show
        // what you tried and what the book plays, with no snap-back later.
        boardFen: correct ? fenAfter(p.fen, played ?? p.san) : p.fen,
        wrongMove: correct ? null : playedMove,
        hintMove: correct ? null : bookMove,
        lastMove: correct ? playedMove : null,
        answers: cur.answers + 1,
        correct: cur.correct + (correct ? 1 : 0),
        streak: correct ? cur.streak + 1 : 0,
        best: Math.max(cur.best, correct ? cur.streak + 1 : cur.streak),
        // No wait on an answer: the feedback stays on screen until the user
        // has read it and presses Next (or Space/Enter). Nothing on the board
        // shortens this — a board tap is not an answer.
        wait: null,
      })
    },
    [blip, cardFor, commit],
  )

  /**
   * A move committed on the board — the only thing that can answer a rep.
   *
   * Question phase: this is the answer, so it grades and shows feedback.
   *
   * Feedback phase: NOTHING. The position has already been answered, so a move
   * there would be a second grade for the same position and a departure nobody
   * asked for. The board is still enabled (you can select, see dots, drag a
   * piece around to read the position), the move just snaps back because the
   * drawn fen never changes. Leaving feedback takes Next or Space/Enter.
   *
   * Selecting a piece, or cancelling a drag, never reaches here at all — the
   * board only reports a move once a piece has actually landed on a legal
   * destination.
   */
  const onBoardMove = useCallback(
    ({ san }: { san: string }) => {
      if (sRef.current.phase !== 'question') return
      answer(san)
    },
    [answer],
  )

  /**
   * Hint: an inline reveal, not a modal. The book move plays out on the board
   * and its note appears beside it.
   *
   * A hint NEVER advances on a timer. Reading the move and its explanation is
   * the entire value of asking, so a clock on it defeats the feature — and 1.4s
   * is not enough to read either. It waits for the user exactly like a wrong
   * answer does: Next, or Space/Enter. Nothing on the board advances it.
   *
   * Asking is studying, not failing: the card is still scheduled (good in
   * guided, hard in blitz) and the streak is left alone.
   */
  const hint = useCallback(() => {
    const cur = sRef.current
    if (cur.phase !== 'question') return
    const line = cur.lines[cur.index]
    const p = line?.plies[cur.ply]
    if (!line || !p) return

    const card = cardFor(line.openingId, p)
    const ms = Math.max(0, Date.now() - cur.qStart)
    const grade: Grade = cur.mode === 'blitz' ? 2 : 3
    const interval = applyReview(card, grade).intervalDays
    const reveal = moveSquares(p.fen, p.san)
    blip('soft')

    commit({
      ...cur,
      phase: 'feedback',
      hinted: true,
      pending: { card, ms, grade, id: (answerSeq.current += 1) },
      feedback: {
        ok: false,
        timedOut: false,
        hinted: true,
        played: null,
        expected: p.san,
        grade,
        interval,
      },
      hintMove: reveal,
      wrongMove: null,
      // the revealed move is also "the last move", so the piece and its
      // highlight are already home when the note appears
      lastMove: reveal,
      // play it out so the position on the board is the one the note explains
      boardFen: fenAfter(p.fen, p.san),
      answers: cur.answers + 1,
      hintsUsed: cur.hintsUsed + 1,
      // no wait: a hint is reading material and it stays until it has been read
      wait: null,
    })
  }, [blip, cardFor, commit])

  const skipLine = useCallback(() => {
    const cur = sRef.current
    if (cur.phase === 'setup' || cur.phase === 'done' || cur.phase === 'empty') return
    // skipping a line is not answering it, so nothing gets graded here
    const nextIndex = cur.index + 1
    if (nextIndex >= cur.lines.length) {
      finish()
      return
    }
    commit(enterPly({ ...cur, index: nextIndex, ply: 0, linesDone: cur.linesDone + 1 }, 0))
  }, [commit, enterPly, finish])

  /* ------------------------------------------------- timer-driven phases */

  // The opponent replies. The move and its highlight land together in one
  // commit, so the board never shows "something is about to happen" first.
  // This is the ONLY timer in the drill. Feedback (right, wrong or hinted) has
  // no wait at all, so there is nothing else to schedule.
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

  // Line complete used to be its own 950ms phase with no information in it.
  // Now finishing a line is just a toast over the next line's first question.
  const [toast, setToast] = useState<{ n: number; last: boolean } | null>(null)
  const shownLines = useRef(s.linesDone)
  useEffect(() => {
    if (s.linesDone <= shownLines.current) return
    shownLines.current = s.linesDone
    setToast({ n: s.linesDone, last: s.phase === 'done' })
    const t = window.setTimeout(() => setToast(null), reduced ? 900 : 1600)
    return () => window.clearTimeout(t)
  }, [s.linesDone, s.phase, reduced])
  useEffect(() => {
    shownLines.current = 0
  }, [s.startedAt])

  /* ------------------------------------------------------- blitz clock */

  const [remain, setRemain] = useState(0)
  useEffect(() => {
    if (s.phase !== 'question' || s.mode !== 'blitz' || s.budget <= 0) return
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
  }, [s.phase, s.qStart, s.budget, s.mode, answer])

  /* -------------------------------------------------------- keyboard */

  const keyActions = useRef({ hint, advance, commitGrade, skipLine, setSpeed })
  keyActions.current = { hint, advance, commitGrade, skipLine, setSpeed }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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

      if (e.key === 'Escape') {
        e.preventDefault()
        navigate(cur.openingId ? `/opening/${cur.openingId}` : '/library')
        return
      }
      if (cur.phase === 'question') {
        if (e.key === 'h' || e.key === 'H') {
          e.preventDefault()
          keyActions.current.hint()
        }
        return
      }
      if (cur.phase === 'feedback') {
        // Space/Enter are the way out of feedback. Nothing is on a timer, so
        // this is the normal path, not an accelerator.
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          keyActions.current.advance()
          return
        }
        // a hint is already graded; no number-key override behind the user's back
        if (['1', '2', '3', '4'].includes(e.key) && !cur.feedback?.hinted) {
          e.preventDefault()
          keyActions.current.commitGrade(Number(e.key) as Grade)
        }
        return
      }
      // Space is "advance" only where advancing is unambiguous. Skipping a
      // line takes a deliberate key so a stray space can't bin a rep.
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
  // The board stays live through feedback too: selecting a piece and dragging
  // are how you read the position. Only a committed move can answer, and a move
  // during feedback is ignored (see onBoardMove), so interactivity here is free
  // of side effects. Only the opponent's beat (and the end of the session)
  // makes it read-only, and even then only for a moment.
  const canPlay = (s.phase === 'question' || s.phase === 'feedback') && !!ply?.userMove
  const hinted = s.phase === 'feedback' && !!s.feedback?.hinted

  /*
   * There is deliberately no tap handler on the board.
   *
   * There used to be one: a tap on an empty square during feedback counted as
   * "I've read it, carry on". It moved the rep forward without the user asking,
   * and it fired on the same gesture people use to look at the position, so the
   * correction vanished mid-thought. Board gestures now only ever mean chess:
   * select, show dots, move a piece. Leaving feedback is the Next button or
   * Space/Enter — an explicit act with an obvious affordance on screen.
   */

  // mobile overflow menu (mode + skip live here below lg)
  const [menuOpen, setMenuOpen] = useState(false)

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
  const budget = s.budget
  const timerPct = budget > 0 ? Math.min(100, (remain / budget) * 100) : 0
  const exit = () => navigate(s.openingId ? `/opening/${s.openingId}` : '/')

  // under-board status, desktop only — on mobile the prompt sits right there.
  // Feedback never carries itself on any more, so nothing here promises a
  // countdown: the caption says what is on the board and nothing more.
  const status =
    s.phase === 'feedback'
      ? hinted
        ? 'Revealed on the board — read it, then press Next'
        : s.hintMove
          ? 'Book move shown in green — press Next when ready'
          : 'Correct — press Next when ready'
      : s.phase === 'opponent'
        ? 'Watch the opponent'
        : ' '

  // red only for a genuine miss; a hint is study, so no flash at all
  const miss = s.phase === 'feedback' && !!s.feedback && !s.feedback.ok && !s.feedback.hinted

  return (
    <div className="flex min-h-dvh flex-col">
      {/* outside-tap catcher for the mobile menu; sits under the header */}
      {menuOpen && (
        <div aria-hidden className="fixed inset-0 z-10 lg:hidden" onClick={() => setMenuOpen(false)} />
      )}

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

            <span className="min-w-0 truncate font-serif text-[15px] font-medium text-ink">
              {opening?.name ?? 'Mixed review'}
            </span>
            <span className="shrink-0 font-serif text-[14px] text-ink-3 tabular-nums">
              {lineNo} of {s.lines.length}
            </span>

            <div className="relative ml-auto flex shrink-0 items-center gap-4">
              {/* desktop: the full cluster */}
              <div className="hidden items-center gap-5 lg:flex">
                <ModeToggle mode={s.mode} onChange={setMode} />
                <SpeedControl speed={speed} onChange={setSpeed} />
                <button
                  type="button"
                  onClick={skipLine}
                  className="flex cursor-pointer items-center gap-1.5 font-sans text-[13px] text-ink-3 underline underline-offset-4 hover:text-ink"
                  title="Skip this line (N)"
                >
                  Skip line
                </button>
              </div>

              {/* mobile: one overflow control */}
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="btn-quiet h-11 w-11 !px-0 !py-0 lg:hidden"
                aria-label="Session options"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <Ellipsis className="size-4" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="animate-pop absolute top-11 right-1 z-20 w-48 rounded-[2px] border border-rule-2 bg-paper-2 p-1 lg:hidden"
                >
                  <p className="label px-2.5 pt-1 pb-0.5">Speed</p>
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      role="menuitemradio"
                      aria-checked={speed === sp}
                      onClick={() => {
                        setMenuOpen(false)
                        setSpeed(sp)
                      }}
                      className={`flex min-h-11 w-full cursor-pointer items-center gap-2 px-2.5 text-left font-sans text-[13px] hover:bg-paper-3 ${
                        speed === sp ? 'text-forest' : 'text-ink-2'
                      }`}
                    >
                      <span className="flex-1">{SPEED_META[sp].label}</span>
                      {speed === sp && <Check className="size-3.5" />}
                    </button>
                  ))}
                  <div className="my-1 h-px bg-rule" />
                  <p className="label px-2.5 pt-1 pb-0.5">Mode</p>
                  {(['guided', 'blitz'] as Mode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="menuitemradio"
                      aria-checked={s.mode === m}
                      onClick={() => {
                        setMenuOpen(false)
                        if (m !== s.mode) setMode(m)
                      }}
                      className={`flex min-h-11 w-full cursor-pointer items-center gap-2 px-2.5 text-left font-sans text-[13px] hover:bg-paper-3 ${
                        s.mode === m ? 'text-forest' : 'text-ink-2'
                      }`}
                    >
                      <span className="flex-1">{m === 'guided' ? 'Guided' : 'Blitz'}</span>
                      {s.mode === m && <Check className="size-3.5" />}
                    </button>
                  ))}
                  <div className="my-1 h-px bg-rule" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      skipLine()
                    }}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-2.5 text-left font-sans text-[13px] text-ink-2 hover:bg-paper-3 hover:text-ink"
                  >
                    Skip line
                  </button>
                </div>
              )}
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
          <div className="mx-auto w-full max-w-[min(100%,62vh,560px)]">
            <div className="board-frame">
              <Board
                fen={s.boardFen}
                orientation={opening?.side ?? 'white'}
                onMove={onBoardMove}
                enabled={canPlay}
                lastMove={s.lastMove}
                wrongMove={s.wrongMove}
                hintMove={s.hintMove}
                shake={!reduced && !!s.wrongMove}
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

            {/* line map: one rule per ply, played ones in forest */}
            {line && (
              <div className="mt-2.5 flex w-full items-center gap-[3px]">
                {line.plies.map((p, i) => (
                  <span
                    key={`${line.sig}-${i}`}
                    title={`${Math.floor(i / 2) + 1}${i % 2 === 0 ? '.' : '...'}${p.san}${p.userMove ? ' (you)' : ''}`}
                    className={`h-[2px] flex-1 transition-colors ${
                      i === s.ply
                        ? 'bg-forest'
                        : i < s.ply
                          ? 'bg-forest/40'
                          : p.userMove
                            ? 'bg-rule-2'
                            : 'bg-rule'
                    }`}
                  />
                ))}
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
          <PromptCard
            phase={s.phase}
            mode={s.mode}
            feedback={s.feedback}
            pending={s.pending}
            openingId={line?.openingId ?? ''}
            plyIndex={s.ply}
            onGrade={commitGrade}
            onNext={advance}
            onHint={hint}
          />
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
            <kbd className="kbd">Space</kbd> next
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">1</kbd>
            <kbd className="kbd">4</kbd> grade
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">N</kbd> skip
          </span>
          <span className="flex items-center gap-1">
            <kbd className="kbd">Esc</kbd> exit
          </span>
        </div>
      </div>

      {/* line complete toast — purely decorative, the next line already started */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
          <div
            className={`${reduced ? '' : 'animate-pop'} flex items-center gap-2 rounded-[2px] border border-moss/40 bg-paper-2 px-4 py-2 font-sans text-[12px] font-medium text-moss`}
          >
            <Check className="size-3.5" /> {toast.last ? 'That was the last line' : `Line ${toast.n} done`}
          </div>
        </div>
      )}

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

/** Underlined text toggle: active is forest with a 2px rule, the rest are plain ink-3. */
const TextToggle = ({
  active,
  onClick,
  children,
  label,
  title,
}: {
  active: boolean
  onClick: () => void
  children: string
  label?: string
  title?: string
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    aria-label={label}
    title={title}
    className={`cursor-pointer border-b-2 py-0.5 font-sans text-[13px] ${
      active ? 'border-forest text-forest' : 'border-transparent text-ink-3 hover:text-ink'
    }`}
  >
    {children}
  </button>
)

const ModeToggle = ({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) => (
  <div className="flex items-center gap-3" role="group" aria-label="Drill mode">
    {(['guided', 'blitz'] as Mode[]).map((m) => (
      <TextToggle key={m} active={mode === m} onClick={() => onChange(m)}>
        {m === 'guided' ? 'Guided' : 'Blitz'}
      </TextToggle>
    ))}
  </div>
)

const SpeedControl = ({ speed, onChange }: { speed: Speed; onChange: (s: Speed) => void }) => (
  <div className="flex items-center gap-3" role="group" aria-label="Drill speed">
    {SPEEDS.map((sp) => (
      <TextToggle
        key={sp}
        active={speed === sp}
        onClick={() => onChange(sp)}
        label={`${SPEED_META[sp].label} pace`}
        title={SPEED_META[sp].hint}
      >
        {SPEED_META[sp].label}
      </TextToggle>
    ))}
  </div>
)

/**
 * The one slot under (mobile) or beside (lg) the board. Every phase renders
 * here, so feedback replaces the prompt in place and the board never moves.
 * The reason for the move (MoveTheory) lives inside the feedback block, so it
 * adds no wait and no timer: it is just more text in the same panel.
 */
const PromptCard = ({
  phase,
  mode,
  feedback,
  pending,
  openingId,
  plyIndex,
  onGrade,
  onNext,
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
  onGrade: (g: Grade) => void
  onNext: () => void
  onHint: () => void
}) => {
  const card = pending?.card

  if (phase === 'question') {
    return (
      <section className="border-t-2 border-forest pt-3">
        <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">Your move</h2>
        <p className="mt-0.5 font-serif text-[14px] leading-normal text-ink-3">
          {mode === 'blitz'
            ? 'Beat the clock: tap or drag the book move.'
            : 'Tap or drag the book move.'}
        </p>
        <button type="button" onClick={onHint} className="btn-ghost mt-3 min-h-11 w-full">
          Show me this move
          <span className="kbd hidden sm:inline-flex">H</span>
        </button>
        {mode === 'guided' && (
          <p className="diagram-caption mt-1.5">Stuck? Hints are free. They just show you the move.</p>
        )}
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
        <p className="diagram-caption mt-1">Watch the move, then it&apos;s your turn again.</p>
      </section>
    )
  }

  const expected = feedback.expected

  /*
   * The Next affordance, shared by every feedback path.
   *
   * Feedback is always waiting for a person now, so "what do I do next" has to
   * be visible rather than guessed. It sits directly under the verdict — not at
   * the bottom of the panel — because on a short phone the explanation runs
   * past the fold, and a primary action you have to scroll to find makes a
   * waiting drill look frozen. It names the key that also works, and it is the
   * only thing on the screen that leaves the position: nothing else advances,
   * no board tap and no timer. `data-next` is one stable hook for tests and
   * assistive tech.
   */
  const nextButton = (label: string) => (
    <div className="mt-3">
      <button
        type="button"
        data-next=""
        onClick={onNext}
        className="btn-primary min-h-11 w-full"
      >
        {label}
        <span className="kbd !border-paper/40 !bg-transparent !text-paper/90">Space</span>
      </button>
      <p className="diagram-caption mt-1.5">
        The board stays live: tap a piece to look around. Nothing moves on until you do.
      </p>
    </div>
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
        <p className="diagram-caption mt-0.5">The book move, played out so you can see it.</p>

        {nextButton('Got it — next move')}

        <div className="mt-3 border-t-2 border-rule pt-3">
          <MoveTheory openingId={openingId} ply={plyIndex} san={expected} />
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 font-sans text-[12px] text-ink-3">
          <span className="truncate">
            Graded <span className="font-medium text-ink-2">{GRADE_LABEL[feedback.grade].toLowerCase()}</span>. Back in{' '}
            {shortInterval(feedback.interval)}
          </span>
          <span className="shrink-0 text-ink-4">take your time</span>
        </div>
      </section>
    )
  }

  const ok = feedback.ok
  return (
    // The verdict STAYS until the user leaves it: nobody is asked to read a
    // correction against a timer. Next or Space/Enter is what moves on; the
    // board does not, because a tap there is how you study the position.
    <section className={`animate-pop border-t-2 pt-3 ${ok ? 'border-moss' : 'border-clay'}`}>
      <p className={`font-serif text-[20px] leading-[1.25] font-[550] ${ok ? 'text-moss' : 'text-clay'}`}>
        {ok ? 'Correct' : feedback.timedOut ? 'Out of time' : 'Not the book move'}
      </p>
      <p className="mt-0.5 font-serif text-[14px] leading-normal text-ink-3">
        {ok ? (
          <>
            You played <span className="notation font-semibold text-ink">{feedback.played}</span>.
          </>
        ) : (
          <>
            The book plays <span className="notation font-semibold text-ink">{expected}</span>.
            {feedback.played && feedback.played !== expected && (
              <>
                {' '}
                You played <span className="notation font-semibold text-clay">{feedback.played}</span>.
              </>
            )}
          </>
        )}
      </p>

      {nextButton('Next move')}

      <div className="mt-3 border-t-2 border-rule pt-3">
        <MoveTheory openingId={openingId} ply={plyIndex} san={expected} />
      </div>

      <div className="mt-3">
        {mode === 'guided' && card ? (
          <>
            <p className="label mb-2">Grade it yourself</p>
            <div className="grid grid-cols-4 gap-1.5 [&>button]:min-h-11 lg:grid-cols-2">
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
          </>
        ) : (
          <div className="flex items-center justify-between gap-2 font-sans text-[12px] text-ink-3">
            <span>
              Graded <span className="font-medium text-ink-2">{GRADE_LABEL[feedback.grade].toLowerCase()}</span>. Next in{' '}
              <span className="text-ink-2">{shortInterval(feedback.interval)}</span>
            </span>
            <span className="text-ink-4">yours to turn</span>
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
