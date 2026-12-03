// The home page, set as the front page of a chess bulletin: a diagram, the
// name of the opening it belongs to, one sentence saying why this one, and the
// action the page exists for — open the opening, read it, then drill it.
//
// The primary action is deliberately *not* the drill. A card is a question about
// a position, and a position means nothing until the plan behind it has been
// read once; landing someone in a timed queue the first time they meet an
// opening teaches them to guess. So the button opens the study page, and the
// drill sits underneath it as the secondary, for people who already know the
// line.
//
// Everything else (due today, what you're working on, where you're losing
// games, how you're doing) sits below the fold, subordinate.
//
// What to train comes from /api/stats/suggestion: where you left off, the
// starred queue, the biggest queue, a gap your own games revealed, or a
// starter. If the API is unreachable (not signed in yet, server down) the same
// decision is made locally from the store's cards, so the board is never blank
// and never an error state.
//
// A brand-new visitor still gets the three-step printed instruction sheet in
// place of the bulletin (what a card is / how a rep works / pick a first
// opening), gated on "has this person answered anything yet" plus the
// `opening-lab:onboarded:v1` flag. Nothing about that logic changed.
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Chess } from 'chess.js'
import { useApp } from '../App'
import { OPENINGS, cardsForOpening, getOpening, getTree } from '../lib/store'
import { DAY, humanInterval, isMature } from '../lib/srs'
import { api } from '../lib/api'
import { matchAllGames, record, type MatchedGame } from '../lib/match'
import { useAuth } from '../lib/auth-context'
import type { CardState, GameRecord, Opening, RepStats } from '../lib/types'
import type { StreakDay, StreakSnapshot, TrainingSuggestion } from '../lib/auth-types'
import { Board } from '../components/Board'
import { BoardPreview, positionFor } from '../components/BoardPreview'
import { EmptyState, Progress, Spinner } from '../components/ui'

type StatsResponse = RepStats & {
  covered: number
  longestStreak?: number
  streakAtRisk?: boolean
  todayCount?: number
  goal?: number
  goalMet?: boolean
}

/** Days of practice in the grid. Thirty, one per column. */
const GRID_DAYS = 30

interface DayPoint {
  key: string
  label: string
  reviews: number
  correct: number
}

const LS_ONBOARDED = 'opening-lab:onboarded:v1'
const START_FEN = new Chess().fen()

/** Best guess at "has this person ever done a rep?" — belt and braces. */
const readOnboarded = (): boolean => {
  try {
    return localStorage.getItem(LS_ONBOARDED) === 'true'
  } catch {
    return false
  }
}

const markOnboarded = () => {
  try {
    localStorage.setItem(LS_ONBOARDED, 'true')
  } catch {
    /* private mode — the reps>0 check still covers us next time */
  }
}

/** Openings that suit someone who has never drilled before. */
const STARTER_IDS = ['italian-game', 'london-system', 'caro-kann']

const pickStarters = (): Opening[] => {
  const out: Opening[] = []
  for (const id of STARTER_IDS) {
    const found = OPENINGS.find((o) => o.id === id)
    if (found) out.push(found)
  }
  // Library may have been edited — top up with whatever else is beginner-level.
  for (const o of OPENINGS) {
    if (out.length >= 3) break
    if (o.difficulty !== 1) continue
    if (out.some((s) => s.id === o.id)) continue
    out.push(o)
  }
  return out.slice(0, 3)
}

const pad = (n: number) => String(n).padStart(2, '0')

const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** 14 zero-filled days of review activity, newest last. */
const buildSeries = (
  history: { date: string; reviews: number; correct: number }[] | undefined,
  cards: CardState[],
  days = 14,
): DayPoint[] => {
  const out: DayPoint[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() - i)
    const key = dayKey(d)
    const fromServer = history?.find((h) => h.date === key)
    let reviews = fromServer?.reviews ?? 0
    let correct = fromServer?.correct ?? 0
    if (!fromServer) {
      for (const c of cards) {
        if (!c.lastReviewedAt) continue
        if (dayKey(new Date(c.lastReviewedAt)) !== key) continue
        reviews += 1
        if ((c.lastGrade ?? 0) >= 2) correct += 1
      }
    }
    out.push({ key, label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), reviews, correct })
  }
  return out
}

const sideWord = (side: 'white' | 'black') => (side === 'white' ? 'White' : 'Black')

const dueLabel = (due: number, total: number) => (due > 0 ? `${due} due` : total ? 'all clear' : 'new')

/* ------------------------------------------------------------- the diagram */

interface HeroPosition {
  fen: string
  lastMove: { from: string; to: string } | null
  path: string[]
}

/**
 * Walk the opening's main line to the position just after the opening moves
 * (six plies as White, five as Black, so the side to move is the side you
 * play). Every move is replayed through chess.js, so the FEN is guaranteed to
 * be legal; anything that throws leaves us on the last good position.
 */
function heroPosition(opening: Opening | undefined): HeroPosition {
  if (!opening) return { fen: START_FEN, lastMove: null, path: [] }
  const tree = getTree(opening)
  const target = opening.side === 'white' ? 6 : 5
  const sans: string[] = []
  let node = tree.root
  while (sans.length < target && node.children.size > 0) {
    const next = node.children.values().next().value
    if (!next) break
    sans.push(next.san)
    node = next
  }

  const chess = new Chess()
  const applied: string[] = []
  let lastMove: { from: string; to: string } | null = null
  for (const san of sans) {
    try {
      const played = chess.move(san)
      lastMove = { from: played.from, to: played.to }
      applied.push(played.san)
    } catch {
      break
    }
  }
  return { fen: chess.fen(), lastMove, path: applied }
}

/** "White to move after 3.Bc4" — the caption a book prints under a diagram. */
function diagramCaption(position: HeroPosition): string {
  if (position.path.length === 0) return 'The starting position.'
  const turn = position.fen.split(' ')[1] === 'w' ? 'White' : 'Black'
  const ply = position.path.length - 1
  const dots = ply % 2 === 0 ? '.' : '…'
  return `${turn} to move after ${Math.floor(ply / 2) + 1}${dots}${position.path[ply]}`
}

/* --------------------------------------------------------- what to train */

/**
 * The same decision the server makes, made from the cards we already have.
 *
 * `starred` is the practice queue, in the order the reader built it. It ranks
 * first, above both the biggest queue and the line last trained, for the same
 * reason it does server-side: an opening someone pinned is one they have
 * already chosen. A starred opening with nothing due does not qualify — the
 * queue decides *which* due opening wins, it does not invent work.
 *
 * Server first, this second: the order of the two must agree, or the bulletin
 * changes its mind the moment the network blinks.
 */
function localSuggestion(cards: CardState[], starred: string[] = []): TrainingSuggestion {
  const now = Date.now()
  const per = new Map<string, { due: number; last: number }>()
  for (const c of cards) {
    const cur = per.get(c.openingId) ?? { due: 0, last: 0 }
    if (c.dueAt <= now) cur.due += 1
    if (c.lastReviewedAt) cur.last = Math.max(cur.last, c.lastReviewedAt)
    per.set(c.openingId, cur)
  }

  // Most due *within* the queue, then alphabetical — the server's tie-break.
  // Queue order would answer a different question ("what did I star first?").
  const pinned = [...starred]
    .map((id) => ({ id, due: per.get(id)?.due ?? 0 }))
    .filter((c) => c.due > 0)
    .sort((a, b) => b.due - a.due || a.id.localeCompare(b.id))[0]
  if (pinned) {
    return {
      openingId: pinned.id,
      reason: 'starred',
      why: `You starred this one, and ${pinned.due} position${pinned.due === 1 ? ' is' : 's are'} due here.`,
      lastTrainedAt: per.get(pinned.id)?.last || null,
      dueCount: pinned.due,
    }
  }

  const ranked = [...per.entries()].sort((a, b) => b[1].due - a[1].due)
  const top = ranked.find(([, v]) => v.due > 0)
  const fallbackId = OPENINGS[0]?.id ?? ''
  if (top) {
    return {
      openingId: top[0],
      reason: 'most-due',
      why: `${top[1].due} position${top[1].due === 1 ? ' is' : 's are'} waiting here, more than in any other opening.`,
      lastTrainedAt: top[1].last || null,
      dueCount: top[1].due,
    }
  }

  // Nothing due anywhere: keep the last line warm, exactly like the server's
  // step 5. The task asked for the drill/last-trained marker to survive the
  // primary button moving to the study page; this is where it falls back to.
  const trained = [...per.entries()]
    .filter(([, v]) => v.last > 0)
    .sort((a, b) => b[1].last - a[1].last)[0]
  if (trained) {
    return {
      openingId: trained[0],
      reason: 'last-trained',
      why: 'Nothing is due right now, so this is the line you were working on. A short re-drill keeps it sharp.',
      lastTrainedAt: trained[1].last,
      dueCount: 0,
    }
  }

  const starter = OPENINGS.find((o) => o.difficulty === 1) ?? OPENINGS[0]
  return {
    openingId: starter?.id ?? fallbackId,
    reason: 'starter',
    why: 'Nothing is scheduled yet. This one is forgiving and gives you an obvious plan in every game.',
    lastTrainedAt: null,
    dueCount: 0,
  }
}

/**
 * The home page only wants to know whether there is a session, so it can skip
 * API calls that would 401 a signed-out visitor. If the shell has not mounted
 * an AuthProvider yet (a page rendered in isolation), treat it as signed out
 * rather than taking the whole page down.
 */
function useSession() {
  try {
    const { user, loading } = useAuth()
    return { user, loading }
  } catch {
    return { user: null, loading: false }
  }
}

const REASON_LABEL: Record<TrainingSuggestion['reason'], string> = {
  'last-trained': 'Where you left off',
  'weakest-from-games': 'The gap in your games',
  'most-due': 'The longest queue',
  starred: 'From your queue',
  starter: 'Something new',
}

/** One opening in your own games that you have no prep for. */
interface LossRow {
  opening: Opening
  /** position where you left your repertoire, or the opening's first position */
  fen: string
  /** the move you actually played there, when the game left the book */
  playedSan: string | null
  wins: number
  losses: number
  draws: number
  total: number
}

/** What the games say, and why there may be nothing to show. */
interface LossDigest {
  rows: LossRow[]
  deviations: number
}

/* -------------------------------------------------------------------- page */

export default function Dashboard() {
  const { cards, dueCount, ready, settings, error } = useApp()
  const { user, loading: authLoading } = useSession()
  const navigate = useNavigate()

  const [stats, setStats] = useState<StatsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState<string | null>(null)
  const [serverSuggestion, setServerSuggestion] = useState<TrainingSuggestion | null>(null)
  const [suggestionOffline, setSuggestionOffline] = useState(false)
  // The imported games themselves, not just a count: the losses section needs
  // every game to ask matchAllGames where each one left the book. One fetch
  // serves both the import prompt and that section.
  const [games, setGames] = useState<GameRecord[] | null>(null)
  const [gamesFailed, setGamesFailed] = useState(false)
  // The practice queue, in the order the reader starred it. Held here rather
  // than in the store because only this page and the library read it, and the
  // library fetches its own copy on mount.
  const [starredIds, setStarredIds] = useState<string[]>([])
  // The streak block has its own source: /stats/streak is cheap and it is the
  // one thing on this page worth re-reading after a session.
  const [streakData, setStreakData] = useState<StreakSnapshot | null>(null)

  // ---- first-run onboarding state (never persisted except the flag below)
  const [flag, setFlag] = useState(readOnboarded)
  const [introStep, setIntroStep] = useState(0)
  const [reopened, setReopened] = useState(false)

  const local = useMemo(() => localSuggestion(cards, starredIds), [cards, starredIds])
  const suggestion = serverSuggestion ?? local

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      // Signed out: the figures are all derived locally instead of asked for.
      setStats(null)
      setApiError(null)
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    api
      .getStats()
      .then((s) => {
        if (!alive) return
        setStats(s)
        setApiError(null)
      })
      .catch((e: unknown) => {
        if (!alive) return
        setStats(null)
        setApiError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [authLoading, user, ready])

  // The streak, on its own cheap endpoint.
  useEffect(() => {
    if (authLoading || !user) {
      setStreakData(null)
      return
    }
    let alive = true
    api
      .getStreak()
      .then((s) => {
        if (alive) setStreakData(s)
      })
      .catch(() => {
        /* the page still renders from /stats and local cards */
      })
    return () => {
      alive = false
    }
  }, [authLoading, user, ready])

  // What to train. Signed out, there is nothing to ask the server for: the
  // local computation already answered the question.
  useEffect(() => {
    if (authLoading || !user) return
    let alive = true
    api
      .getSuggestion()
      .then((s) => {
        if (!alive || !s || !s.openingId) return
        setServerSuggestion(s)
        setSuggestionOffline(false)
      })
      .catch(() => {
        if (alive) setSuggestionOffline(true)
      })
    return () => {
      alive = false
    }
  }, [authLoading, user])

  // The queue. Signed out there is nothing to ask for, and an empty list is the
  // honest answer: the invitation in its place says how to fill it.
  useEffect(() => {
    if (authLoading || !user) {
      setStarredIds([])
      return
    }
    let alive = true
    api
      .getStarred()
      .then((res) => {
        if (alive) setStarredIds(res.openingIds)
      })
      .catch(() => {
        /* the queue section simply does not render; the hero still works */
      })
    return () => {
      alive = false
    }
  }, [authLoading, user, ready])

  // Your games. One read, 200 rows: the material for the losses section below,
  // where each one is matched against the repertoire to find where you leave the
  // book. If it fails we hide that section rather than print an error on the
  // front page.
  useEffect(() => {
    if (authLoading || !user) {
      setGames(null)
      setGamesFailed(false)
      return
    }
    let alive = true
    api
      .getGames(200)
      .then((g) => {
        if (!alive) return
        setGames(g)
        setGamesFailed(false)
      })
      .catch(() => {
        if (!alive) return
        setGames(null)
        setGamesFailed(true)
      })
    return () => {
      alive = false
    }
  }, [authLoading, user, ready])

  // d -> drill, l -> library. Ignore while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      ) {
        return
      }
      if (e.key === 'd') {
        e.preventDefault()
        navigate('/drill')
      } else if (e.key === 'l') {
        e.preventDefault()
        navigate('/library')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  const opening = useMemo(
    () => getOpening(suggestion.openingId) ?? OPENINGS[0],
    [suggestion.openingId],
  )
  const position = useMemo(() => heroPosition(opening), [opening])

  const perOpening = useMemo(() => {
    const now = Date.now()
    return OPENINGS.map((o) => {
      const list = cardsForOpening(cards, o.id)
      const mature = list.filter(isMature).length
      return {
        opening: o,
        total: list.length,
        due: list.filter((c) => c.dueAt <= now).length,
        mastery: list.length ? Math.round((mature / list.length) * 100) : 0,
        last: Math.max(0, ...list.map((c) => c.lastReviewedAt ?? 0)),
      }
    })
  }, [cards])

  // The queue in front of you, taken from the same source as `why` so the two
  // lines cannot contradict each other.
  const heroQueue = useMemo(() => {
    if (serverSuggestion) return serverSuggestion.dueCount
    return perOpening.find((x) => x.opening.id === opening?.id)?.due ?? 0
  }, [serverSuggestion, perOpening, opening?.id])

  const dueOpenings = useMemo(
    () => perOpening.filter((x) => x.due > 0).sort((a, b) => b.due - a.due),
    [perOpening],
  )

  // "Continue learning": what you touched most recently, then the weakest.
  const continueList = useMemo(
    () =>
      perOpening
        .filter((x) => x.opening.id !== opening?.id)
        .sort((a, b) => b.last - a.last || a.mastery - b.mastery)
        .slice(0, 4),
    [perOpening, opening?.id],
  )

  /**
   * One FEN per opening, computed once. The continue-learning rows and the
   * queue rows both read from this map, so no board re-replays a line while
   * the list is filtered or re-sorted.
   */
  const previews = useMemo(() => {
    const map = new Map<string, string>()
    const want = new Set<string>([...continueList.map((x) => x.opening.id), ...starredIds])
    for (const row of perOpening) {
      if (!want.has(row.opening.id)) continue
      map.set(row.opening.id, positionFor(row.opening))
    }
    return map
  }, [continueList, starredIds, perOpening])

  /**
   * Where you are losing games.
   *
   * The join is matchAllGames over your own imports, grouped per opening, and
   * then filtered to the openings you have *no prep* for — no card in the
   * repertoire has ever been answered. Those are the ones actually costing
   * games, and they are also the ones where a diagram is worth more than a
   * number, so each row carries the position where you left the book.
   */
  const losses = useMemo<LossDigest>(() => {
    if (!games || games.length === 0) return { rows: [], deviations: 0 }
    const { matched } = matchAllGames(games)
    const byOpening = new Map<string, MatchedGame[]>()
    for (const m of matched) {
      const list = byOpening.get(m.opening.id)
      if (list) list.push(m)
      else byOpening.set(m.opening.id, [m])
    }
    const prepared = new Set(
      cards.filter((c) => c.reps > 0).map((c) => c.openingId),
    )
    const rows: LossRow[] = []
    for (const [id, list] of byOpening) {
      const o = getOpening(id)
      if (!o || prepared.has(id)) continue
      const tally = record(list)
      if (tally.losses === 0) continue
      // The most recent game where you actually left the book: that position,
      // not the start of the opening, is the one worth looking at.
      const left = list
        .filter((m) => m.deviation)
        .sort((a, b) => b.game.playedAt - a.game.playedAt)[0]
      rows.push({
        opening: o,
        fen: left?.deviation?.fen ?? positionFor(o),
        playedSan: left?.deviation?.playedSan ?? null,
        wins: tally.wins,
        losses: tally.losses,
        draws: tally.draws,
        total: tally.total,
      })
    }
    return {
      rows: rows
        .sort(
          (a, b) =>
            b.losses - b.wins - (a.losses - a.wins) || b.losses - a.losses || b.total - a.total,
        )
        .slice(0, 4),
      /** games whose move at the divergence was not in your repertoire */
      deviations: matched.filter((m) => m.deviation).length,
    }
  }, [games, cards])

  const series = useMemo(() => buildSeries(stats?.history, cards), [stats, cards])
  const maxReviews = useMemo(() => Math.max(0, ...series.map((d) => d.reviews)), [series])

  const reviewedToday = useMemo(() => {
    const today = dayKey(new Date())
    return cards.filter((c) => c.lastReviewedAt && dayKey(new Date(c.lastReviewedAt)) === today).length
  }, [cards])

  const accuracy7d = useMemo(() => {
    if (stats) return stats.accuracy7d
    const graded = cards.filter((c) => c.lastReviewedAt && c.lastGrade !== null)
    if (!graded.length) return null
    return Math.round((graded.filter((c) => (c.lastGrade ?? 0) >= 2).length / graded.length) * 100)
  }, [stats, cards])

  const nextDue = useMemo(() => {
    const now = Date.now()
    const upcoming = cards.map((c) => c.dueAt).filter((t) => t > now)
    if (!upcoming.length) return null
    return Math.min(...upcoming)
  }, [cards])

  const neverReviewed = useMemo(() => {
    const localReps = cards.some((c) => c.lastReviewedAt !== null)
    if (localReps) return false
    if (stats) return stats.history.every((h) => h.reviews === 0)
    return !loading
  }, [cards, stats, loading])

  // /stats/streak wins when it has arrived; /stats is the fallback, and an
  // offline page falls back to "nothing recorded" rather than a fake figure.
  const streak = streakData?.streak ?? stats?.streak ?? 0
  const longestStreak = streakData?.longestStreak ?? stats?.longestStreak ?? 0
  const todayCount = streakData?.todayCount ?? stats?.todayCount ?? reviewedToday
  const dailyGoal = streakData?.goal ?? stats?.goal ?? 20
  const goalMet = streakData?.goalMet ?? stats?.goalMet ?? todayCount >= dailyGoal
  const streakAtRisk = streakData?.streakAtRisk ?? stats?.streakAtRisk ?? false
  const grid: StreakDay[] = useMemo(() => {
    if (streakData) return streakData.history.slice(-GRID_DAYS)
    // Before the endpoint answers, build the same shape from /stats history so
    // the grid is never a hole in the page.
    return (stats?.history ?? []).slice(-GRID_DAYS).map((h) => ({
      date: h.date,
      reviews: h.reviews,
      correct: h.correct,
      goal: dailyGoal,
      goalMet: h.reviews >= dailyGoal,
    }))
  }, [streakData, stats, dailyGoal])

  // ---- onboarding gating ---------------------------------------------------
  const hasReps = useMemo(() => cards.some((c) => c.reps > 0), [cards])
  // Genuine first run: nothing answered, no flag, and the store has settled.
  const firstRun = ready && !hasReps && !flag
  const showIntro = reopened || firstRun
  // Nothing local, waiting on the server: neither the bulletin nor the intro is
  // right yet, so hold the slot instead of flashing the wrong one.
  const settling = !ready && !hasReps && !flag && !reopened
  const starters = useMemo(() => pickStarters(), [])

  const finishIntro = () => {
    markOnboarded()
    setFlag(true)
    setReopened(false)
    setIntroStep(0)
  }

  const openIntro = () => {
    setIntroStep(0)
    setReopened(true)
  }

  /**
   * Remember the pick. This is the only writer of `training_state`, which
   * /api/stats/suggestion reads back as `last-trained` — the "where you left off"
   * line, and the reason an opening you were mid-way through keeps its place.
   *
   * It fires on the *study* page too, not only on the drill. Reading an opening
   * you have already started is resuming it; the marker is "this is what I am
   * working on", not "I answered a card". Reviews are what record practice.
   */
  const remember = (openingId: string) => {
    void api.recordTraining({ openingId, mode: 'guided' }).catch(() => {
      /* fire and forget: both pages work without the marker */
    })
  }

  /** The primary action: read about the opening before drilling it. */
  const open = (openingId: string) => {
    remember(openingId)
    navigate(`/opening/${openingId}`)
  }

  /** The secondary action: straight into the queue. */
  const drill = (openingId: string) => {
    remember(openingId)
    navigate(`/drill/${openingId}`)
  }

  if (OPENINGS.length === 0) {
    return (
      <div className="max-w-2xl pt-2">
        <EmptyState
          title="The opening library is still loading"
          body="No repertoires were found. Refresh in a second, or head to the library to see what's there."
          action={
            <Link to="/library" className="btn-ghost">
              Open the library
            </Link>
          }
        />
      </div>
    )
  }

  const lede =
    dueCount > 0
      ? `${dueCount} position${dueCount === 1 ? ' is' : 's are'} due across ${dueOpenings.length} opening${
          dueOpenings.length === 1 ? '' : 's'
        }. About four minutes.`
      : nextDue
        ? `Nothing is due. Next card comes back in ${humanInterval((nextDue - Date.now()) / DAY)}.`
        : 'Nothing is due, and nothing is scheduled. Study a new opening or import games to find gaps.'

  return (
    <div className="flex flex-col gap-10">
      {settling ? (
        <section className="flex min-h-[220px] items-center gap-2 font-serif text-[14px] text-ink-3">
          <Spinner /> Getting things ready…
        </section>
      ) : showIntro ? (
        <Onboarding
          step={introStep}
          onStep={setIntroStep}
          starters={starters}
          dueCount={dueCount}
          dismissLabel={reopened && !firstRun ? 'Close' : 'Skip'}
          onFinish={finishIntro}
        />
      ) : (
        <>
          {/* --------------------------------------- the bulletin front page */}
          <section
            aria-label="The opening to train next"
            className="grid gap-5 md:grid-cols-[minmax(0,460px)_minmax(0,1fr)] md:items-start md:gap-10"
          >
            <div className="mx-auto w-full max-w-[min(100%,360px)] min-w-0 md:max-w-none">
              <Board
                fen={position.fen}
                orientation={opening.side}
                enabled={false}
                lastMove={position.lastMove}
                showCoordinates={settings.showCoordinates}
                size="lg"
              />
              <p className="diagram-caption mt-2">{diagramCaption(position)}</p>
            </div>

            <div className="flex min-w-0 flex-col gap-3 md:border-l md:border-rule md:pl-10">
              {/* The compact streak marker, in the header where it is always
                  visible without scrolling. One short phrase, no badge. */}
              {user && (
                <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 font-sans text-[11.5px] text-ink-3">
                  <span className="tabular-nums">
                    <span className={streak > 0 ? 'text-forest' : 'text-ink-3'}>■</span>{' '}
                    {streak > 0 ? `${streak} day${streak === 1 ? '' : 's'} running` : 'No run yet'}
                  </span>
                  <span aria-hidden="true" className="text-rule-2">
                    |
                  </span>
                  <span className="tabular-nums">
                    {todayCount}/{dailyGoal} today
                  </span>
                  {goalMet && <span className="text-moss italic">goal met</span>}
                  {!goalMet && streakAtRisk && todayCount === 0 && (
                    <span className="text-forest italic">not yet today</span>
                  )}
                </p>
              )}

              <p className="font-serif text-[13px] leading-snug text-ink-3 italic">
                {REASON_LABEL[suggestion.reason] ?? REASON_LABEL.starter}
              </p>

              <div className="min-w-0">
                <h1 className="font-serif text-[30px] leading-[1.05] text-balance text-ink md:text-[40px]">
                  {opening.name}
                </h1>
                <p className="diagram-caption mt-1.5">
                  {opening.eco}, you play {sideWord(opening.side)}. {opening.character}.
                </p>
              </div>

              <p className="prose font-serif text-[16px] leading-[1.6] text-ink-2 md:text-[17px]">
                {suggestion.why}
              </p>

              {/* One primary action, then a clearly subordinate second one.
                  The pair is a small ruled block, not two buttons of equal
                  weight: the study page is the recommendation, the drill is a
                  shortcut for people who already know this line. */}
              <div className="mt-1 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => open(opening.id)}
                  className="btn-primary w-full !min-h-14 px-6 font-sans !text-[15px] md:w-auto md:self-start md:!min-h-12 md:px-9"
                >
                  Read up and drill
                </button>
                <p className="diagram-caption">
                  {heroQueue > 0
                    ? `The plan, the main line, then ${heroQueue} position${heroQueue === 1 ? '' : 's'} waiting in this opening.`
                    : 'The plan and the main line. Nothing due here, but a re-drill keeps it sharp.'}
                </p>
                <button
                  type="button"
                  onClick={() => drill(opening.id)}
                  data-drill-for={opening.id}
                  className="mt-0.5 cursor-pointer self-start font-sans text-[12.5px] text-ink-2 underline underline-offset-2 hover:text-forest"
                >
                  Skip the notes, drill {opening.name} now
                </button>
              </div>

              <p className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 font-sans text-[12px]">
                <Link
                  to={`/opening/${opening.id}`}
                  className="text-ink-3 underline underline-offset-2 hover:text-ink"
                >
                  What this opening is
                </Link>
                <Link to="/library" className="text-ink-3 underline underline-offset-2 hover:text-ink">
                  All openings
                </Link>
                {suggestionOffline && (
                  <span className="text-ink-4 italic">
                    Chosen from what is stored on this device.
                  </span>
                )}
              </p>
            </div>
          </section>

          {error && (
            <p className="border-l-2 border-clay pl-3 font-serif text-[14px] break-words text-clay">
              {error}
            </p>
          )}

          {/* ------------------------------------------------- today's due */}
          <section className="border-t border-rule-2 pt-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-6">
              <div className="min-w-0 flex-1">
                <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">Due today</h2>
                <p className="prose mt-1.5 font-serif text-[15px] leading-[1.6] text-ink-2">{lede}</p>
              </div>
              <Link to="/drill" className="btn-ghost !min-h-10 shrink-0">
                {dueCount > 0 ? 'Review everything due' : 'Practice anyway'}
              </Link>
            </div>
          </section>

          {/* ------------------------------------- what you're working on */}
          <section className="border-t border-rule-2 pt-5" data-section="working">
            <div className="flex flex-wrap items-baseline gap-x-4">
              <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">
                What you&apos;re working on
              </h2>
              <Link
                to="/library"
                className="ml-auto font-sans text-[12.5px] text-ink-3 underline underline-offset-2 hover:text-ink"
              >
                Browse every opening
              </Link>
            </div>

            {/* The queue first: it is the list the reader wrote themselves.
                Compact boards (xs) keep it a ruled list, not a card grid. */}
            <YourQueue
              ids={starredIds}
              heroId={opening.id}
              per={perOpening}
              previews={previews}
              onVisit={remember}
            />

            <h3 className="mt-5 font-serif text-[16px] leading-tight font-[550] text-ink">
              Continue learning
            </h3>
            <p className="diagram-caption mt-0.5">
              The openings you touched most recently, and the ones still furthest from settled.
            </p>

            <ul className="mt-1" data-section="continue">
              {continueList.map(({ opening: o, due, mastery, total }) => (
                <li key={o.id} className="border-b border-rule py-3">
                  <div className="flex items-start gap-3 sm:gap-4">
                    <BoardPreview
                      fen={previews.get(o.id) ?? positionFor(o)}
                      orientation={o.side}
                      size="sm"
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <Link
                          to={`/opening/${o.id}`}
                          onClick={() => remember(o.id)}
                          className="min-w-0 font-serif text-[16px] font-medium text-ink hover:text-forest"
                        >
                          {o.name}
                        </Link>
                        <span className="font-sans text-[12px] text-ink-3">
                          {o.eco}, {sideWord(o.side)}
                        </span>
                        <span
                          className={`ml-auto font-serif text-[13px] tabular-nums ${
                            due > 0 ? 'text-forest' : 'text-ink-3'
                          }`}
                        >
                          {dueLabel(due, total)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="w-20 shrink-0">
                          <Progress value={mastery} />
                        </div>
                        <span className="font-serif text-[12.5px] text-ink-2 tabular-nums">
                          {mastery}% mature
                        </span>
                        <button
                          type="button"
                          onClick={() => drill(o.id)}
                          className="ml-auto shrink-0 cursor-pointer font-sans text-[12.5px] text-ink-2 underline underline-offset-2 hover:text-forest"
                        >
                          Drill
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <p className="mt-3 font-serif text-[13.5px] text-ink-3">
              Playing something that is not here?{' '}
              <Link to="/requests" className="text-forest underline underline-offset-2">
                Request an opening
              </Link>
              .
            </p>
          </section>

          {/* ---------------------------------------- where you are losing */}
          {!gamesFailed && games !== null && (
            <section className="border-t border-rule-2 pt-5" data-section="losses">
              <div className="flex flex-wrap items-baseline gap-x-4">
                <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">
                  Where you&apos;re losing games
                </h2>
                {losses.rows.length > 0 && (
                  <p className="diagram-caption">
                    From {games.length === 200 ? 'your most recent' : `your last ${games.length}`}{' '}
                    imported game{games.length === 1 ? '' : 's'}: openings you play and have not
                    studied.
                  </p>
                )}
              </div>

              {games.length === 0 ? (
                <p className="mt-2 font-serif text-[13.5px] leading-[1.55] text-ink-3 italic">
                  Import your games from chess.com or lichess and this line becomes the openings
                  that are actually costing you.{' '}
                  <Link to="/insights" className="text-forest underline underline-offset-2 not-italic">
                    Import games
                  </Link>
                </p>
              ) : losses.rows.length === 0 ? (
                losses.deviations === 0 ? (
                  <p className="mt-2 font-serif text-[13.5px] leading-[1.55] text-ink-3 italic">
                    You&apos;re staying in book. Nothing to fix here yet.
                  </p>
                ) : (
                  <p className="mt-2 font-serif text-[13.5px] leading-[1.55] text-ink-3 italic">
                    {losses.deviations} of your imported games leave the book, but none of those
                    openings is costing you games right now. Nothing to fix here yet.
                  </p>
                )
              ) : (
                <ul className="mt-1" data-section="losses-list">
                  {losses.rows.map((row) => (
                    <li key={row.opening.id} className="border-b border-rule py-3">
                      <div className="flex items-start gap-3 sm:gap-4">
                        <BoardPreview
                          fen={row.fen}
                          orientation={row.opening.side}
                          size="sm"
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <Link
                              to={`/opening/${row.opening.id}`}
                              onClick={() => remember(row.opening.id)}
                              className="min-w-0 font-serif text-[16px] font-medium text-ink hover:text-forest"
                            >
                              {row.opening.name}
                            </Link>
                            <span className="font-sans text-[12px] text-ink-3">
                              {row.opening.eco}, {sideWord(row.opening.side)}
                            </span>
                            <span className="ml-auto font-serif text-[13px] text-ink-2 tabular-nums">
                              {row.total} game{row.total === 1 ? '' : 's'} · {row.wins}W {row.losses}L
                              {row.draws ? ` ${row.draws}D` : ''}
                            </span>
                          </div>
                          <p className="diagram-caption mt-1">
                            {row.playedSan
                              ? `You left the repertoire with ${row.playedSan} in this position.`
                              : 'Your games reach this opening; the repertoire does not.'}
                          </p>
                          <Link
                            to={`/opening/${row.opening.id}`}
                            onClick={() => remember(row.opening.id)}
                            className="mt-1.5 inline-block font-sans text-[12.5px] text-forest underline underline-offset-2"
                          >
                            Learn what to play here
                          </Link>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* ------------------------------------------ how you're doing */}
          <section className="border-t border-rule-2 pt-5" data-section="progress">
            <div className="flex flex-wrap items-baseline gap-x-4">
              <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">
                How you&apos;re doing
              </h2>
              <p className="diagram-caption">Your training log, kept by the scheduler.</p>
            </div>

            <StreakLedger
              streak={streak}
              longest={longestStreak}
              todayCount={todayCount}
              goal={dailyGoal}
              goalMet={goalMet}
              atRisk={streakAtRisk}
              grid={grid}
              accuracy7d={accuracy7d}
              signedIn={!!user}
              onGoal={async (goal) => {
                const res = await api.setDailyGoal(goal)
                setStreakData((prev) =>
                  prev
                    ? { ...prev, goal: res.goal, goalMet: res.goalMet, todayCount: res.todayCount }
                    : prev,
                )
                setStats((prev) => (prev ? { ...prev, goal: res.goal } : prev))
              }}
            />

            {/* The last two weeks, folded away. The thirty-day grid above
                already answers "am I practicing"; this is the same data at a
                finer grain, so it opens on demand instead of pushing the page
                another screen down. */}
            <details className="mt-4 border-t border-rule pt-3">
              <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-4 gap-y-1 [&::-webkit-details-marker]:hidden [&::marker]:hidden">
                <span className="font-serif text-[15px] leading-tight font-medium text-ink">
                  The last two weeks, day by day
                </span>
                <span className="diagram-caption">
                  {loading
                    ? 'Loading history…'
                    : `Peak ${maxReviews} review${maxReviews === 1 ? '' : 's'} in a day.`}
                </span>
                <span className="ml-auto font-sans text-[12px] text-ink-3 underline underline-offset-2 [details[open]_&]:hidden">
                  Show
                </span>
                <span className="ml-auto hidden font-sans text-[12px] text-ink-3 underline underline-offset-2 [details[open]_&]:inline">
                  Hide
                </span>
              </summary>

              {loading ? (
                <div className="mt-3 flex h-16 items-center gap-2 font-serif text-[13px] text-ink-3">
                  <Spinner /> Loading history…
                </div>
              ) : (
                <div className="relative mt-3 max-w-[420px]">
                  <div
                    className="flex h-16 items-end border-b border-rule-2"
                    role="img"
                    aria-label={`Review activity for the last 14 days, peak ${maxReviews} reviews`}
                  >
                    {series.map((d, i) => {
                      const peak =
                        maxReviews > 0 &&
                        d.reviews === maxReviews &&
                        !series.slice(0, i).some((x) => x.reviews === maxReviews)
                      const today = i === series.length - 1
                      const pct = maxReviews === 0 ? 0 : (d.reviews / maxReviews) * 100
                      return (
                        <div
                          key={d.key}
                          title={`${d.label}: ${d.reviews} review${d.reviews === 1 ? '' : 's'}${
                            d.reviews
                              ? `, ${Math.round((d.correct / d.reviews) * 100)}% correct`
                              : ''
                          }`}
                          className="relative flex flex-1 items-end justify-center border-l border-rule"
                          style={{ height: '100%' }}
                        >
                          {peak && (
                            <span
                              className="absolute left-1 font-sans text-[10px] leading-none text-ink-4 tabular-nums"
                              style={{ bottom: `calc(${Math.max(8, pct)}% + 2px)` }}
                            >
                              {d.reviews}
                            </span>
                          )}
                          <div
                            className={`w-[3px] ${
                              d.reviews ? (today ? 'bg-forest' : 'bg-ink-4/30') : 'bg-rule'
                            }`}
                            style={{ height: d.reviews ? `${Math.max(8, pct)}%` : '3px' }}
                          />
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-1.5 flex">
                    {series.map((d, i) => (
                      <span
                        key={d.key}
                        className={`flex-1 text-center font-sans text-[10.5px] ${
                          i === series.length - 1 ? 'text-ink-2' : 'text-ink-4'
                        }`}
                      >
                        {d.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <p className="diagram-caption mt-3">
                {apiError
                  ? 'History unavailable: the API is offline, progress is still saved locally.'
                  : 'Small, daily reps beat one long session. Aim for the due count.'}
              </p>
            </details>
          </section>

          {/* ------------------------------------------------- first time */}
          {neverReviewed && (
            <section className="border-t border-rule-2 pt-5">
              <div className="flex max-w-[62ch] flex-col items-start gap-2">
                <h3 className="font-serif text-[18px] font-medium text-ink">First time here?</h3>
                <p className="font-serif text-[14.5px] leading-[1.6] text-ink-2">
                  Every position where it&apos;s your move is a flashcard. Start with one opening
                  and drill it for two minutes. The scheduler takes it from there.
                </p>
                <Link to="/library" className="btn-ghost mt-1">
                  Pick an opening
                </Link>
              </div>
            </section>
          )}

          {/* ------------------------------------------------- the colophon */}
          <section className="flex flex-wrap items-baseline gap-x-5 gap-y-2 border-t border-rule-2 pt-4 font-sans text-[12.5px]">
            <button
              type="button"
              onClick={openIntro}
              className="cursor-pointer text-left text-forest underline underline-offset-2"
            >
              How this works
            </button>
            <Link to="/library" className="text-ink-3 underline underline-offset-2 hover:text-ink">
              Browse the library
            </Link>
            <Link to="/requests" className="text-ink-2 underline underline-offset-2 hover:text-ink">
              Request an opening
            </Link>
            <span className="diagram-caption ml-auto">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </span>
          </section>
        </>
      )}
    </div>
  )
}

/* -------------------------------------------------------------- your queue */

interface QueueNode {
  opening: Opening
  total: number
  due: number
}

/**
 * The practice queue, printed as a short ruled list.
 *
 * It is its own block under "What you're working on", ahead of the
 * continue-learning rows: the queue is the list the reader wrote themselves,
 * not a second dashboard. Each row links to the study page for the same reason
 * the primary button does.
 *
 * An empty queue is one italic line, not a panel. A brand-new account should
 * never meet a box that says "you have nothing" — the invitation names the
 * mechanism once and stops.
 */
function YourQueue({
  ids,
  heroId,
  per,
  previews,
  onVisit,
}: {
  ids: string[]
  heroId: string
  per: QueueNode[]
  /** fen per opening id, computed once by the page — never replayed here */
  previews: Map<string, string>
  /** Records the pick; navigation belongs to the link itself. */
  onVisit: (openingId: string) => void
}) {
  // Keep the reader's order and drop ids the library no longer ships. The
  // opening already shown above stays in the list but is marked "above", so the
  // count under the heading is the number of stars the account actually has.
  const known = ids
    .map((id) => per.find((p) => p.opening.id === id))
    .filter((row): row is QueueNode => !!row)

  if (ids.length === 0) {
    return (
      <p className="mt-2 font-serif text-[13px] leading-[1.55] text-ink-3 italic">
        Star openings in the{' '}
        <Link to="/library" className="text-forest underline underline-offset-2 not-italic">
          library
        </Link>{' '}
        and they become your practice queue.
      </p>
    )
  }

  return (
    <div className="mt-2 border-t border-rule pt-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="font-sans text-[12px] font-medium text-ink-3">Your queue</h3>
        <span className="font-serif text-[12px] text-ink-4 tabular-nums italic">
          {known.length} starred
        </span>
        <Link
          to="/library"
          className="ml-auto font-sans text-[12px] text-ink-3 underline underline-offset-2 hover:text-forest"
        >
          Edit
        </Link>
      </div>

      {known.length === 0 ? (
        <p className="mt-1.5 font-serif text-[13px] leading-[1.55] text-ink-3 italic">
          Those openings are not in this library build.
        </p>
      ) : (
        <ul className="mt-1">
          {known.map(({ opening, due, total }) => {
            const isHero = opening.id === heroId
            return (
              <li key={opening.id} className="border-b border-rule last:border-b-0">
                <div className="flex items-center gap-x-3 py-1.5">
                  <BoardPreview
                    fen={previews.get(opening.id) ?? positionFor(opening)}
                    orientation={opening.side}
                    size="xs"
                  />
                  <Link
                    to={`/opening/${opening.id}`}
                    onClick={() => onVisit(opening.id)}
                    data-queue-for={opening.id}
                    aria-current={isHero ? 'true' : undefined}
                    className="min-w-0 flex-1 truncate font-serif text-[15px] text-ink hover:text-forest"
                  >
                    {opening.name}
                  </Link>
                  <span className="shrink-0 font-sans text-[11.5px] text-ink-4">
                    {opening.eco}
                  </span>
                  {isHero && (
                    <span className="shrink-0 font-serif text-[11.5px] text-ink-4 italic">
                      above
                    </span>
                  )}
                  <span
                    className={`shrink-0 font-serif text-[12.5px] tabular-nums ${
                      due > 0 ? 'text-forest' : 'text-ink-3'
                    }`}
                  >
                    {dueLabel(due, total)}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/* ------------------------------------------------------------- the streak */

/**
 * The streak ledger: current run, best run, today against a goal, and a 30-day
 * practice grid.
 *
 * Three rules governed every word and mark here.
 *
 * 1. It is a training log, not a game. Nothing is rewarded with color, sound
 *    or motion: a met goal is one sentence and one filled square.
 * 2. Nothing shames a broken run. The grid shows the last 30 days, not "you
 *    missed 9 days". A run that ended reads "best 11 days", never "streak lost".
 * 3. The only color is ink and the one green the rest of the app uses, as a
 *    hairline or a 6% tint. No neon contribution chart.
 */
const DAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** Day-of-week letter for a YYYY-MM-DD key, read as a plain calendar date. */
const weekdayOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return DAY_LETTER[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

const monthShort = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

function StreakLedger({
  streak,
  longest,
  todayCount,
  goal,
  goalMet,
  atRisk,
  grid,
  accuracy7d,
  signedIn,
  onGoal,
}: {
  streak: number
  longest: number
  todayCount: number
  goal: number
  goalMet: boolean
  atRisk: boolean
  grid: StreakDay[]
  accuracy7d: number | null
  signedIn: boolean
  onGoal: (goal: number) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(goal))
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (!editing) setDraft(String(goal))
  }, [goal, editing])

  const pct = goal > 0 ? Math.min(100, Math.round((todayCount / goal) * 100)) : 0
  const remaining = Math.max(0, goal - todayCount)
  const practicedDays = grid.filter((d) => d.reviews > 0).length
  const peak = Math.max(0, ...grid.map((d) => d.reviews))

  const save = async () => {
    const n = Number(draft)
    if (!Number.isFinite(n) || n < 1 || n > 500) {
      setSaveError('Between 1 and 500 reps a day.')
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      await onGoal(Math.round(n))
      setEditing(false)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'That did not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-4 border-y border-rule">
      {/* ------------------------------------------ figures + goal meter */}
      <div className="flex flex-col gap-4 py-4 md:flex-row md:items-start md:gap-8">
        <dl className="grid min-w-0 shrink-0 grid-cols-2 gap-x-7 gap-y-3 sm:grid-cols-4">
          <div className="min-w-0">
            <dt className="label">Streak</dt>
            <dd className="mt-0.5 font-serif text-[26px] leading-none font-medium text-ink tabular-nums">
              {streak}
              <span className="ml-1 font-sans text-[12px] text-ink-3">
                day{streak === 1 ? '' : 's'}
              </span>
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="label">Best run</dt>
            <dd className="mt-0.5 font-serif text-[26px] leading-none font-medium text-ink-2 tabular-nums">
              {longest}
              <span className="ml-1 font-sans text-[12px] text-ink-3">
                day{longest === 1 ? '' : 's'}
              </span>
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="label">Today</dt>
            <dd className="mt-0.5 font-serif text-[26px] leading-none font-medium text-ink tabular-nums">
              {todayCount}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="label whitespace-nowrap">Accuracy, 7 days</dt>
            <dd className="mt-0.5 font-serif text-[26px] leading-none font-medium text-ink tabular-nums">
              {accuracy7d === null ? '—' : `${accuracy7d}%`}
            </dd>
          </div>
        </dl>

        {/* The goal: a hairline bar, the count as a sentence, and a quiet
            control to change it. Never a ring of neon segments. */}
        <div className="min-w-0 flex-1 md:border-l md:border-rule md:pl-8">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="label">Daily goal</span>
            <span className="font-serif text-[15px] text-ink tabular-nums">
              {todayCount} of {goal} today
            </span>
            {goalMet ? (
              <span className="font-serif text-[13px] text-moss italic">
                Goal met. That is the day done.
              </span>
            ) : (
              <span className="ml-auto font-serif text-[13px] text-ink-3 tabular-nums">
                {remaining} to go
              </span>
            )}
          </div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={goal}
            aria-valuenow={Math.min(todayCount, goal)}
            aria-label={`Daily goal: ${todayCount} of ${goal} reviews`}
            className="mt-2 h-1 w-full bg-paper-3"
          >
            <span
              className={`block h-full transition-[width] duration-300 ${goalMet ? 'bg-moss' : 'bg-forest'}`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {editing ? (
              <>
                <label htmlFor="daily-goal" className="label">
                  Reps a day
                </label>
                <input
                  id="daily-goal"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={500}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void save()
                    if (e.key === 'Escape') setEditing(false)
                  }}
                  className="field !min-h-8 !w-20 !py-1 text-center tabular-nums"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => void save()}
                  disabled={saving}
                  className="cursor-pointer border-b-2 border-transparent pb-0.5 font-sans text-[12.5px] text-forest hover:border-forest disabled:opacity-45"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="cursor-pointer font-sans text-[12.5px] text-ink-3 underline underline-offset-2 hover:text-ink"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <span className="diagram-caption">
                  {signedIn
                    ? 'A small number you will actually do beats a big one you will not.'
                    : 'Sign in to keep a streak.'}
                </span>
                {signedIn && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="ml-auto cursor-pointer font-sans text-[12.5px] text-ink-3 underline underline-offset-2 hover:text-forest"
                  >
                    Change goal
                  </button>
                )}
              </>
            )}
          </div>
          {saveError && (
            <p role="alert" className="mt-1 font-serif text-[13px] text-clay">
              {saveError}
            </p>
          )}

          {/* The nudge. One sentence, only when it is true, and it never
              pretends a broken run is a catastrophe. */}
          {atRisk && todayCount === 0 && streak > 0 && (
            <p className="mt-3 border-l-2 border-forest pl-3 font-serif text-[13.5px] leading-[1.6] text-ink-2">
              Your {streak}-day run ends at midnight. One quick rep keeps it.
            </p>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------ 30-day grid */}
      <div className="border-t border-rule py-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h3 className="font-serif text-[15px] leading-tight font-medium text-ink">
            The last thirty days
          </h3>
          <span className="diagram-caption">
            {grid.length === 0
              ? 'No history yet.'
              : `${practicedDays} of the last ${grid.length} days practiced, peak ${peak} in a day.`}
          </span>
          <span className="ml-auto flex items-baseline gap-1.5 font-sans text-[11px] text-ink-4">
            <span>less</span>
            {[0, 1, 2, 3].map((l) => (
              <span key={l} className={`size-2.5 ${SQUARE[l]}`} aria-hidden="true" />
            ))}
            <span>more</span>
          </span>
        </div>

        <div
          role="img"
          aria-label={`Practice over the last ${grid.length} days: ${grid
            .filter((d) => d.reviews > 0)
            .map((d) => `${monthShort(d.date)} ${d.reviews}`)
            .join(', ') || 'nothing recorded'}`}
          className="mt-3 flex flex-wrap gap-1 sm:gap-1.5"
        >
          {grid.map((d) => {
            const level = d.reviews === 0 ? 0 : d.goalMet ? 3 : d.reviews >= Math.ceil(d.goal / 2) ? 2 : 1
            const isToday = d === grid[grid.length - 1]
            return (
              <span
                key={d.date}
                title={`${monthShort(d.date)}: ${d.reviews} review${d.reviews === 1 ? '' : 's'}${
                  d.goalMet ? ', goal met' : ''
                }`}
                className={`grid size-[22px] place-items-center font-sans text-[9px] leading-none tabular-nums sm:size-[25px] sm:text-[10px] ${
                  SQUARE[level]
                } ${isToday ? 'outline outline-1 outline-offset-1 outline-forest/60' : ''} ${
                  d.reviews === 0 ? 'text-ink-4' : level >= 2 ? 'text-paper-2' : 'text-ink'
                }`}
              >
                {weekdayOf(d.date)}
              </span>
            )
          })}
        </div>

        <p className="mt-2 diagram-caption">
          A filled square is a day you practiced. A broken run is not a failure — the grid simply
          starts again.
        </p>
      </div>
    </div>
  )
}

/**
 * Four steps of ink: nothing, under half the goal, half or more, goal met.
 * The green is the app's own forest, stepped by opacity — never a third hue.
 */
const SQUARE = [
  'bg-paper-2 ring-1 ring-inset ring-rule',
  'bg-forest/20',
  'bg-forest/45',
  'bg-forest',
]

/* ------------------------------------------------------------- onboarding */

const INTRO_STEPS = [
  { key: 'what', label: 'What this is', nav: 'Next: how a rep works' },
  { key: 'rep', label: 'How a rep works', nav: 'Next: pick an opening' },
  { key: 'pick', label: 'Pick your first opening', nav: 'Start drilling' },
]

const REP_STEPS: [string, string, string][] = [
  ['1', "The app plays the opponent's move", 'It shows you what a real player would play here.'],
  ['2', 'You find your move', 'Click a piece, then its square. Dragging works too.'],
  ['3', 'You get graded', 'Right or wrong, you see the book move and why it works.'],
]

// A printed instruction sheet: ruled sections, serif throughout, no cards.
function Onboarding({
  step,
  onStep,
  starters,
  dueCount,
  dismissLabel,
  onFinish,
}: {
  step: number
  onStep: (n: number) => void
  starters: Opening[]
  dueCount: number
  dismissLabel: string
  onFinish: () => void
}) {
  const last = step >= INTRO_STEPS.length - 1
  const top = starters[0]

  return (
    <section aria-label="Getting started with Opening Lab" className="max-w-[760px]">
      <div className="flex items-baseline gap-4 border-b border-rule-2 pb-2">
        <p className="font-serif text-[14px] text-ink-3 italic">
          Step {step + 1} of {INTRO_STEPS.length}. {INTRO_STEPS[step].label}.
        </p>
        <button
          type="button"
          onClick={onFinish}
          className="ml-auto shrink-0 cursor-pointer font-sans text-[12px] text-ink-3 underline underline-offset-2 hover:text-ink"
        >
          {dismissLabel}
        </button>
      </div>

      <div key={step} className="animate-pop mt-6">
        {/* ------------------------------------------------------- step 1 */}
        {step === 0 && (
          <>
            <h1 className="font-serif text-ink">
              Learn one opening. Then spot it in your real games.
            </h1>
            <p className="prose mt-4 font-serif text-[18px] leading-[1.6] text-ink-2">
              Opening Lab drills the first moves of a chess opening until you can play them from
              memory, then shows you which openings show up in your actual games.
            </p>

            <dl className="mt-6 border-t border-rule">
              <div className="border-b border-rule py-3 sm:grid sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-6">
                <dt className="font-serif text-[15px] font-semibold text-ink">A card is one position</dt>
                <dd className="mt-1 font-serif text-[14.5px] leading-[1.6] text-ink-2 sm:mt-0">
                  A board where it&apos;s your move, and you need to recall the right one. Not a whole
                  game, just a position.
                </dd>
              </div>
              <div className="border-b border-rule py-3 sm:grid sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-6">
                <dt className="font-serif text-[15px] font-semibold text-ink">A rep is one answer</dt>
                <dd className="mt-1 font-serif text-[14.5px] leading-[1.6] text-ink-2 sm:mt-0">
                  You play the move. The app notes whether you knew it and schedules when that card
                  comes back.
                </dd>
              </div>
            </dl>
          </>
        )}

        {/* ------------------------------------------------------- step 2 */}
        {step === 1 && (
          <>
            <h1 className="font-serif text-ink">One rep, start to finish</h1>
            <p className="prose mt-4 font-serif text-[18px] leading-[1.6] text-ink-2">
              The loop is three seconds long. That&apos;s the whole app.
            </p>

            <ol className="mt-6 border-t border-rule">
              {REP_STEPS.map(([n, title, body]) => (
                <li key={n} className="flex gap-4 border-b border-rule py-3">
                  <span className="w-5 shrink-0 text-right font-serif text-[18px] leading-tight text-forest tabular-nums">
                    {n}.
                  </span>
                  <div className="min-w-0">
                    <p className="font-serif text-[15px] font-semibold text-ink">{title}</p>
                    <p className="font-serif text-[14.5px] leading-[1.6] text-ink-2">{body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="prose mt-4 font-serif text-[14.5px] leading-[1.6] text-ink-2">
              Miss one and it comes back sooner. Know it and it drifts away for weeks. Right and wrong
              both teach you. The app is only counting what you remembered.
            </p>

            <dl className="mt-5 border-t border-rule">
              <div className="border-b border-rule py-3 sm:grid sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-6">
                <dt className="font-serif text-[15px] font-semibold text-ink">Guided, no clock</dt>
                <dd className="mt-1 font-serif text-[14.5px] leading-[1.6] text-ink-2 sm:mt-0">
                  Take as long as you like. Use this while you&apos;re learning the line.
                </dd>
              </div>
              <div className="border-b border-rule py-3 sm:grid sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-6">
                <dt className="font-serif text-[15px] font-semibold text-ink">Blitz, timed</dt>
                <dd className="mt-1 font-serif text-[14.5px] leading-[1.6] text-ink-2 sm:mt-0">
                  Same cards against a countdown. For when you want the line to be automatic.
                </dd>
              </div>
              <div className="border-b border-rule py-3 sm:grid sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-6">
                <dt className="font-serif text-[15px] font-semibold text-ink">Stuck?</dt>
                <dd className="mt-1 font-serif text-[14.5px] leading-[1.6] text-ink-2 sm:mt-0">
                  Hit <span className="font-semibold text-ink">hint</span> and the move is revealed.
                  Nothing is punished. The card just comes back a little sooner.
                </dd>
              </div>
            </dl>
          </>
        )}

        {/* ------------------------------------------------------- step 3 */}
        {step === 2 && (
          <>
            <h1 className="font-serif text-ink">Pick your first opening</h1>
            <p className="prose mt-4 font-serif text-[18px] leading-[1.6] text-ink-2">
              One is plenty for the first week. These three are forgiving and give you an obvious
              plan in every game.
            </p>

            <ul className="mt-6 border-t border-rule">
              {starters.map((o) => (
                <li
                  key={o.id}
                  className="flex flex-col gap-2 border-b border-rule py-4 sm:flex-row sm:items-start sm:gap-6"
                >
                  <div className="min-w-0 flex-1">
                    <h2 className="font-serif text-[18px] font-medium text-ink">{o.name}</h2>
                    <p className="diagram-caption">
                      {o.eco}. You play {sideWord(o.side)}. {o.family}.{' '}
                      {o.difficulty === 1 ? 'Beginner' : 'Intermediate'}.
                    </p>
                    <p className="mt-1 font-serif text-[14.5px] leading-[1.6] text-ink-2">{o.summary}</p>
                  </div>
                  {/* The study page is the first stop here too: this is the
                      sheet a brand-new reader sees, so the opening page — plan,
                      main line, one paragraph of why — is the gentler landing
                      than a queue of questions about positions. */}
                  <div className="flex shrink-0 items-center gap-4 sm:pt-1">
                    <Link
                      to={`/opening/${o.id}`}
                      onClick={onFinish}
                      data-open-for={o.id}
                      className="btn-primary !min-h-8 !py-1"
                    >
                      Open
                    </Link>
                    <Link
                      to={`/drill/${o.id}`}
                      onClick={onFinish}
                      className="font-sans text-[13px] text-ink-2 underline underline-offset-2"
                    >
                      Drill
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {/* footer nav */}
      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => onStep(step - 1)}
            className="btn-ghost order-2 w-full sm:order-1 sm:w-auto"
          >
            Back
          </button>
        ) : (
          <span className="order-2 hidden font-serif text-[12.5px] text-ink-3 italic sm:order-1 sm:block">
            {dueCount > 0
              ? `${dueCount} cards are waiting whenever you're ready.`
              : 'Nothing is scheduled until you start.'}
          </span>
        )}

        {last ? (
          <div className="order-1 flex w-full flex-col gap-2 sm:order-2 sm:ml-auto sm:w-auto sm:flex-row">
            {top && (
              <Link
                to={`/opening/${top.id}`}
                onClick={onFinish}
                data-open-for={top.id}
                className="btn-primary !min-h-11 w-full px-5 sm:w-auto"
              >
                Open the {top.name}
              </Link>
            )}
            <Link to="/library" onClick={onFinish} className="btn-ghost !min-h-11 w-full sm:w-auto">
              Browse all openings
            </Link>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onStep(step + 1)}
            className="btn-primary order-1 !min-h-11 w-full px-5 sm:order-2 sm:ml-auto sm:w-auto"
          >
            {INTRO_STEPS[step].nav}
          </button>
        )}
      </div>
    </section>
  )
}
