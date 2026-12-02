// "My games" — crosstables for your real games.
//
// The server gives us games + an ECO aggregation. Everything that needs the
// opening library (which of your openings are covered, where you left the book)
// is computed here, client-side, with traceInBook(). Laid out as a bulletin
// would: a ruled summary band, ruled crosstables, and ruled rows for the
// games where you left your book. Nothing is a card.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../App'
import { Chess } from 'chess.js'
import { OPENINGS, allTrees } from '../lib/store'
import { sanMatches } from '../lib/tree'
import { api, ApiError } from '../lib/api'
import type { GameRecord, OpeningStat } from '../lib/types'
import { EmptyState, Progress, Spinner } from '../components/ui'

type Source = 'chess.com' | 'lichess'

interface SyncRow {
  source: string
  username: string
  games: number
  importedAt: number
}

interface DeviationRow {
  game: GameRecord
  openingId: string
  openingName: string
  matchedPlies: number
  playedSan: string
  bookSan: string[]
  userWasToMove: boolean
  result: 'win' | 'loss' | 'draw'
  opponent: string
}


const RESULT_WORD: Record<'win' | 'loss' | 'draw', string> = {
  win: 'Won',
  loss: 'Lost',
  draw: 'Drew',
}

const RESULT_TEXT: Record<'win' | 'loss' | 'draw', string> = {
  win: 'text-moss',
  loss: 'text-clay',
  draw: 'text-ink-3',
}

const rateTone = (rate: number): 'good' | 'neutral' | 'bad' =>
  rate >= 55 ? 'good' : rate >= 45 ? 'neutral' : 'bad'

const RATE_TEXT = { good: 'text-moss', neutral: 'text-ink', bad: 'text-clay' } as const

// Underlined text toggle: active = forest with a 2px rule.
const toggleCls = (on: boolean) =>
  `cursor-pointer border-b-2 pb-0.5 font-sans text-[13px] whitespace-nowrap ${
    on ? 'border-forest text-forest' : 'border-transparent text-ink-3 hover:text-ink'
  }`

const pct = (n: number, d: number) => (d <= 0 ? 0 : Math.round((n / d) * 100))

const fmtDate = (ts: number) =>
  new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

const fmtDateTime = (ts: number) =>
  new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * Is this opening in the repertoire? ECO codes are coarse (one code covers
 * dozens of lines), so we accept an exact code match, or a name that starts
 * with a library opening's name ("French Defense: Exchange" -> French Defense).
 * Everything else is honestly "no prep".
 */
const normName = (s: string) =>
  s
    .toLowerCase()
    .replace(/defense/g, 'defense')
    .replace(/[^a-z]/g, '')

const coveringOpening = (eco: string, name: string) => {
  const code = eco.trim().toUpperCase()
  if (code) {
    const exact = OPENINGS.find((o) => o.eco.toUpperCase() === code)
    if (exact) return exact
  }
  const key = normName(name)
  if (key.length < 5) return undefined
  return OPENINGS.find((o) => key.startsWith(normName(o.name)))
}

/**
 * Walk a game through a book the way a human would: a move is "in book" if it
 * reaches the same squares as a book move. traceGame() compares SAN, which
 * trips on disambiguation chess.js adds (`Nbd2` vs a site's `Nd2`).
 */
const traceInBook = (
  tree: ReturnType<typeof allTrees>[number],
  moves: string[],
): { matchedPlies: number; playedSan: string; bookSan: string[]; leftBook: boolean } => {
  const chess = new Chess()
  let node = tree.root
  let matched = 0

  for (;;) {
    if (node.children.size === 0) {
      return { matchedPlies: matched, playedSan: '', bookSan: [], leftBook: false }
    }
    const played = moves[matched]
    if (played === undefined) {
      return { matchedPlies: matched, playedSan: '', bookSan: [], leftBook: false }
    }

    let squares: { from: string; to: string } | null = null
    try {
      const m = chess.move(played)
      squares = m ? { from: m.from, to: m.to } : null
    } catch {
      return { matchedPlies: matched, playedSan: '', bookSan: [], leftBook: false }
    }
    if (!squares) return { matchedPlies: matched, playedSan: '', bookSan: [], leftBook: false }

    let hit = [...node.children.values()].find((c) => sanMatches(c.san, played))
    if (!hit) {
      for (const child of node.children.values()) {
        try {
          const probe = new Chess(node.fen).move(child.san)
          if (probe && probe.from === squares.from && probe.to === squares.to) {
            hit = child
            break
          }
        } catch {
          /* book line that doesn't fit this position — skip */
        }
      }
    }

    if (!hit) {
      return {
        matchedPlies: matched,
        playedSan: played,
        bookSan: [...node.children.keys()],
        leftBook: true,
      }
    }
    node = hit
    matched++
  }
}

export default function Insights() {
  const { settings, updateSettings } = useApp()
  const navigate = useNavigate()

  const [games, setGames] = useState<GameRecord[]>([])
  const [stats, setStats] = useState<OpeningStat[]>([])
  const [syncs, setSyncs] = useState<SyncRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [chesscom, setChesscom] = useState(settings.chesscomUsername ?? '')
  const [lichess, setLichess] = useState(settings.lichessUsername ?? '')
  const [busy, setBusy] = useState<Source | null>(null)
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null)

  const [statSort, setStatSort] = useState<'games' | 'winRate'>('games')
  const [focus, setFocus] = useState<'all' | 'prep' | 'noprep'>('all')

  // ---- requesting an opening straight from the table ----------------------
  // `requestTarget` is the row whose inline panel is open. `requested` is every
  // ECO this person has an open request for, so a row reads "requested" the
  // moment it is sent — and still does after a reload.
  const [requestTarget, setRequestTarget] = useState<{
    eco: string
    openingName: string
    games: number
    wins: number
    winRate: number
    side: 'white' | 'black'
  } | null>(null)
  const [requested, setRequested] = useState<Set<string>>(() => new Set())
  const panelRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [g, s, st] = await Promise.all([
        api.getGames(300),
        api.getOpeningStats(),
        api.syncStatus().catch(() => ({ syncs: [] as SyncRow[] })),
      ])
      setGames(g)
      setStats(s)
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

  // Open requests already in the queue, so a pending opening never looks
  // requestable again. Failure is silent: the table still works without it.
  const loadMine = useCallback(async () => {
    try {
      const { requests } = await api.myRequests()
      setRequested(
        new Set(
          requests.filter((r) => r.status === 'pending' && r.eco).map((r) => r.eco.toUpperCase()),
        ),
      )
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

  /* ------------------------------------------------------------ summary */

  const summary = useMemo(() => {
    const total = games.length
    const wins = games.filter((g) => g.userResult === 'win').length
    const draws = games.filter((g) => g.userResult === 'draw').length
    const asWhite = games.filter((g) => g.userColor === 'white')
    const asBlack = games.filter((g) => g.userColor === 'black')
    const wr = (list: GameRecord[]) => pct(list.filter((g) => g.userResult === 'win').length, list.length)

    const counts = new Map<string, number>()
    for (const s of stats) if (s.openingName) counts.set(s.openingName, (counts.get(s.openingName) ?? 0) + s.games)
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]

    return {
      total,
      wins,
      draws,
      losses: total - wins - draws,
      winRate: wr(games),
      whiteGames: asWhite.length,
      whiteRate: wr(asWhite),
      blackGames: asBlack.length,
      blackRate: wr(asBlack),
      topOpening: top?.[0] ?? '—',
      topOpeningGames: top?.[1] ?? 0,
    }
  }, [games, stats])

  /* --------------------------------------------------- openings table */

  const tableRows = useMemo(() => {
    const rows = stats.map((s) => {
      const cover = coveringOpening(s.eco, s.openingName)
      return { ...s, coveredBy: cover?.id ?? null, coveredName: cover?.name ?? null }
    })
    const filtered = rows.filter((r) =>
      focus === 'all' ? true : focus === 'prep' ? !!r.coveredBy : !r.coveredBy,
    )
    return [...filtered].sort((a, b) =>
      statSort === 'games' ? b.games - a.games || b.winRate - a.winRate : b.winRate - a.winRate || b.games - a.games,
    )
  }, [stats, statSort, focus])

  const prepCoverage = useMemo(() => {
    const covered = stats
      .filter((s) => coveringOpening(s.eco, s.openingName))
      .reduce((n, s) => n + s.games, 0)
    return pct(covered, stats.reduce((n, s) => n + s.games, 0))
  }, [stats])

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

  const openRequest = (row: OpeningStat) => {
    const eco = row.eco.trim().toUpperCase()
    if (!eco) return
    setRequestTarget({
      eco,
      openingName: row.openingName || eco,
      games: row.games,
      wins: row.wins,
      winRate: row.winRate,
      side: sideFor(eco),
    })
    // Land the panel in view on a phone, where the table sits well below the fold.
    window.setTimeout(() => panelRef.current?.scrollIntoView({ block: 'nearest' }), 0)
  }

  const onRequested = (eco: string) => {
    setRequested((prev) => new Set(prev).add(eco.toUpperCase()))
  }

  /* ------------------------------------------------------ deviations */

  const deviations = useMemo<DeviationRow[]>(() => {
    if (!games.length) return []
    const trees = allTrees()
    const out: DeviationRow[] = []

    for (const game of games) {
      let best: DeviationRow | null = null

      for (const tree of trees) {
        // Only consider repertoires that plausibly own this game: the game must
        // enter the book for a few plies, and either share the ECO family or
        // match the opening name.
        const trace = traceInBook(tree, game.moves)
        if (!trace.leftBook || trace.matchedPlies < 2) continue
        const ecoMatch =
          !!game.eco && tree.opening.eco.toUpperCase()[0] === game.eco.toUpperCase()[0]
        const nameMatch =
          !!game.openingName && normName(game.openingName).startsWith(normName(tree.opening.name))
        if (!ecoMatch && !nameMatch && trace.matchedPlies < 3) continue

        const opponent = game.userColor === 'white' ? game.black : game.white
        const ply = trace.matchedPlies
        const userWasToMove = game.userColor === 'white' ? ply % 2 === 0 : ply % 2 === 1
        const row: DeviationRow = {
          game,
          openingId: tree.opening.id,
          openingName: tree.opening.name,
          matchedPlies: ply,
          playedSan: trace.playedSan,
          bookSan: trace.bookSan,
          userWasToMove,
          result: game.userResult,
          opponent,
        }
        if (
          !best ||
          row.matchedPlies > best.matchedPlies ||
          (row.matchedPlies === best.matchedPlies && row.userWasToMove && !best.userWasToMove)
        ) {
          best = row
        }
      }
      if (best) out.push(best)
    }

    // Your own mistakes first, then most recent.
    return out
      .sort((a, b) => {
        if (a.userWasToMove !== b.userWasToMove) return a.userWasToMove ? -1 : 1
        return b.game.playedAt - a.game.playedAt
      })
      .slice(0, 12)
  }, [games])

  const recent = useMemo(() => [...games].sort((a, b) => b.playedAt - a.playedAt).slice(0, 12), [games])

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
      label: 'As White',
      value: `${summary.whiteRate}%`,
      sub: `${summary.whiteGames} games`,
      tone: rateTone(summary.whiteRate),
    },
    {
      label: 'As Black',
      value: `${summary.blackRate}%`,
      sub: `${summary.blackGames} games`,
      tone: rateTone(summary.blackRate),
    },
    {
      label: 'Most played',
      value: String(summary.topOpeningGames),
      sub: summary.topOpening,
      tone: 'neutral',
    },
  ]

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
      <section aria-label="Summary" className="-mt-4 grid grid-cols-2 border-y border-rule-2 lg:grid-cols-5">
        {summaryCells.map((c, i) => {
          const last = i === summaryCells.length - 1
          return (
            <div
              key={c.label}
              className={[
                'min-w-0 border-rule px-4 py-3 lg:border-r lg:border-b-0 lg:first:pl-0 lg:last:border-r-0',
                last ? 'col-span-2 lg:col-span-1' : 'border-b',
                !last && i % 2 === 0 ? 'border-r' : '',
              ].join(' ')}
            >
              <span className="label">{c.label}</span>
              <p className={`font-serif text-[28px] leading-[1.15] font-medium tabular-nums ${RATE_TEXT[c.tone]}`}>
                {c.value}
              </p>
              <p className="truncate font-serif text-[13px] text-ink-3">{c.sub}</p>
            </div>
          )
        })}
      </section>

      {/* -------------------------------------------------- openings */}
      <section>
        <div className="flex flex-col gap-3 border-b border-rule-2 pb-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">Your openings</h2>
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
            body="Either your imported games didn't come with opening classification, or this filter hides them all. Try another filter, or re-import."
          />
        ) : (
          <>
            <table className="tbl hidden sm:table">
              <thead>
                <tr>
                  <th>ECO</th>
                  <th>Opening</th>
                  <th className="text-right">Games</th>
                  <th className="text-right">W</th>
                  <th className="text-right">L</th>
                  <th className="text-right">D</th>
                  <th className="w-[200px]">Win rate</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((r) => {
                  const eco = r.eco.trim().toUpperCase()
                  const already = !!eco && requested.has(eco)
                  const open = requestTarget?.eco === eco
                  return (
                    <tr
                      key={`${r.eco}|${r.openingName}`}
                      className={open ? 'bg-paper-2' : undefined}
                    >
                      <td className="tabular-nums text-ink-3">{r.eco}</td>
                      <td className="min-w-0">
                        {r.coveredBy ? (
                          <>
                            <span className="text-[15px] text-ink">{r.openingName || '—'}</span>{' '}
                            <Link
                              to={`/opening/${r.coveredBy}`}
                              title={r.coveredName ?? undefined}
                              className="ml-1 font-sans text-[12px] text-moss underline underline-offset-2"
                            >
                              in book
                            </Link>
                          </>
                        ) : (
                          <NoPrepRowButton
                            name={r.openingName || 'Untitled variation'}
                            eco={r.eco}
                            games={r.games}
                            requested={already}
                            expanded={open}
                            onClick={() => (open ? setRequestTarget(null) : openRequest(r))}
                          />
                        )}
                      </td>
                      <td className="text-right tabular-nums">{r.games}</td>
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
                const already = !!eco && requested.has(eco)
                const open = requestTarget?.eco === eco
                return (
                <li key={`${r.eco}|${r.openingName}`} className="border-b border-rule py-3">
                  <div className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 font-serif text-[15px] text-ink">
                      {r.openingName || '—'}
                    </span>
                    <span className="shrink-0 font-serif text-[13px] text-ink-3 tabular-nums">{r.eco}</span>
                  </div>
                  <div className="mt-0.5 font-sans text-[12px]">
                    {r.coveredBy ? (
                      <Link to={`/opening/${r.coveredBy}`} className="text-moss underline underline-offset-2">
                        in book
                      </Link>
                    ) : (
                      <NoPrepRowButton
                        name={r.openingName || 'Untitled variation'}
                        eco={r.eco}
                        games={r.games}
                        requested={already}
                        expanded={open}
                        stacked
                        onClick={() => (open ? setRequestTarget(null) : openRequest(r))}
                      />
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2 font-serif text-[14px] tabular-nums">
                    <span>
                      {r.games} <span className="text-[12px] text-ink-3">games</span>
                    </span>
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
                </li>
                )
              })}
            </ul>
          </>
        )}

        {requestTarget && (
          <div ref={panelRef}>
            <RequestPanel
              key={requestTarget.eco}
              target={requestTarget}
              onCancel={() => setRequestTarget(null)}
              onSent={onRequested}
            />
          </div>
        )}
      </section>

      {/* ------------------------------------------------- deviations */}
      <section>
        <div className="flex items-start gap-3 border-b border-rule-2 pb-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">Left your book</h2>
            <p className="mt-1 max-w-[60ch] font-serif text-[14px] leading-normal text-ink-3">
              Games where the moves stopped matching your repertoire. These are the exact lines worth
              drilling.
            </p>
          </div>
          <span className="shrink-0 pt-1 font-serif text-[13px] text-ink-3 tabular-nums">
            {deviations.length} found
          </span>
        </div>

        {deviations.length === 0 ? (
          <EmptyState
            title="Nobody left the book"
            body="Either every game followed your repertoire, or none of your games entered it. Import more games or add these openings to your library."
          />
        ) : (
          <ul>
            {deviations.map((d) => (
              <li key={`${d.game.id}-${d.openingId}`} className="border-b border-rule py-4">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className={`font-serif text-[15px] font-semibold ${RESULT_TEXT[d.result]}`}>
                    {RESULT_WORD[d.result]}
                  </span>
                  <span className="min-w-0 font-serif text-[15px] text-ink">
                    against {d.opponent || 'unknown'}
                  </span>
                  <span className="font-serif text-[13px] text-ink-3 tabular-nums sm:ml-auto">
                    {fmtDate(d.game.playedAt)}
                  </span>
                </div>
                <p className="diagram-caption mt-0.5">
                  {d.openingName}, left the book at ply {d.matchedPlies}.
                </p>

                <p className="mt-2 max-w-[68ch] font-serif text-[15px] leading-[1.6] text-ink-2">
                  {d.userWasToMove ? 'You played ' : 'Your opponent played '}
                  <span className={`notation font-semibold ${d.userWasToMove ? 'text-clay' : ''}`}>
                    {d.playedSan || '—'}
                  </span>
                  {' — '}
                  {d.bookSan.length ? (
                    <>
                      the book plays{' '}
                      {d.bookSan.slice(0, 4).map((san, i, arr) => (
                        <span key={san}>
                          <span className="notation font-semibold text-moss">{san}</span>
                          {i < arr.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </>
                  ) : (
                    <span className="italic">the line had ended</span>
                  )}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Link to={`/drill/${d.openingId}`} className="btn-primary !min-h-8 !px-3 !py-1.5">
                    Drill this
                  </Link>
                  {d.game.url && (
                    <a
                      href={d.game.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-sans text-[13px] text-forest underline underline-offset-4"
                    >
                      Game
                    </a>
                  )}
                  <Link
                    to={`/opening/${d.openingId}`}
                    className="font-sans text-[13px] text-forest underline underline-offset-4"
                  >
                    See the line
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ----------------------------------------------------- recent */}
      <section>
        <div className="flex items-end gap-3 border-b border-rule-2 pb-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-[20px] leading-[1.25] font-[550] text-ink">Recent games</h2>
            <p className="mt-1 font-serif text-[14px] text-ink-3">Newest first.</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="shrink-0 cursor-pointer font-sans text-[13px] text-forest underline underline-offset-4"
          >
            Import more
          </button>
        </div>

        <table className="tbl">
          <thead>
            <tr>
              <th>Result</th>
              <th>Game</th>
              <th className="hidden sm:table-cell">Opening</th>
              <th className="text-right">Date</th>
              <th className="hidden w-px sm:table-cell">
                <span className="sr-only">Link</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {recent.map((g) => (
              <tr key={g.id}>
                <td className={`font-semibold whitespace-nowrap ${RESULT_TEXT[g.userResult]}`}>
                  {RESULT_WORD[g.userResult]}
                </td>
                <td className="max-w-0 min-w-0">
                  <span className="block truncate text-ink">
                    {g.userColor === 'white' ? g.black : g.white}
                  </span>
                  <p className="diagram-caption truncate sm:hidden">
                    {g.openingName || g.eco || 'unclassified'}
                  </p>
                  <p className="diagram-caption hidden sm:block">
                    {g.timeClass ? `${g.timeClass}, ` : ''}
                    {g.userColor === 'white' ? 'as White' : 'as Black'}
                  </p>
                </td>
                <td className="hidden text-ink-2 sm:table-cell">{g.openingName || g.eco || 'unclassified'}</td>
                <td className="text-right whitespace-nowrap text-ink-3 tabular-nums">{fmtDate(g.playedAt)}</td>
                <td className="hidden sm:table-cell">
                  {g.url && (
                    <a
                      href={g.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-sans text-[12px] text-forest underline underline-offset-4"
                    >
                      Open<span className="sr-only"> game</span>
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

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
  requested,
  expanded,
  stacked = false,
  onClick,
}: {
  name: string
  eco: string
  games: number
  requested: boolean
  expanded: boolean
  stacked?: boolean
  onClick: () => void
}) => {
  if (requested) {
    return (
      <span className={stacked ? 'text-ink-3' : 'text-[15px] text-ink-2'}>
        {stacked ? '' : `${name} `}
        <span className="font-sans text-[12px] text-moss">requested</span>
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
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
 * The prefilled request form, inline under the table rather than in a modal.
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
  target: { eco: string; openingName: string; games: number; wins: number; winRate: number; side: 'white' | 'black' }
  onCancel: () => void
  onSent: (eco: string) => void
}) {
  const [side, setSide] = useState<'white' | 'black'>(target.side)
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const headingId = `request-panel-${target.eco}`

  const submit = async () => {
    if (sending || sent) return
    setSending(true)
    setError(null)
    try {
      await api.submitRequest({
        opening: target.openingName,
        side,
        reason: reason.trim().slice(0, REASON_MAX),
        eco: target.eco,
        gameCount: target.games,
        winRate: target.winRate,
      })
      setSent(true)
      onSent(target.eco)
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? e.message
          : e instanceof ApiError && e.status === 401
            ? 'Sign in first, so we can tell you when this lands.'
            : e instanceof Error
              ? e.message
              : 'That did not send. Try again.',
      )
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

      {sent ? (
        <div className="mt-4 border-l-2 border-moss pl-3">
          <p role="status" className="font-serif text-[14.5px] leading-[1.6] text-moss">
            Requested. {target.openingName} ({target.eco}) is in the queue, and this row is marked
            until it is built.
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
