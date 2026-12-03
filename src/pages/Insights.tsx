// "My games" — crosstables for your real games.
//
// The server gives us games, and every number on this page is counted from
// them right here, so no two sections can disagree. Everything that needs the
// opening library (which of your openings are covered, where you left the book)
// comes from src/lib/match.ts, the one matcher the whole app shares. Laid out
// as a bulletin would: a ruled summary band, a filter rail, the split by color,
// your most played opening as the second headline, ruled crosstables with a
// small diagram per opening, and ruled game rows, each with the position that
// matters. Nothing is a card.
//
// The view lives in the URL (`?color=black&opening=b02-alekhine-defense`), so
// a reload, a back button or a shared link lands on exactly the same page.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../App'
import { api, ApiError } from '../lib/api'
import type { OpeningRequest } from '../lib/auth-types'
import { fenAtPly, gamesForOpening, matchAllGames, type MatchedGame } from '../lib/match'
import type { Color, GameRecord, Opening } from '../lib/types'
import { BoardPreview, OpeningPreview } from '../components/BoardPreview'
import { EmptyState, Progress, Spinner } from '../components/ui'
import { GameRow } from './OpeningDetail'

type Source = 'chess.com' | 'lichess'

interface SyncRow {
  source: string
  username: string
  games: number
  importedAt: number
}

const rateTone = (rate: number): 'good' | 'neutral' | 'bad' =>
  rate >= 55 ? 'good' : rate >= 45 ? 'neutral' : 'bad'

const RATE_TEXT = { good: 'text-moss', neutral: 'text-ink', bad: 'text-clay' } as const

const COLOR_NAME = { white: 'White', black: 'Black' } as const

// Underlined text toggle: active = forest with a 2px rule.
const toggleCls = (on: boolean) =>
  `cursor-pointer border-b-2 pb-0.5 font-sans text-[13px] whitespace-nowrap ${
    on ? 'border-forest text-forest' : 'border-transparent text-ink-3 hover:text-ink'
  }`

const pct = (n: number, d: number) => (d <= 0 ? 0 : Math.round((n / d) * 100))

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const fmtDateTime = (ts: number) =>
  new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Games are grouped by exactly this pair, the way the old server stats were. */
const rowKey = (eco: string, name: string) => `${eco.trim().toUpperCase()}|${name.trim()}`

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** The readable URL key for a row: `b22-sicilian-defense-alapin-variation`. */
const rowSlug = (eco: string, name: string) => {
  const e = eco.trim().toLowerCase()
  const n = slugify(name.trim())
  if (!n) return e || 'unclassified'
  if (!e) return n
  return `${e}-${n}`
}

const parseColor = (v: string | null): Color | null => (v === 'white' || v === 'black' ? v : null)

/** `8.Nf3` / `4...Nf6` — the notation a printed diagram caption uses. */
const moveLabel = (ply: number, san: string) =>
  `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '...'}${san}`

const GAMES_PREVIEW = 12
const PER_GROUP = 5
const SAMPLE_PLY = 8
const TOP_PER_COLOR = 3
const TOP_FAMILIES = 5
const NUMBER_WORD = ['no', 'one', 'two', 'three', 'four', 'five']

/**
 * The diagram for a group of games: where the newest of them left the book,
 * which is the position worth looking at; failing that, move eight of the
 * newest game, which is where an opening has usually shown its hand.
 */
function samplePosition(newest: GameRecord, left: MatchedGame | null) {
  const d = left?.deviation
  if (d) {
    const n = d.bookPrefix.length
    return {
      fen: d.fen,
      caption: n > 0 ? `after ${moveLabel(n - 1, d.bookPrefix[n - 1])}` : 'starting position',
    }
  }
  const moves = newest.moves ?? []
  const n = Math.min(SAMPLE_PLY, moves.length)
  return {
    fen: fenAtPly(moves, n),
    caption: n > 0 ? `after ${moveLabel(n - 1, moves[n - 1])}` : 'starting position',
  }
}

/** One crosstable row: every game with the same ECO and opening name. */
interface Row {
  key: string
  slug: string
  eco: string
  openingName: string
  games: number
  wins: number
  losses: number
  draws: number
  winRate: number
  /** the library opening this row's games resemble, decided by `openingForRow` alone */
  opening: Opening | null
  /** in the book: `opening` exists and is this row's family (the page's one rule, `covers`) */
  covered: boolean
  newest: GameRecord
  /** newest game in the row that matched an opening and then left its book */
  newestLeft: MatchedGame | null
}

/**
 * Count rows from games, here rather than on the server, because the color
 * filter needs per-color counts the server aggregate never carried — and
 * because the table must never disagree with the game list it filters.
 */
function aggregateRows(
  list: GameRecord[],
  matchById: Map<string, MatchedGame>,
  openingForRow: Map<string, Opening>,
  covers: (opening: Opening | null, name: string) => boolean,
): Row[] {
  const by = new Map<string, Row>()
  for (const g of list) {
    const key = rowKey(g.eco, g.openingName)
    let r = by.get(key)
    if (!r) {
      const opening = openingForRow.get(key) ?? null
      r = {
        key,
        slug: rowSlug(g.eco, g.openingName),
        eco: g.eco.trim().toUpperCase(),
        openingName: g.openingName.trim(),
        games: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        winRate: 0,
        opening,
        covered: covers(opening, g.openingName.trim()),
        newest: g,
        newestLeft: null,
      }
      by.set(key, r)
    }
    r.games++
    if (g.userResult === 'win') r.wins++
    else if (g.userResult === 'loss') r.losses++
    else r.draws++
    if (g.playedAt > r.newest.playedAt) r.newest = g
    const m = matchById.get(g.id)
    if (m?.deviation && (!r.newestLeft || g.playedAt > r.newestLeft.game.playedAt)) r.newestLeft = m
  }
  const rows = [...by.values()]
  for (const r of rows) r.winRate = pct(r.wins, r.games)
  return rows
}

/* ------------------------------------------------------------- families */

/** "Alekhine Defence" and "Alekhine Defense" are one family. */
const familyNorm = (s: string) =>
  s
    .toLowerCase()
    .replace(/defence/g, 'defense')
    .replace(/[^a-z]/g, '')

// Words that name a category, not an opening: "King's Gambit Declined" and
// "King's Indian Defense" share "king's" and nothing else.
const GENERIC_WORDS = new Set(['kings', 'queens', 'game', 'games', 'opening', 'defense', 'defence', 'system', 'attack', 'gambit', 'indian', 'variation', 'main', 'line', 'declined', 'accepted', 'classical', 'modern', 'open', 'closed'])

/**
 * The distinctive word of an opening name: "Sicilian Defense: Alapin" -> "sicilian".
 * The possessive is folded first ("king's" -> "kings"), so the generic list
 * applies to it. A name made only of generic words is known by its first two:
 * "Queen's Gambit Declined" -> "queensgambit", "King's Indian" -> "kingsindian".
 */
const familyToken = (name: string) => {
  const head = name.split(':')[0].toLowerCase().replace(/['’]s\b/g, 's')
  const words = head.replace(/[^a-z]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  const token = words.find((w) => w.length >= 4 && !GENERIC_WORDS.has(w))
  return token ?? (words.slice(0, 2).join('') || familyNorm(name))
}

/** An opening family: "Sicilian Defense", whatever variation followed the colon. */
interface Family {
  key: string
  label: string
  /** the most frequent ECO among its games */
  eco: string
  games: number
  wins: number
  losses: number
  draws: number
  winRate: number
  white: number
  black: number
  /** the side you play it from most */
  side: Color
  fen: string
  caption: string
  /** the library opening the matcher put most of its games in, preferring one that `covers` it */
  libraryOpening: Opening | null
  /** how many of its games the matcher put in that library opening */
  inBookGames: number
  status: 'in-book' | 'not-in-book'
}

type RequestTarget = {
  /** which block the panel opens under; only one is ever open */
  origin: 'hero' | 'family' | 'table'
  key: string
  eco: string
  openingName: string
  games: number
  wins: number
  winRate: number
  side: 'white' | 'black'
  /** a prefilled justification, made of the numbers */
  reason?: string
}

/**
 * One id per place a request panel can open, so each opener's `aria-controls`
 * names its own block. The hero and the family list can both be on screen.
 */
const PANEL_ID = {
  hero: 'hero-request-panel',
  family: 'family-request-panel',
  table: 'table-request-panel',
} as const

/** What a request in the queue reads as, on the row it would otherwise offer. */
const REQUEST_STATUS: Record<OpeningRequest['status'], string | null> = {
  pending: 'requested',
  accepted: 'accepted',
  shipped: 'shipped',
  declined: null,
}

type GameFilter = { key: string; slug: string; label: string; opening: Opening | null; covered: boolean }

type ParamPatch = Partial<Record<'color' | 'opening', string | null>>

export default function Insights() {
  const { settings, updateSettings } = useApp()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [games, setGames] = useState<GameRecord[]>([])
  const [syncs, setSyncs] = useState<SyncRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [chesscom, setChesscom] = useState(settings.chesscomUsername ?? '')
  const [lichess, setLichess] = useState(settings.lichessUsername ?? '')
  const [busy, setBusy] = useState<Source | null>(null)
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null)

  const [statSort, setStatSort] = useState<'games' | 'winRate'>('games')
  const [focus, setFocus] = useState<'all' | 'prep' | 'noprep'>('all')
  const [showAllGames, setShowAllGames] = useState(false)
  const gamesRef = useRef<HTMLElement | null>(null)

  // ---- requesting an opening straight from the page -----------------------
  // `requestTarget` is the one inline panel that is open. `requestedByEco` is
  // every live request this person has, by ECO, so a row reads "requested",
  // "accepted" or "shipped" the moment it changes — and still does after a
  // reload. Declined ones are left out: those can be asked for again.
  const [requestTarget, setRequestTarget] = useState<RequestTarget | null>(null)
  const [requestedByEco, setRequestedByEco] = useState<Map<string, OpeningRequest>>(() => new Map())
  const panelRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [g, st] = await Promise.all([
        api.getGames(500),
        api.syncStatus().catch(() => ({ syncs: [] as SyncRow[] })),
      ])
      setGames(g)
      setSyncs(st.syncs)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Requests already in the queue, so a pending opening never looks
  // requestable again. Failure is silent: the page still works without it.
  const loadMine = useCallback(async () => {
    try {
      const { requests } = await api.myRequests()
      const next = new Map<string, OpeningRequest>()
      // Oldest first, so the newest live request for an ECO is the one kept.
      for (const r of [...requests].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
        if (!r.eco || !REQUEST_STATUS[r.status]) continue
        next.set(r.eco.toUpperCase(), r)
      }
      setRequestedByEco(next)
    } catch {
      /* signed out or API down: no marks to add */
    }
  }, [])

  useEffect(() => {
    void loadMine()
  }, [loadMine])

  // Keep the inputs in sync if settings arrive from the server later.
  useEffect(() => {
    if (settings.chesscomUsername) setChesscom((v) => v || settings.chesscomUsername)
    if (settings.lichessUsername) setLichess((v) => v || settings.lichessUsername)
  }, [settings.chesscomUsername, settings.lichessUsername])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(t)
  }, [toast])

  const runSync = async (source: Source, months: number) => {
    const username = (source === 'chess.com' ? chesscom : lichess).trim()
    if (!username) {
      setToast({ ok: false, text: `Add your ${source} username first.` })
      return
    }
    setBusy(source)
    setToast(null)
    try {
      const res = await api.sync({ source, username, months })
      void updateSettings(
        source === 'chess.com' ? { chesscomUsername: username } : { lichessUsername: username },
      )
      setToast({
        ok: true,
        text: `${res.imported} new game${res.imported === 1 ? '' : 's'} from ${source}${
          res.skipped ? `, ${res.skipped} already saved` : ''
        }`,
      })
      await load()
    } catch (e) {
      setToast({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(null)
    }
  }

  /* ----------------------------------------------------------- the URL */

  // The URL is the only copy of the view. Nothing mirrors it in state, so a
  // reload restores exactly what was on screen.
  const colorParam = searchParams.get('color')
  const color = parseColor(colorParam)
  const openingSlug = searchParams.get('opening') ?? ''

  /**
   * Change one or both filters without touching the rest of the query string.
   * An empty value or `all` removes the key. Pushes by default, so back works.
   */
  const patchParams = useCallback(
    (patch: ParamPatch, replace = false) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(patch)) {
            if (!v || v === 'all') next.delete(k)
            else next.set(k, v)
          }
          return next
        },
        { replace },
      )
    },
    [setSearchParams],
  )

  /* ------------------------------------------------------------ summary */

  // The band above the rail: every game, unfiltered.
  const summary = useMemo(() => {
    const total = games.length
    const wins = games.filter((g) => g.userResult === 'win').length
    const draws = games.filter((g) => g.userResult === 'draw').length
    return { total, wins, draws, losses: total - wins - draws, winRate: pct(wins, total) }
  }, [games])

  /* ---------------------------------------------------- matching */

  // Every game, matched once, through the shared matcher.
  const matching = useMemo(() => matchAllGames(games), [games])
  const matchById = useMemo(
    () => new Map(matching.matched.map((m) => [m.game.id, m] as const)),
    [matching],
  )

  /**
   * Which library opening a row belongs to: the opening most of that row's
   * games matched. A row whose games matched nothing has no prep.
   */
  const openingForRow = useMemo(() => {
    const tally = new Map<string, Map<string, { opening: Opening; n: number }>>()
    for (const m of matching.matched) {
      const key = rowKey(m.game.eco, m.game.openingName)
      const byOpening = tally.get(key) ?? new Map()
      const hit = byOpening.get(m.opening.id) ?? { opening: m.opening, n: 0 }
      hit.n++
      byOpening.set(m.opening.id, hit)
      tally.set(key, byOpening)
    }
    const out = new Map<string, Opening>()
    for (const [key, byOpening] of tally) {
      const best = [...byOpening.values()].sort((a, b) => b.n - a.n)[0]
      if (best) out.set(key, best.opening)
    }
    return out
  }, [matching])

  /** The one rule for "covered": the matcher found a library opening AND it is
   *  the same family by distinctive word. ECO families alone are too coarse —
   *  the matcher pairs B02 Alekhine with B01 Scandinavian — and a name prefix
   *  is too strict: "Sicilian Defense: Alapin" is covered by "Sicilian Najdorf". */
  const covers = useCallback(
    (opening: Opening | null, name: string) =>
      !!opening && name.length > 0 && familyToken(opening.name) === familyToken(name),
    [],
  )

  /* ------------------------------------------------------------ filters */

  // Every row, regardless of color, so `?color=black&opening=<a White row>`
  // still resolves to something to show.
  const allRows = useMemo(
    () => aggregateRows(games, matchById, openingForRow, covers),
    [games, matchById, openingForRow, covers],
  )

  // "In your book" counts what the table calls covered: a matched game whose
  // row is covered. A "No prep" row is not coverage, whatever the matcher says.
  const coveredGames = useMemo(() => {
    const coveredKeys = new Set(allRows.filter((r) => r.covered).map((r) => r.key))
    return matching.matched.filter((m) => coveredKeys.has(rowKey(m.game.eco, m.game.openingName))).length
  }, [allRows, matching])
  const prepCoverage = pct(coveredGames, games.length)

  const rowsBySlug = useMemo(() => {
    const m = new Map<string, Row>()
    for (const r of allRows) if (!m.has(r.slug)) m.set(r.slug, r)
    return m
  }, [allRows])

  const filter = useMemo<GameFilter | null>(() => {
    const r = openingSlug ? rowsBySlug.get(openingSlug) : undefined
    if (!r) return null
    return {
      key: r.key,
      slug: r.slug,
      label: r.openingName || r.opening?.name || r.eco,
      opening: r.opening,
      covered: r.covered,
    }
  }, [openingSlug, rowsBySlug])

  // A filter that names nothing is dropped from the URL, so the URL never
  // claims a view the page is not showing. It only fires while a bad value is
  // present, and the patch removes it, so it cannot loop.
  useEffect(() => {
    if (loading || error) return
    const badColor = colorParam !== null && !color
    const badOpening = !!openingSlug && !rowsBySlug.has(openingSlug)
    if (!badColor && !badOpening) return
    patchParams({ ...(badColor ? { color: null } : {}), ...(badOpening ? { opening: null } : {}) }, true)
  }, [loading, error, colorParam, color, openingSlug, rowsBySlug, patchParams])

  const setColorFilter = (next: Color | null) => {
    if (next === color) return
    setShowAllGames(false)
    patchParams({ color: next })
  }

  /** Click a row (or its games count) to filter the games list; again to clear. */
  const toggleFilter = (r: Row) => {
    setShowAllGames(false)
    if (filter?.slug === r.slug) {
      patchParams({ opening: null })
      return
    }
    patchParams({ opening: r.slug })
    window.setTimeout(() => gamesRef.current?.scrollIntoView({ block: 'start' }), 0)
  }

  const clearOpening = () => {
    setShowAllGames(false)
    patchParams({ opening: null })
  }

  const clearAll = () => {
    setShowAllGames(false)
    patchParams({ color: null, opening: null })
  }

  /** Whether the filtered row is covered, by the page's one rule (`covers`). */
  const openingCarriesRow = !!filter?.covered

  /**
   * The opening filter applied to any list of games, the one way: through the
   * library opening when it carries the row's name, else by the row's own key.
   * Newest first either way.
   */
  const inOpening = useCallback(
    (list: GameRecord[]): { game: GameRecord; match: MatchedGame | null }[] => {
      if (filter?.opening && openingCarriesRow) {
        return gamesForOpening(filter.opening, list).map((m) => ({ game: m.game, match: m }))
      }
      const sorted = [...list].sort((a, b) => b.playedAt - a.playedAt)
      const pick = filter ? sorted.filter((g) => rowKey(g.eco, g.openingName) === filter.key) : sorted
      return pick.map((g) => ({ game: g, match: matchById.get(g.id) ?? null }))
    },
    [filter, openingCarriesRow, matchById],
  )

  const colorGames = useMemo(
    () => (color ? games.filter((g) => g.userColor === color) : games),
    [games, color],
  )

  // How the current view reads in a sentence: "as Black in Alekhine Defense".
  const scopeIn = [color ? `as ${COLOR_NAME[color]}` : '', filter ? `in ${filter.label}` : '']
    .filter(Boolean)
    .join(' ')

  /* ------------------------------------------------------------ by color */

  // Both colors, always — the color filter only marks one of them. The
  // opening filter does narrow them, so the numbers answer "as White, in X".
  const byColor = useMemo(
    () =>
      (['white', 'black'] as const).map((c) => {
        const list = inOpening(games.filter((g) => g.userColor === c)).map((x) => x.game)
        const wins = list.filter((g) => g.userResult === 'win').length
        const draws = list.filter((g) => g.userResult === 'draw').length
        const top = aggregateRows(list, matchById, openingForRow, covers)
          .sort((a, b) => b.games - a.games || b.winRate - a.winRate)
          .slice(0, TOP_PER_COLOR)
        return {
          color: c,
          games: list.length,
          wins,
          draws,
          losses: list.length - wins - draws,
          winRate: pct(wins, list.length),
          top,
        }
      }),
    [games, inOpening, matchById, openingForRow, covers],
  )

  /* -------------------------------------------------------- most played */

  // Families rather than rows: "Sicilian Defense: Alapin" and "Sicilian
  // Defense: Bowdler" are one thing you play. Counted over every game, both
  // colors, so the headline is your most played, full stop.
  const families = useMemo<Family[]>(() => {
    type Group = { labels: Map<string, number>; ecos: Map<string, number>; list: GameRecord[] }
    const groups = new Map<string, Group>()
    for (const g of games) {
      const name = g.openingName.trim()
      const eco = g.eco.trim().toUpperCase()
      if (!name && !eco) continue
      const label = name.split(':')[0].trim() || eco
      const key = familyNorm(label) || `eco-${eco.toLowerCase()}`
      const grp: Group = groups.get(key) ?? { labels: new Map(), ecos: new Map(), list: [] }
      grp.labels.set(label, (grp.labels.get(label) ?? 0) + 1)
      if (eco) grp.ecos.set(eco, (grp.ecos.get(eco) ?? 0) + 1)
      grp.list.push(g)
      groups.set(key, grp)
    }

    const mostOf = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''

    const out: Family[] = []
    for (const [key, { labels, ecos, list }] of groups) {
      const label = mostOf(labels)
      const wins = list.filter((g) => g.userResult === 'win').length
      const losses = list.filter((g) => g.userResult === 'loss').length
      const white = list.filter((g) => g.userColor === 'white').length
      const black = list.length - white

      let newest = list[0]
      let newestLeft: MatchedGame | null = null
      for (const g of list) {
        if (g.playedAt > newest.playedAt) newest = g
        const m = matchById.get(g.id)
        if (m?.deviation && (!newestLeft || g.playedAt > newestLeft.game.playedAt)) newestLeft = m
      }
      const { fen, caption } = samplePosition(newest, newestLeft)

      // The library opening the matcher put the family's games in — the one
      // that carries the family's name if any does, else the most frequent —
      // judged by the same `covers` rule as the table.
      const tally = new Map<string, { opening: Opening; n: number }>()
      for (const g of list) {
        const m = matchById.get(g.id)
        if (!m) continue
        const hit = tally.get(m.opening.id) ?? { opening: m.opening, n: 0 }
        hit.n++
        tally.set(m.opening.id, hit)
      }
      const ranked = [...tally.values()].sort((a, b) => b.n - a.n)
      const best = ranked.find((t) => covers(t.opening, label)) ?? ranked[0] ?? null
      const libraryOpening = best?.opening ?? null
      const inBookGames = best?.n ?? 0

      out.push({
        key,
        label,
        eco: mostOf(ecos),
        games: list.length,
        wins,
        losses,
        draws: list.length - wins - losses,
        winRate: pct(wins, list.length),
        white,
        black,
        side: black > white ? 'black' : 'white',
        fen,
        caption,
        libraryOpening,
        inBookGames,
        status: covers(libraryOpening, label) && inBookGames > 0 ? 'in-book' : 'not-in-book',
      })
    }
    return out.sort((a, b) => b.games - a.games || a.label.localeCompare(b.label))
  }, [games, matchById, covers])

  const hero = families[0] ?? null
  const topFamilies = families.slice(0, TOP_FAMILIES)

  /* --------------------------------------------------- openings table */

  const tableRows = useMemo(() => {
    const rows = aggregateRows(colorGames, matchById, openingForRow, covers)
    const filtered = rows.filter((r) =>
      focus === 'all' ? true : focus === 'prep' ? r.covered : !r.covered,
    )
    return filtered.sort((a, b) =>
      statSort === 'games' ? b.games - a.games || b.winRate - a.winRate : b.winRate - a.winRate || b.games - a.games,
    )
  }, [colorGames, matchById, openingForRow, covers, statSort, focus])

  /* -------------------------------------------------------- games list */

  const listedGames = useMemo(() => inOpening(colorGames), [inOpening, colorGames])
  const shownGames = showAllGames ? listedGames : listedGames.slice(0, GAMES_PREVIEW)

  /**
   * Which side this person actually played in an ECO. The request form starts
   * on that side rather than always on White, so the ask matches the games.
   */
  const sideFor = useCallback(
    (eco: string): 'white' | 'black' => {
      const inEco = games.filter((g) => g.eco.trim().toUpperCase() === eco.trim().toUpperCase())
      const white = inEco.filter((g) => g.userColor === 'white').length
      const black = inEco.filter((g) => g.userColor === 'black').length
      return black > white ? 'black' : 'white'
    },
    [games],
  )

  // Land the panel in view on a phone, where the block sits well below the fold.
  const revealPanel = () => window.setTimeout(() => panelRef.current?.scrollIntoView({ block: 'nearest' }), 0)

  const openRequest = (row: Row) => {
    const eco = row.eco.trim().toUpperCase()
    if (!eco) return
    setRequestTarget({
      origin: 'table',
      key: row.key,
      eco,
      openingName: row.openingName || eco,
      games: row.games,
      wins: row.wins,
      winRate: row.winRate,
      // Filtered to one color, the numbers are that color's, so is the side.
      side: color ?? sideFor(eco),
    })
    revealPanel()
  }

  const openFamilyRequest = (f: Family, origin: 'hero' | 'family') => {
    if (!f.eco) return
    setRequestTarget({
      origin,
      key: `family:${f.key}`,
      eco: f.eco,
      openingName: f.label,
      games: f.games,
      wins: f.wins,
      winRate: f.winRate,
      side: f.side,
      reason: `${f.label} · ${f.eco} · ${plural(f.games, 'game')} · ${f.winRate}% — not in the book`,
    })
    revealPanel()
  }

  const onRequested = (eco: string, request?: OpeningRequest) => {
    if (request) setRequestedByEco((prev) => new Map(prev).set(eco.toUpperCase(), request))
    // A 409 means one already exists; fetch it so the mark says what it is.
    else void loadMine()
  }

  const requestStatus = (eco: string): string | null => {
    const r = eco ? requestedByEco.get(eco.trim().toUpperCase()) : undefined
    return r ? REQUEST_STATUS[r.status] : null
  }

  /* ------------------------------------------------------ left the book */

  // Only games that actually left a book, in the chosen color, grouped by
  // opening, biggest group first.
  const leftBook = useMemo(() => {
    const groups = new Map<string, { opening: Opening; items: MatchedGame[] }>()
    for (const m of matching.matched) {
      if (!m.deviation) continue
      if (color && m.game.userColor !== color) continue
      const g = groups.get(m.opening.id) ?? { opening: m.opening, items: [] }
      g.items.push(m)
      groups.set(m.opening.id, g)
    }
    const out = [...groups.values()]
    for (const g of out) g.items.sort((a, b) => b.game.playedAt - a.game.playedAt)
    return out.sort((a, b) => b.items.length - a.items.length || a.opening.name.localeCompare(b.opening.name))
  }, [matching, color])
  const leftBookTotal = leftBook.reduce((n, g) => n + g.items.length, 0)

  /* ----------------------------------------------------------- render */

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 font-serif text-[14px] text-ink-3">
        <Spinner /> Loading your games…
      </div>
    )
  }

  if (error && games.length === 0) {
    return (
      <div className="border-t border-rule-2">
        <EmptyState
          title="Couldn't reach the API"
          body={`Your games live in the local server, and it isn't answering (${error}). Start it with “node server/index.js” and reload.`}
          action={
            <button type="button" onClick={() => void load()} className="btn-ghost">
              Try again
            </button>
          }
        />
      </div>
    )
  }

  if (games.length === 0) {
    return (
      <div className="max-w-2xl">
        <h1 className="font-serif text-[clamp(28px,4vw,40px)] text-ink">My games</h1>
        <div className="mt-6 border-t border-rule-2">
          <EmptyState
            title="No games imported yet"
            body="Pull your real games from chess.com or lichess. We'll show which openings you actually play, your win rate in each, and where you leave your book."
          />

          <div className="grid gap-6 border-t border-rule pt-5 sm:grid-cols-2">
            <ImportField
              label="chess.com"
              hint="Your chess.com username"
              value={chesscom}
              onChange={setChesscom}
              source="chess.com"
              busy={busy === 'chess.com'}
              onSync={runSync}
            />
            <ImportField
              label="lichess"
              hint="Your lichess username"
              value={lichess}
              onChange={setLichess}
              source="lichess"
              busy={busy === 'lichess'}
              onSync={runSync}
            />
          </div>

          {toast && <ToastLine ok={toast.ok} text={toast.text} />}

          {syncs.length > 0 && (
            <div className="mt-6 border-t border-rule pt-3">
              <p className="label mb-1.5">Previous imports</p>
              {syncs.slice(0, 3).map((s) => (
                <p key={`${s.source}-${s.importedAt}`} className="font-serif text-[13px] text-ink-3">
                  {s.source}, {s.username || 'unknown'}, {s.games} games, {fmtDateTime(s.importedAt)}
                </p>
              ))}
            </div>
          )}

          <p className="diagram-caption mt-5">
            Nothing leaves your machine. Games are stored in your local SQLite file.
          </p>
        </div>
      </div>
    )
  }

  const summaryCells: { label: string; value: string; sub: string; tone: 'good' | 'neutral' | 'bad' }[] = [
    {
      label: 'Games',
      value: String(summary.total),
      sub: `${summary.wins} won, ${summary.losses} lost, ${summary.draws} drawn`,
      tone: 'neutral',
    },
    { label: 'Win rate', value: `${summary.winRate}%`, sub: 'all games', tone: rateTone(summary.winRate) },
    {
      label: 'In your book',
      value: `${prepCoverage}%`,
      sub: `${coveredGames} of ${plural(summary.total, 'game')}`,
      tone: 'neutral',
    },
  ]

  const activeCount = (color ? 1 : 0) + (filter ? 1 : 0)

  /**
   * Where a family stands against the library, as one line. In the book links
   * to the study page; not in the book offers the request, or says where the
   * existing request is — never a second button for the same ECO.
   */
  const bookLine = (f: Family, origin: 'hero' | 'family') => {
    const lib = f.libraryOpening
    const big = origin === 'hero'
    const text = big ? 'font-serif text-[15px] leading-[1.6] text-ink-2' : 'font-sans text-[12.5px] text-ink-3'
    // `status` is decided by `covers`, the same rule as the table: a library
    // opening that does not carry the family's name is not the book.
    if (f.status === 'in-book' && lib) {
      return (
        <p className={text}>
          In the book:{' '}
          <Link
            to={`/opening/${lib.id}`}
            className="text-forest underline underline-offset-2 hover:no-underline"
          >
            {lib.name}
          </Link>
          {`, reached your prep in ${f.inBookGames} of ${plural(f.games, 'game')}.`}
        </p>
      )
    }
    const status = requestStatus(f.eco)
    const open = requestTarget?.origin === origin && requestTarget.key === `family:${f.key}`
    return (
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${text}`}>
        <span className={big ? 'font-medium text-clay' : 'text-clay'}>Not in the book.</span>
        {status ? (
          <span className="font-sans text-[12px] text-moss">{status}</span>
        ) : f.eco ? (
          <button
            type="button"
            onClick={() => (open ? setRequestTarget(null) : openFamilyRequest(f, origin))}
            aria-expanded={open}
            aria-controls={PANEL_ID[origin]}
            aria-label={
              open
                ? `Close the request for ${f.label}`
                : `Request ${f.label}, ${f.eco}, played in ${plural(f.games, 'game')}`
            }
            className={
              big
                ? 'btn-ghost !min-h-9 !px-3 !py-1'
                : 'inline-flex min-h-6 cursor-pointer items-center font-sans text-[12.5px] text-forest underline decoration-dotted underline-offset-2 hover:decoration-solid'
            }
          >
            {open ? 'Close' : 'Request it'}
          </button>
        ) : null}
      </div>
    )
  }

  const familyPanel = (origin: 'hero' | 'family') =>
    requestTarget && requestTarget.origin === origin ? (
      <div id={PANEL_ID[origin]} ref={panelRef}>
        <RequestPanel
          key={requestTarget.key}
          target={requestTarget}
          onCancel={() => setRequestTarget(null)}
          onSent={onRequested}
        />
      </div>
    ) : null

  return (
    <div className="flex flex-col gap-10">
      {/* -------------------------------------------------------- head */}
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-serif text-[clamp(28px,4vw,40px)] text-ink">My games</h1>
          <p className="prose mt-2 font-serif text-[18px] leading-[1.6] text-ink-2">
            {summary.total} {summary.total === 1 ? 'game' : 'games'} imported, and {prepCoverage}% of them
            were played in an opening your repertoire covers.
          </p>
        </div>
        <div className="flex w-full items-center gap-2 md:ml-auto md:w-auto">
          <button type="button" onClick={() => void load()} className="btn-quiet" aria-label="Refresh games">
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void runSync('chess.com', 6)}
            disabled={busy !== null}
            className="btn-primary"
          >
            {busy === 'chess.com' && <Spinner className="!border-paper/30 !border-t-paper" />}
            Import games
          </button>
        </div>
      </div>

      {toast && <ToastLine ok={toast.ok} text={toast.text} />}

      {/* ----------------------------------------------------- summary */}
      {/* Three numbers, every game, before any filter. */}
      <section aria-label="Summary" className="-mt-4 grid grid-cols-2 border-y border-rule-2 sm:grid-cols-3">
        {summaryCells.map((c, i) => (
          <div
            key={c.label}
            className={[
              'min-w-0 border-rule px-4 py-3 sm:first:pl-0',
              i === 0 ? 'border-r border-b sm:border-b-0' : '',
              i === 1 ? 'border-b sm:border-r sm:border-b-0' : '',
              i === 2 ? 'col-span-2 sm:col-span-1' : '',
            ].join(' ')}
          >
            <span className="label">{c.label}</span>
            <p className={`font-serif text-[28px] leading-[1.15] font-medium tabular-nums ${RATE_TEXT[c.tone]}`}>
              {c.value}
            </p>
            <p className="truncate font-serif text-[13px] text-ink-3">{c.sub}</p>
          </div>
        ))}
      </section>

      {/* ------------------------------------------------- filter rail */}
      {/* It governs everything below it, so it sits above all of it: same
          hairlines and type sizes as a table header, quiet until used. */}
      <section
        aria-label="Filters"
        className="-mt-6 flex flex-col gap-x-6 gap-y-2 border-y border-rule-2 py-2 sm:flex-row sm:flex-wrap sm:items-center"
      >
        <div role="group" aria-label="Filter by color" className="flex items-center gap-x-4">
          <span aria-hidden="true" className="font-sans text-[11.5px] font-medium text-ink-3">
            Color
          </span>
          {(['all', 'white', 'black'] as const).map((c) => {
            const on = (color ?? 'all') === c
            return (
              <button
                key={c}
                type="button"
                onClick={() => setColorFilter(c === 'all' ? null : c)}
                aria-pressed={on}
                className={`${toggleCls(on)} min-h-6`}
              >
                {c === 'all' ? 'All' : COLOR_NAME[c]}
              </button>
            )
          })}
        </div>

        {activeCount === 0 ? (
          <p className="diagram-caption">Showing every game. Pick a color, or a row in the table below.</p>
        ) : (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            {color && (
              <FilterChip
                clearLabel="Clear color filter, show both colors"
                onClear={() => setColorFilter(null)}
              >
                as {COLOR_NAME[color]}
              </FilterChip>
            )}
            {filter && (
              <>
                <FilterChip
                  clearLabel={`Clear opening filter: ${filter.label}, show every opening`}
                  onClear={clearOpening}
                >
                  <span className="font-serif text-[13.5px] text-ink">{filter.label}</span>
                </FilterChip>
                {filter.opening && (
                  <Link
                    to={`/opening/${filter.opening.id}`}
                    className="font-sans text-[12.5px] text-forest underline underline-offset-4"
                  >
                    {openingCarriesRow ? 'Open the study page' : `Closest study page: ${filter.opening.name}`}
                  </Link>
                )}
              </>
            )}
            {activeCount > 1 && (
              <button
                type="button"
                onClick={clearAll}
                aria-label="Clear all filters, show every game"
                className="inline-flex min-h-6 cursor-pointer items-center font-sans text-[12.5px] text-ink-3 underline underline-offset-4 hover:text-ink"
              >
                Clear all
              </button>
            )}
          </div>
        )}
      </section>

      {/* ---------------------------------------------------- by color */}
      {/* Both sides side by side. The color filter marks one rather than
          hiding the other, so this always answers "which am I looking at". */}
      <section aria-labelledby="by-color-heading">
        <div className="border-b border-rule-2 pb-3">
          <h2 id="by-color-heading" className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">
            By color
          </h2>
          <p className="mt-1 font-serif text-[14px] break-words text-ink-3">
            {filter
              ? `Both sides, in ${filter.label}.`
              : 'Every game you imported, split by the side you had.'}
          </p>
        </div>

        <div className="grid lg:grid-cols-2">
          {byColor.map((b, i) => {
            const on = color === b.color
            const name = COLOR_NAME[b.color]
            return (
              <div
                key={b.color}
                className={`min-w-0 border-b border-l-2 border-rule px-3 py-4 sm:px-4 ${
                  i === 0 ? 'lg:border-r' : ''
                } ${on ? 'border-l-forest bg-paper-2' : 'border-l-transparent'}`}
              >
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="font-serif text-[22px] leading-tight font-[550] text-ink">{name}</h3>
                  <span className="label tabular-nums">{plural(b.games, 'game')}</span>
                  <button
                    type="button"
                    onClick={() => setColorFilter(on ? null : b.color)}
                    aria-pressed={on}
                    aria-label={`Show only games as ${name}`}
                    className={`${toggleCls(on)} ml-auto min-h-6`}
                  >
                    {on ? 'Showing' : 'Show only'}
                  </button>
                </div>

                {b.games === 0 ? (
                  <p className="diagram-caption mt-3 break-words">
                    No games as {name}
                    {filter ? ` in ${filter.label}` : ''}.
                  </p>
                ) : (
                  <>
                    <dl className="mt-3 grid max-w-[260px] grid-cols-3 border-y border-rule font-serif tabular-nums">
                      {(
                        [
                          ['W', 'won', b.wins, 'text-moss'],
                          ['L', 'lost', b.losses, 'text-clay'],
                          ['D', 'drawn', b.draws, 'text-ink-3'],
                        ] as const
                      ).map(([k, word, v, tone], j) => (
                        <div key={k} className={`py-1.5 ${j === 0 ? 'pr-2' : 'border-l border-rule px-2'}`}>
                          <dt className="font-sans text-[11.5px] font-medium text-ink-3">
                            <span aria-hidden="true">{k}</span>
                            <span className="sr-only">{word}</span>
                          </dt>
                          <dd className={`text-[18px] leading-tight ${tone}`}>{v}</dd>
                        </div>
                      ))}
                    </dl>

                    <div className="mt-3 flex max-w-[320px] items-center gap-3">
                      <span className="label shrink-0">Win rate</span>
                      <Progress value={b.winRate} tone={rateTone(b.winRate) === 'bad' ? 'bad' : 'accent'} />
                      <span
                        className={`w-10 shrink-0 text-right font-serif text-[15px] tabular-nums ${
                          RATE_TEXT[rateTone(b.winRate)]
                        }`}
                      >
                        {b.winRate}%
                      </span>
                    </div>

                    <p className="label mt-4">Most played as {name}</p>
                    <ul>
                      {b.top.map((r) => {
                        // the one rule: only a covered row links to the book
                        const lib = r.covered ? r.opening : null
                        const label = lib?.name ?? (r.openingName || r.eco || 'Unclassified')
                        const sel = filter?.slug === r.slug
                        const sample = lib ? null : samplePosition(r.newest, r.newestLeft)
                        return (
                          <li key={r.key} className="flex gap-3 border-b border-rule py-2.5 last:border-b-0">
                            <figure className="m-0 flex w-[56px] shrink-0 flex-col items-center sm:w-[64px]">
                              {lib ? (
                                <OpeningPreview opening={lib} size="xs" />
                              ) : (
                                <BoardPreview fen={sample!.fen} orientation={b.color} size="xs" />
                              )}
                              <figcaption className="diagram-caption mt-1 text-center !text-[11px] !leading-tight break-words">
                                {sample ? sample.caption : 'your book'}
                              </figcaption>
                            </figure>
                            <div className="min-w-0 flex-1">
                              {lib ? (
                                <Link
                                  to={`/opening/${lib.id}`}
                                  className="font-serif text-[15px] break-words text-forest underline-offset-2 hover:underline focus-visible:underline"
                                >
                                  {r.openingName || lib.name}
                                </Link>
                              ) : (
                                <p className="font-serif text-[15px] break-words text-ink">
                                  {r.openingName || r.eco || 'Unclassified'}
                                </p>
                              )}
                              <p className="font-serif text-[13px] text-ink-3 tabular-nums">
                                {r.eco ? `${r.eco} · ` : ''}
                                {plural(r.games, 'game')} ·{' '}
                                <span className={RATE_TEXT[rateTone(r.winRate)]}>{r.winRate}%</span>
                              </p>
                              <button
                                type="button"
                                onClick={() => toggleFilter(r)}
                                aria-pressed={sel}
                                aria-label={`Show only your games in ${label}`}
                                className={`${toggleCls(sel)} mt-1 inline-flex min-h-6 items-center !text-[12.5px]`}
                              >
                                {sel ? 'Showing these games' : 'Show these games'}
                              </button>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* ------------------------------------------------- most played */}
      {/* The page's second headline: the opening you actually live in, and
          whether the book has it. If it does not, asking is one click away.
          Counted over every game, so the filter rail does not move it. */}
      {hero && (
        <section aria-labelledby="most-played-heading" className="border-t-2 border-ink pt-5">
          <div className="grid gap-5 md:grid-cols-[auto_minmax(0,1fr)] md:gap-8">
            <figure className="m-0 flex flex-col items-start">
              <BoardPreview fen={hero.fen} orientation={hero.side} size="md" />
              <figcaption className="diagram-caption mt-1.5 max-w-[112px]">
                {hero.caption}, the position you keep reaching
              </figcaption>
            </figure>
            <div className="min-w-0">
              <p className="label">Your most played</p>
              <h2
                id="most-played-heading"
                className="mt-1 font-serif text-[clamp(22px,3.4vw,30px)] leading-[1.15] font-[550] break-words text-ink"
              >
                {hero.label}
              </h2>
              <p className="mt-1.5 font-sans text-[12.5px] text-ink-3 tabular-nums">
                {hero.eco ? `ECO ${hero.eco} · ` : ''}
                {plural(hero.games, 'game')} · {sideSplit(hero)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                <span className="flex gap-x-4 font-serif text-[15px] tabular-nums">
                  <span className="text-moss">
                    {hero.wins} <span className="text-[12px] text-ink-3">W</span>
                  </span>
                  <span className="text-clay">
                    {hero.losses} <span className="text-[12px] text-ink-3">L</span>
                  </span>
                  <span className="text-ink-3">
                    {hero.draws} <span className="text-[12px]">D</span>
                  </span>
                </span>
                <div className="flex w-full max-w-[240px] items-center gap-3">
                  <Progress value={hero.winRate} tone={rateTone(hero.winRate) === 'bad' ? 'bad' : 'accent'} />
                  <span
                    className={`w-10 shrink-0 text-right font-serif text-[15px] tabular-nums ${
                      RATE_TEXT[rateTone(hero.winRate)]
                    }`}
                  >
                    {hero.winRate}%
                  </span>
                </div>
              </div>
              <div className="mt-3">{bookLine(hero, 'hero')}</div>
            </div>
          </div>
          {familyPanel('hero') && <div className="mt-4">{familyPanel('hero')}</div>}

          {topFamilies.length > 1 && (
            <div className="mt-8">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-rule-2 pb-2">
                <h3 className="font-serif text-[17px] leading-tight font-[550] text-ink">
                  Your {NUMBER_WORD[topFamilies.length]} most played
                </h3>
                <span className="diagram-caption">by opening family, all your games, both colors</span>
              </div>
              <ol>
                {topFamilies.map((f, i) => {
                  const open = requestTarget?.origin === 'family' && requestTarget.key === `family:${f.key}`
                  return (
                    <li
                      key={f.key}
                      id={`family-row-${f.key}`}
                      className={`flex items-start gap-3 border-b border-rule py-3 ${open ? 'bg-paper-2' : ''}`}
                    >
                      <span className="w-5 shrink-0 text-right font-serif text-[14px] leading-[1.5] text-ink-3 tabular-nums">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-[15px] leading-[1.4] break-words text-ink">
                          {f.label}
                          {f.eco && (
                            <span className="ml-2 text-[13px] whitespace-nowrap text-ink-3 tabular-nums">{f.eco}</span>
                          )}
                        </p>
                        <p className="mt-0.5 font-serif text-[13px] text-ink-3 tabular-nums">
                          {plural(f.games, 'game')} · <span className="text-moss">{f.wins}</span>
                          <span className="text-[11.5px]"> W </span>
                          <span className="text-clay">{f.losses}</span>
                          <span className="text-[11.5px]"> L </span>
                          {f.draws}
                          <span className="text-[11.5px]"> D</span> ·{' '}
                          <span className={RATE_TEXT[rateTone(f.winRate)]}>{f.winRate}%</span>
                        </p>
                        <div className="mt-1">{bookLine(f, 'family')}</div>
                      </div>
                      <div className="hidden w-[140px] shrink-0 items-center gap-3 pt-2 sm:flex">
                        <Progress value={f.winRate} tone={rateTone(f.winRate) === 'bad' ? 'bad' : 'accent'} />
                        <span className="w-9 shrink-0 text-right font-serif text-[13px] tabular-nums">
                          {f.winRate}%
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ol>
              {/* The open row's panel, after the list rather than in it, so the
                  list still holds exactly the families the heading counts. */}
              {familyPanel('family') && <div className="border-b border-rule">{familyPanel('family')}</div>}
            </div>
          )}
        </section>
      )}

      {/* -------------------------------------------------- openings */}
      <section>
        <div className="flex flex-col gap-3 border-b border-rule-2 pb-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">
              Your openings{color ? ` as ${COLOR_NAME[color]}` : ''}
            </h2>
            <p className="mt-1 max-w-[60ch] font-serif text-[14px] leading-normal text-ink-3">
              Openings from your real games. “No prep” means nothing in your repertoire covers it, and
              that is the cheapest rating points you will ever find.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1">
            {(['all', 'prep', 'noprep'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFocus(f)}
                aria-pressed={focus === f}
                className={toggleCls(focus === f)}
              >
                {f === 'all' ? 'All' : f === 'prep' ? 'In book' : 'No prep'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setStatSort((v) => (v === 'games' ? 'winRate' : 'games'))}
              className="cursor-pointer font-sans text-[13px] text-ink-3 underline underline-offset-4 hover:text-ink"
              title="Toggle sort"
            >
              {statSort === 'games' ? 'Sorted by games' : 'Sorted by win rate'}
            </button>
          </div>
        </div>

        {tableRows.length === 0 ? (
          <EmptyState
            title="No openings match"
            body={
              color
                ? `None of your games as ${COLOR_NAME[color]} fit this filter. Try the other color, another filter, or re-import.`
                : 'Either your imported games did not come with opening classification, or this filter hides them all. Try another filter, or re-import.'
            }
          />
        ) : (
          <>
            <table className="tbl hidden sm:table">
              <thead>
                <tr>
                  <th className="w-px">
                    <span className="sr-only">Position</span>
                  </th>
                  <th>ECO</th>
                  <th>Opening</th>
                  <th className="text-right">Games</th>
                  <th className="text-right">W</th>
                  <th className="text-right">L</th>
                  <th className="text-right">D</th>
                  <th className="w-[180px]">Win rate</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((r) => {
                  const eco = r.eco.trim().toUpperCase()
                  const already = !!eco && requestedByEco.has(eco) ? requestStatus(eco) : null
                  const open = requestTarget?.origin === 'table' && requestTarget.key === r.key
                  const selected = filter?.slug === r.slug
                  // the one rule: a row the library opening does not carry is "no prep"
                  const lib = r.covered ? r.opening : null
                  const label = lib?.name ?? (r.openingName || r.eco)
                  return (
                    <tr
                      key={r.key}
                      id={`table-row-${r.slug}`}
                      onClick={(e) => {
                        // The name, the request button and the count are their
                        // own controls; anywhere else on the row filters.
                        if ((e.target as HTMLElement).closest('a, button')) return
                        toggleFilter(r)
                      }}
                      className={`cursor-pointer [&>td]:align-middle [&>td:first-child]:border-l-2 ${
                        selected || open ? 'bg-paper-2' : ''
                      } ${selected ? '[&>td:first-child]:border-l-forest' : '[&>td:first-child]:border-l-transparent'}`}
                    >
                      <td className="!py-3 !pr-1">
                        {lib && <OpeningPreview opening={lib} size="sm" />}
                      </td>
                      <td className="tabular-nums text-ink-3">{r.eco}</td>
                      <td className="min-w-0">
                        {lib ? (
                          <>
                            <Link
                              to={`/opening/${lib.id}`}
                              className="text-[15px] text-forest underline-offset-2 hover:underline focus-visible:underline"
                            >
                              {r.openingName || lib.name}
                            </Link>
                            <span className="ml-2 font-sans text-[12px] whitespace-nowrap text-moss">
                              in your repertoire
                            </span>
                            {r.openingName && r.openingName !== lib.name && (
                              <p className="diagram-caption">studied as {lib.name}</p>
                            )}
                          </>
                        ) : (
                          <NoPrepRowButton
                            name={r.openingName || 'Untitled variation'}
                            eco={r.eco}
                            games={r.games}
                            status={already}
                            expanded={open}
                            onClick={() => (open ? setRequestTarget(null) : openRequest(r))}
                          />
                        )}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => toggleFilter(r)}
                          aria-pressed={selected}
                          aria-label={`Show only your games in ${label}`}
                          className={`${toggleCls(selected)} !font-serif !text-[14px] tabular-nums`}
                        >
                          {r.games}
                        </button>
                      </td>
                      <td className="text-right tabular-nums text-moss">{r.wins}</td>
                      <td className="text-right tabular-nums text-clay">{r.losses}</td>
                      <td className="text-right tabular-nums text-ink-3">{r.draws}</td>
                      <td>
                        <div className="flex items-center gap-3">
                          <Progress value={r.winRate} tone={rateTone(r.winRate) === 'bad' ? 'bad' : 'accent'} />
                          <span className="w-9 shrink-0 text-right tabular-nums">{r.winRate}%</span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <ul className="sm:hidden">
              {tableRows.map((r) => {
                const eco = r.eco.trim().toUpperCase()
                const already = !!eco && requestedByEco.has(eco) ? requestStatus(eco) : null
                const open = requestTarget?.origin === 'table' && requestTarget.key === r.key
                const selected = filter?.slug === r.slug
                // the one rule: a row the library opening does not carry is "no prep"
                const lib = r.covered ? r.opening : null
                const label = lib?.name ?? (r.openingName || r.eco)
                return (
                <li
                  key={r.key}
                  id={`list-row-${r.slug}`}
                  className={`flex gap-3 border-b border-l-2 border-rule py-3 pl-2 ${
                    selected ? 'border-l-forest bg-paper-2' : 'border-l-transparent'
                  }`}
                >
                  {lib && <OpeningPreview opening={lib} size="sm" className="mt-0.5" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      {lib ? (
                        <Link
                          to={`/opening/${lib.id}`}
                          className="min-w-0 flex-1 font-serif text-[15px] break-words text-forest underline-offset-2 hover:underline focus-visible:underline"
                        >
                          {r.openingName || lib.name}
                        </Link>
                      ) : (
                        <span className="min-w-0 flex-1 font-serif text-[15px] break-words text-ink">
                          {r.openingName || '—'}
                        </span>
                      )}
                      <span className="shrink-0 font-serif text-[13px] text-ink-3 tabular-nums">{r.eco}</span>
                    </div>
                    <div className="mt-0.5 font-sans text-[12px]">
                      {lib ? (
                        <span className="text-moss">in your repertoire</span>
                      ) : (
                        <NoPrepRowButton
                          name={r.openingName || 'Untitled variation'}
                          eco={r.eco}
                          games={r.games}
                          status={already}
                          expanded={open}
                          stacked
                          onClick={() => (open ? setRequestTarget(null) : openRequest(r))}
                        />
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-serif text-[14px] tabular-nums">
                      <span className="text-moss">
                        {r.wins} <span className="text-[12px] text-ink-3">W</span>
                      </span>
                      <span className="text-clay">
                        {r.losses} <span className="text-[12px] text-ink-3">L</span>
                      </span>
                      <span className="text-ink-3">
                        {r.draws} <span className="text-[12px]">D</span>
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <Progress value={r.winRate} tone={rateTone(r.winRate) === 'bad' ? 'bad' : 'accent'} />
                      <span className="w-9 shrink-0 text-right font-serif text-[13px] tabular-nums">
                        {r.winRate}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFilter(r)}
                      aria-pressed={selected}
                      aria-label={`Show only your games in ${label}`}
                      className={`${toggleCls(selected)} mt-2 inline-flex min-h-9 items-center`}
                    >
                      {selected ? 'Showing' : 'Show'} {r.games} {r.games === 1 ? 'game' : 'games'}
                    </button>
                  </div>
                </li>
                )
              })}
            </ul>

            {/* One panel for the table and the phone list alike, after both
                rather than inside either, so neither gains a row that is not
                an opening. Its heading names the opening it is for. */}
            {requestTarget?.origin === 'table' && (
              <div id={PANEL_ID.table} ref={panelRef} className="border-b border-rule">
                <RequestPanel
                  key={requestTarget.key}
                  target={requestTarget}
                  onCancel={() => setRequestTarget(null)}
                  onSent={onRequested}
                />
              </div>
            )}
          </>
        )}
      </section>

      {/* ------------------------------------------------------ games */}
      {/* The same two filters, so this list is always exactly what the
          heading says it is. */}
      <section ref={gamesRef} aria-labelledby="games-heading" className="scroll-mt-4">
        <div className="flex items-end gap-3 border-b border-rule-2 pb-3">
          <div className="min-w-0 flex-1">
            <h2 id="games-heading" className="font-serif text-[20px] leading-[1.25] font-[550] break-words text-ink">
              {scopeIn ? `Games ${scopeIn}` : 'Recent games'}
            </h2>
            <p className="mt-1 font-serif text-[14px] text-ink-3">
              Newest first. Each board is where the game left your book, or where it ended.
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
            {activeCount > 0 && (
              <button
                type="button"
                onClick={clearAll}
                aria-label="Clear all filters, back to every game"
                className="cursor-pointer font-sans text-[13px] text-ink-3 underline underline-offset-4 hover:text-ink"
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/settings')}
              className="cursor-pointer font-sans text-[13px] text-forest underline underline-offset-4"
            >
              Import more
            </button>
          </div>
        </div>

        <p aria-live="polite" className="diagram-caption mt-2 break-words">
          {listedGames.length === 0
            ? `No games${scopeIn ? ` ${scopeIn}` : ''} to show.`
            : `Showing ${shownGames.length} of ${plural(listedGames.length, 'game')}${scopeIn ? ` ${scopeIn}` : ''}.`}
        </p>

        {listedGames.length > 0 && (
          <ul id="games-list">
            {shownGames.map(({ game, match }) => (
              <GameRow key={game.id} game={game} match={match} showOpening={!filter} />
            ))}
          </ul>
        )}

        {listedGames.length > GAMES_PREVIEW && (
          <button
            type="button"
            onClick={() => setShowAllGames((v) => !v)}
            aria-expanded={showAllGames}
            aria-controls="games-list"
            className="btn-quiet mt-2 !px-2.5"
          >
            {showAllGames ? 'Show fewer' : `Show all ${listedGames.length}`}
          </button>
        )}
      </section>

      {/* ------------------------------------------------ left your book */}
      <section aria-labelledby="left-book-heading">
        <div className="flex items-start gap-3 border-b border-rule-2 pb-3">
          <div className="min-w-0 flex-1">
            <h2 id="left-book-heading" className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">
              Left your book{color ? ` as ${COLOR_NAME[color]}` : ''}
            </h2>
            <p className="mt-1 max-w-[60ch] font-serif text-[14px] leading-normal text-ink-3">
              Learn from your mistakes: every game where the moves stopped matching your repertoire,
              grouped by opening. Each board is the position where it happened.
            </p>
          </div>
          <span className="shrink-0 pt-1 font-serif text-[13px] text-ink-3 tabular-nums">
            {leftBookTotal} {leftBookTotal === 1 ? 'game' : 'games'}
          </span>
        </div>

        {leftBook.length === 0 ? (
          <EmptyState
            title="Nobody left the book"
            body={
              color
                ? `No game as ${COLOR_NAME[color]} left your repertoire. Try the other color, import more games, or add these openings to your library.`
                : 'Either every game followed your repertoire, or none of your games entered it. Import more games or add these openings to your library.'
            }
          />
        ) : (
          <div className="flex flex-col gap-8 pt-5">
            {leftBook.map(({ opening, items }) => (
              <div key={opening.id} className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-rule pb-2">
                  <h3 className="min-w-0 font-serif text-[17px] leading-tight font-semibold">
                    <Link
                      to={`/opening/${opening.id}`}
                      className="break-words text-forest underline-offset-2 hover:underline focus-visible:underline"
                    >
                      {opening.name}
                    </Link>
                  </h3>
                  <span className="font-serif text-[13px] text-ink-3 tabular-nums">
                    {items.length} {items.length === 1 ? 'game' : 'games'}
                    {items.length > PER_GROUP ? `, latest ${PER_GROUP} shown` : ''}
                  </span>
                  <Link
                    to={`/drill/${opening.id}`}
                    className="font-sans text-[13px] text-forest underline underline-offset-4 sm:ml-auto"
                  >
                    Drill this opening
                  </Link>
                </div>
                <ul>
                  {items.slice(0, PER_GROUP).map((m) => (
                    <GameRow
                      key={m.game.id}
                      game={m.game}
                      match={m}
                      links={
                        <Link
                          to={`/opening/${opening.id}`}
                          className="font-sans text-[12.5px] text-forest underline underline-offset-4"
                        >
                          See the line<span className="sr-only"> in {opening.name}</span>
                        </Link>
                      }
                    />
                  ))}
                </ul>
                {items.length > PER_GROUP && (
                  <Link
                    to={`/opening/${opening.id}`}
                    className="mt-2 inline-block font-sans text-[13px] text-forest underline underline-offset-4"
                  >
                    All {items.length} on the {opening.name} page
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

/** "4 as Black, 1 as White" — dominant side first, which is the point. */
function sideSplit(f: Family) {
  const first = f.side
  const other: Color = first === 'white' ? 'black' : 'white'
  const n = (c: Color) => (c === 'white' ? f.white : f.black)
  if (n(other) === 0) return `all as ${COLOR_NAME[first]}`
  return `${n(first)} as ${COLOR_NAME[first]}, ${n(other)} as ${COLOR_NAME[other]}`
}

/**
 * One active filter, set as a squared hairline block with its own clear.
 * The clear is a real button with a label that says what will happen, and
 * is 24px square so it is a fair target on a phone.
 */
const FilterChip = ({
  children,
  clearLabel,
  onClear,
}: {
  children: ReactNode
  clearLabel: string
  onClear: () => void
}) => (
  <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-[2px] border border-rule-2 py-0.5 pr-0.5 pl-2 font-sans text-[12.5px] text-ink-2">
    <span className="min-w-0 break-words">{children}</span>
    <button
      type="button"
      onClick={onClear}
      aria-label={clearLabel}
      className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-[2px] text-[16px] leading-none text-ink-3 hover:bg-paper-3 hover:text-ink"
    >
      <span aria-hidden="true">×</span>
    </button>
  </span>
)

/* ------------------------------------------------------------- request UI */

/**
 * The affordance inside a "no prep" row.
 *
 * A real <button>, not a div with an onClick: it takes focus, it answers
 * Enter and Space, and `aria-expanded` tells a screen reader that pressing it
 * opens something. The label reads as a sentence in the row, which is the
 * whole point — the row is an offer, not a status.
 */
const NoPrepRowButton = ({
  name,
  eco,
  games,
  status,
  expanded,
  stacked = false,
  onClick,
}: {
  name: string
  eco: string
  games: number
  /** where an existing request stands ("requested", "accepted", "shipped"), or null */
  status: string | null
  expanded: boolean
  stacked?: boolean
  onClick: () => void
}) => {
  if (status) {
    return (
      <span className={stacked ? 'text-ink-3' : 'text-[15px] text-ink-2'}>
        {stacked ? '' : `${name} `}
        <span className="font-sans text-[12px] text-moss">{status}</span>
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-controls={PANEL_ID.table}
      aria-label={`Request prep for ${name}, ${eco}, played in ${games} ${games === 1 ? 'game' : 'games'}`}
      className="group cursor-pointer text-left align-baseline"
    >
      <span className={stacked ? 'text-ink' : 'text-[15px] text-ink group-hover:text-forest'}>
        {stacked ? '' : name}{' '}
      </span>
      <span
        className={`font-sans text-[12px] underline decoration-dotted underline-offset-2 ${
          expanded ? 'text-forest' : 'text-clay group-hover:text-forest'
        }`}
      >
        {expanded ? 'close' : 'no prep, request it'}
      </span>
    </button>
  )
}

const REASON_MAX = 400

/**
 * The prefilled request form, inline under its row rather than in a modal.
 *
 * It is a ruled block on the same paper: what you asked for, why it is worth
 * building (your own games), the side you actually play, an optional reason,
 * and one button. Everything except the reason is already decided for you —
 * the point is that the request costs one click, not a form.
 */
function RequestPanel({
  target,
  onCancel,
  onSent,
}: {
  target: {
    eco: string
    openingName: string
    games: number
    wins: number
    winRate: number
    side: 'white' | 'black'
    reason?: string
  }
  onCancel: () => void
  onSent: (eco: string, request?: OpeningRequest) => void
}) {
  const [side, setSide] = useState<'white' | 'black'>(target.side)
  // Prefilled from the numbers when the caller has them; still editable.
  const [reason, setReason] = useState((target.reason ?? '').slice(0, REASON_MAX))
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 'dup' is not an error: the request exists already, which is the outcome the
  // reader wanted. It just came from an earlier submission.
  const [sent, setSent] = useState<'no' | 'yes' | 'dup'>('no')
  const headingId = `request-panel-${target.eco}`

  const submit = async () => {
    if (sending || sent !== 'no') return
    setSending(true)
    setError(null)
    try {
      const res = await api.submitRequest({
        opening: target.openingName,
        side,
        reason: reason.trim().slice(0, REASON_MAX),
        eco: target.eco,
        gameCount: target.games,
        winRate: target.winRate,
      })
      setSent('yes')
      onSent(target.eco, res.request)
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setSent('dup')
        onSent(target.eco)
      } else {
        setError(
          e instanceof ApiError && e.status === 401
            ? 'Sign in first, so we can tell you when this lands.'
            : e instanceof Error
              ? e.message
              : 'That did not send. Try again.',
        )
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className="animate-pop border-t-2 border-forest bg-paper-2 px-4 pt-4 pb-5 sm:px-5"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 id={headingId} className="min-w-0 font-serif text-[18px] leading-tight font-medium text-ink">
          Request {target.openingName}
        </h3>
        <span className="font-serif text-[13px] text-ink-3 tabular-nums">{target.eco}</span>
        <button
          type="button"
          onClick={onCancel}
          className="ml-auto cursor-pointer border-b-2 border-transparent pb-0.5 font-sans text-[12.5px] text-ink-3 hover:border-rule-2 hover:text-ink"
        >
          Close
        </button>
      </div>

      <p className="mt-1.5 max-w-[62ch] font-serif text-[14px] leading-[1.6] text-ink-2">
        Your games reach this line and nothing in your repertoire covers it.{' '}
        <span className="text-ink">
          {target.games} {target.games === 1 ? 'game' : 'games'}, {target.wins} won,{' '}
          {target.winRate}% win rate.
        </span>{' '}
        Ask, and it goes on the list to be written.
      </p>

      {sent !== 'no' ? (
        <div className="mt-4 border-l-2 border-moss pl-3">
          <p role="status" className="font-serif text-[14.5px] leading-[1.6] text-moss">
            {sent === 'yes'
              ? `Requested. ${target.openingName} (${target.eco}) is in the queue, and this row is marked until it is built.`
              : `Already requested. ${target.eco} is in the queue from an earlier request — nothing more to send, and this row is marked.`}
          </p>
          <button
            type="button"
            onClick={onCancel}
            className="mt-2 cursor-pointer font-sans text-[12.5px] text-forest underline underline-offset-2"
          >
            Back to the table
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <fieldset className="flex flex-col gap-1.5">
            <legend className="label">Which side do you play in it?</legend>
            <div className="flex items-center gap-5 pt-0.5">
              {(['white', 'black'] as const).map((s) => (
                <label key={s} className="flex min-h-9 cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name={`request-side-${target.eco}`}
                    value={s}
                    checked={side === s}
                    onChange={() => setSide(s)}
                    className="size-4 accent-[var(--color-forest)]"
                  />
                  <span className="font-sans text-[13px] text-ink-2">
                    {s === 'white' ? 'White' : 'Black'}
                  </span>
                </label>
              ))}
              <span className="diagram-caption">
                {side === target.side ? 'from your games' : 'you changed this'}
              </span>
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <label htmlFor={`request-reason-${target.eco}`} className="label">
                Why this one? (optional)
              </label>
              <span className="ml-auto font-serif text-[12px] text-ink-4 tabular-nums">
                {reason.length}/{REASON_MAX}
              </span>
            </div>
            <textarea
              id={`request-reason-${target.eco}`}
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, REASON_MAX))}
              rows={3}
              placeholder="What you keep getting wrong, or the line you want covered."
              className="field resize-y leading-relaxed"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="border-l-2 border-clay pl-3 font-serif text-[14px] leading-[1.6] break-words text-clay"
            >
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <button
              type="button"
              onClick={() => void submit()}
              disabled={sending}
              className="btn-primary !min-h-11 px-5"
            >
              {sending && <Spinner className="!border-paper/30 !border-t-paper" />}
              {sending ? 'Sending…' : 'Send request'}
            </button>
            <span className="diagram-caption">
              One request per opening. You can raise it again if it is declined.
            </span>
          </div>
        </div>
      )}
    </section>
  )
}

/* ---------------------------------------------------------------- pieces */

const ImportField = ({
  label,
  hint,
  value,
  onChange,
  source,
  busy,
  onSync,
}: {
  label: string
  hint: string
  value: string
  onChange: (v: string) => void
  source: Source
  busy: boolean
  onSync: (source: Source, months: number) => Promise<void>
}) => (
  <div className="flex flex-col gap-2">
    <label className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={hint}
        aria-label={`${label} username`}
        className="field"
      />
    </label>
    <div className="flex gap-2">
      <button
        type="button"
        onClick={() => void onSync(source, 6)}
        disabled={busy}
        className="btn-primary flex-1"
      >
        {busy && <Spinner className="!border-paper/30 !border-t-paper" />}
        Import 6 months
      </button>
      <button
        type="button"
        onClick={() => void onSync(source, 1)}
        disabled={busy}
        className="btn-ghost"
        title="Only the most recent archive"
      >
        200 games
      </button>
    </div>
  </div>
)

const ToastLine = ({ ok, text }: { ok: boolean; text: string }) => (
  <div
    role="status"
    className={`border-t-2 py-2 font-serif text-[14px] ${ok ? 'border-moss text-moss' : 'border-clay text-clay'}`}
  >
    <span className="font-semibold">{ok ? 'Done. ' : 'Problem. '}</span>
    <span className="break-words">{text}</span>
  </div>
)
