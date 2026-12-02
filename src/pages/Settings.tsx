// Settings, set as the colophon: accounts (for imports), preferences, pasted
// PGN, storage, and the one destructive action. Sections are separated by
// rules, not boxes. Everything here round-trips through the store, which
// persists to localStorage optimistically and to SQLite on the server.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../App'
import { api } from '../lib/api'
import { OPENINGS } from '../lib/store'
import type { Settings } from '../lib/types'

type Source = 'chess.com' | 'lichess'
type Theme = Settings['boardTheme']

// Same pairs as the [data-board] tokens in index.css, so the swatch matches the board.
const THEMES: { value: Theme; label: string; light: string; dark: string }[] = [
  { value: 'walnut', label: 'Walnut', light: '#e7cfab', dark: '#9c6b44' },
  { value: 'green', label: 'Green', light: '#efebdd', dark: '#5f7f52' },
  { value: 'slate', label: 'Slate', light: '#e3e1d9', dark: '#8a8c86' },
]

const fmtDateTime = (ts: number) =>
  new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

/** A ruled section: serif heading, one-line description, then the content. */
const Section = ({
  title,
  hint,
  tone = 'neutral',
  children,
}: {
  title: string
  hint?: string
  tone?: 'neutral' | 'bad'
  children: ReactNode
}) => (
  <section className={`border-t pt-5 pb-8 ${tone === 'bad' ? 'border-clay' : 'border-rule-2'}`}>
    <h2
      className={`font-serif text-[20px] leading-[1.25] font-[550] ${tone === 'bad' ? 'text-clay' : 'text-ink'}`}
    >
      {title}
    </h2>
    {hint && <p className="mt-1 mb-5 font-serif text-[14px] leading-normal text-ink-3">{hint}</p>}
    {!hint && <div className="mb-5" />}
    {children}
  </section>
)

// Squared ink switch. The On/Off word means state is never carried by color alone.
const Toggle = ({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  hint?: string
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full cursor-pointer items-center gap-4 border-b border-rule py-3 text-left"
  >
    <span className="min-w-0 flex-1">
      <span className="block font-serif text-[15px] text-ink">{label}</span>
      {hint && <span className="block font-serif text-[13px] leading-snug text-ink-3 italic">{hint}</span>}
    </span>
    <span className="w-7 shrink-0 text-right font-sans text-[12px] text-ink-3">{checked ? 'On' : 'Off'}</span>
    <span
      aria-hidden="true"
      className={`relative h-5 w-9 shrink-0 rounded-[2px] transition-colors ${
        checked ? 'bg-forest' : 'bg-rule-2'
      }`}
    >
      <span
        className={`absolute top-0.5 size-4 rounded-[1px] bg-paper-2 transition-[left] duration-150 ${
          checked ? 'left-[18px]' : 'left-0.5'
        }`}
      />
    </span>
  </button>
)

export default function SettingsPage() {
  const { settings, updateSettings, reset, dueCount, cards, error } = useApp()

  const [chesscom, setChesscom] = useState(settings.chesscomUsername)
  const [lichess, setLichess] = useState(settings.lichessUsername)
  const [syncs, setSyncs] = useState<{ source: string; username: string; games: number; importedAt: number }[]>([])
  const [dbPath, setDbPath] = useState<string | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [busy, setBusy] = useState<Source | null>(null)
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null)

  const [pgn, setPgn] = useState('')
  const [pgnSource, setPgnSource] = useState<Source>('chess.com')
  const [importingPgn, setImportingPgn] = useState(false)

  const [confirmReset, setConfirmReset] = useState(false)
  const [resetting, setResetting] = useState(false)

  // Settings can land from the server after first paint.
  useEffect(() => setChesscom(settings.chesscomUsername), [settings.chesscomUsername])
  useEffect(() => setLichess(settings.lichessUsername), [settings.lichessUsername])

  // Board theme is a document-level attribute: the whole app reads CSS vars.
  useEffect(() => {
    document.documentElement.dataset.board = settings.boardTheme
  }, [settings.boardTheme])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(t)
  }, [toast])

  const loadStatus = useCallback(async () => {
    const [syncRes, healthRes] = await Promise.allSettled([api.syncStatus(), api.health()])
    if (syncRes.status === 'fulfilled') setSyncs(syncRes.value.syncs)
    if (healthRes.status === 'fulfilled') {
      setDbPath(healthRes.value.db)
      setHealthError(null)
    } else {
      setHealthError(healthRes.reason instanceof Error ? healthRes.reason.message : String(healthRes.reason))
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const lastFor = useMemo(() => {
    const out: Partial<Record<Source, { games: number; importedAt: number; username: string }>> = {}
    for (const s of syncs) {
      if (s.source !== 'chess.com' && s.source !== 'lichess') continue
      const cur = out[s.source]
      if (!cur || s.importedAt > cur.importedAt) {
        out[s.source] = { games: s.games, importedAt: s.importedAt, username: s.username }
      }
    }
    return out
  }, [syncs])

  const runSync = async (source: Source, months: number) => {
    const username = (source === 'chess.com' ? chesscom : lichess).trim()
    if (!username) {
      setToast({ ok: false, text: `Enter your ${source} username first.` })
      return
    }
    setBusy(source)
    try {
      const res = await api.sync({ source, username, months })
      await updateSettings(
        source === 'chess.com' ? { chesscomUsername: username } : { lichessUsername: username },
      )
      setToast({
        ok: true,
        text: `${res.imported} game${res.imported === 1 ? '' : 's'} imported from ${source}${
          res.skipped ? `, ${res.skipped} already saved` : ''
        }.`,
      })
      await loadStatus()
    } catch (e) {
      setToast({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(null)
    }
  }

  const importPgn = async () => {
    if (!pgn.trim()) {
      setToast({ ok: false, text: 'Paste some PGN first.' })
      return
    }
    const username = (pgnSource === 'chess.com' ? chesscom : lichess).trim()
    if (!username) {
      setToast({ ok: false, text: `Set your ${pgnSource} username — we need it to know which side is yours.` })
      return
    }
    setImportingPgn(true)
    try {
      const res = await api.importPgn(pgn, username, pgnSource)
      setToast({
        ok: true,
        text: `${res.imported} game${res.imported === 1 ? '' : 's'} imported from PGN${
          res.skipped ? `, ${res.skipped} skipped` : ''
        }.`,
      })
      setPgn('')
      await loadStatus()
    } catch (e) {
      setToast({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setImportingPgn(false)
    }
  }

  const doReset = async () => {
    setResetting(true)
    try {
      await reset()
      setToast({ ok: true, text: 'All card progress reset. Every opening starts fresh.' })
      setConfirmReset(false)
    } finally {
      setResetting(false)
    }
  }

  const saveUsername = (which: Source) => {
    const value = (which === 'chess.com' ? chesscom : lichess).trim()
    void updateSettings(
      which === 'chess.com' ? { chesscomUsername: value } : { lichessUsername: value },
    )
  }

  const reviewedCards = cards.filter((c) => c.reps > 0).length

  const storageRows: [string, string, string][] = [
    ['Openings', String(OPENINGS.length), 'in the library'],
    ['Cards', String(cards.length), `${reviewedCards} reviewed at least once`],
    ['Due now', String(dueCount), dueCount === 1 ? 'card' : 'cards'],
    ['Imports', String(syncs.length), syncs.length === 1 ? 'session' : 'sessions'],
  ]

  return (
    <div className="mx-auto w-full max-w-3xl pb-8">
      <header className="pb-6">
        <h1 className="font-serif text-ink">Settings</h1>
        <p className="prose mt-3 font-serif text-[18px] leading-[1.6] text-ink-2">
          Your repertoire, progress and games stay on this machine. Nothing here is sent anywhere else.
        </p>
      </header>

      {toast && (
        <div
          role="status"
          className={`mb-6 border-l-2 py-1 pl-3 font-serif text-[14px] break-words ${
            toast.ok ? 'border-moss text-moss' : 'border-clay text-clay'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* ----------------------------------------------------- account */}
      <Section title="Accounts" hint="Used to pull your games. Stored locally.">
        <div className="flex flex-col gap-6">
          {(['chess.com', 'lichess'] as Source[]).map((source) => {
            const value = source === 'chess.com' ? chesscom : lichess
            const setValue = source === 'chess.com' ? setChesscom : setLichess
            const last = lastFor[source]
            return (
              <div key={source} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-end gap-2 sm:flex-nowrap">
                  <label className="flex w-full min-w-0 flex-col gap-1.5 sm:flex-1">
                    <span className="label">{source} username</span>
                    <input
                      type="text"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      onBlur={() => saveUsername(source)}
                      placeholder={source === 'chess.com' ? 'e.g. hikaru' : 'e.g. DrNykterstein'}
                      aria-label={`${source} username`}
                      className="field"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void runSync(source, 6)}
                    disabled={busy !== null}
                    className="btn-primary shrink-0"
                  >
                    {busy === source ? 'Syncing…' : 'Sync now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void runSync(source, 1)}
                    disabled={busy !== null}
                    className="btn-ghost shrink-0"
                  >
                    Last 200 games
                  </button>
                </div>
                <p className="diagram-caption">
                  {last
                    ? `Last import: ${last.games} games on ${fmtDateTime(last.importedAt)}${
                        last.username ? ` as ${last.username}` : ''
                      }.`
                    : 'No import yet for this site.'}
                </p>
              </div>
            )
          })}
        </div>
      </Section>

      {/* ------------------------------------------------- preferences */}
      <Section title="Preferences" hint="Applies everywhere, including the drill.">
        <div className="mb-2">
          <p className="font-serif text-[15px] text-ink">Board theme</p>
          <div className="mt-3 grid grid-cols-3 gap-3 sm:max-w-md">
            {THEMES.map((t) => {
              const selected = settings.boardTheme === t.value
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => void updateSettings({ boardTheme: t.value })}
                  aria-pressed={selected}
                  className={`flex cursor-pointer flex-col gap-2 border-2 p-1.5 text-left ${
                    selected ? 'border-forest' : 'border-transparent hover:border-rule-2'
                  }`}
                >
                  <span className="grid grid-cols-4">
                    {Array.from({ length: 16 }, (_, i) => (
                      <span
                        key={i}
                        className="aspect-square"
                        style={{
                          background: (Math.floor(i / 4) + (i % 4)) % 2 === 0 ? t.light : t.dark,
                        }}
                      />
                    ))}
                  </span>
                  <span className="font-sans text-[12px] text-ink-2">
                    {t.label}
                    {selected && <span className="sr-only"> selected</span>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 border-t border-rule">
          <Toggle
            checked={settings.showCoordinates}
            onChange={(v) => void updateSettings({ showCoordinates: v })}
            label="Board coordinates"
            hint="Rank and file labels in the board's margin."
          />
          <Toggle
            checked={settings.soundOn}
            onChange={(v) => void updateSettings({ soundOn: v })}
            label="Sound effects"
            hint="Short sounds on correct and wrong moves in the drill."
          />
        </div>
      </Section>

      {/* --------------------------------------------------------- pgn */}
      <Section title="Paste PGN" hint="The universal fallback: paste one or many games from any site.">
        <div className="flex flex-col gap-3">
          <textarea
            value={pgn}
            onChange={(e) => setPgn(e.target.value)}
            rows={6}
            spellCheck={false}
            placeholder={'[Event "Rated Blitz game"]\n[White "you"]\n[Black "opponent"]\n\n1. e4 c5 2. Nf3 d6 ...'}
            aria-label="PGN to import"
            className="field resize-y leading-relaxed"
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-4" role="group" aria-label="Which site the games are from">
              {(['chess.com', 'lichess'] as Source[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPgnSource(s)}
                  aria-pressed={pgnSource === s}
                  className={`cursor-pointer border-b-2 py-1 font-sans text-[13px] ${
                    pgnSource === s
                      ? 'border-forest text-forest'
                      : 'border-transparent text-ink-3 hover:text-ink'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <span className="diagram-caption">
              Matching username: {(pgnSource === 'chess.com' ? chesscom : lichess).trim() || 'not set'}.
            </span>
            <button
              type="button"
              onClick={() => void importPgn()}
              disabled={importingPgn || !pgn.trim()}
              className="btn-primary ml-auto"
            >
              {importingPgn ? 'Importing…' : 'Import PGN'}
            </button>
          </div>
        </div>
      </Section>

      {/* ------------------------------------------------------ storage */}
      <Section title="Storage" hint="Where everything lives.">
        <dl>
          {storageRows.map(([label, value, sub]) => (
            <div key={label} className="flex items-baseline gap-4 border-b border-rule py-2">
              <dt className="w-28 shrink-0 font-sans text-[12px] text-ink-3">{label}</dt>
              <dd className="w-12 shrink-0 text-right font-serif text-[18px] text-ink tabular-nums">{value}</dd>
              <dd className="font-serif text-[13px] text-ink-3 italic">{sub}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="label">SQLite database</p>
            {dbPath ? (
              <code className="mt-1 block font-mono text-[11px] break-all text-ink-2">{dbPath}</code>
            ) : (
              <p className="mt-1 font-serif text-[13px] text-ink-3">
                {healthError ? `API offline: ${healthError}` : 'Checking…'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="btn-quiet shrink-0"
            aria-label="Re-check storage"
          >
            Re-check
          </button>
        </div>

        {error && <p className="mt-2 font-serif text-[13px] break-words text-clay">Last error: {error}</p>}
      </Section>

      {/* -------------------------------------------------- danger zone */}
      <Section
        tone="bad"
        title="Danger zone"
        hint="There is no undo. Your review history log is preserved, but every card's schedule is wiped."
      >
        {!confirmReset ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-serif text-[15px] text-ink">Reset all progress</p>
              <p className="font-serif text-[13px] text-ink-3 italic">
                {cards.length} cards across {OPENINGS.length} openings go back to new.
              </p>
            </div>
            <button type="button" onClick={() => setConfirmReset(true)} className="btn-danger">
              Reset progress
            </button>
          </div>
        ) : (
          <div className="animate-pop flex flex-col gap-3 border-l-2 border-clay pl-4">
            <div className="min-w-0">
              <p className="font-serif text-[16px] font-semibold text-clay">Reset all {cards.length} cards?</p>
              <p className="font-serif text-[14px] leading-relaxed text-ink-2">
                Mastery resets to zero and every opening becomes due. This can&apos;t be undone.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void doReset()}
                disabled={resetting}
                className="btn-danger"
              >
                {resetting ? 'Resetting…' : 'Yes, reset everything'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                disabled={resetting}
                className="btn-quiet"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <p className="diagram-caption mt-6">
          Version 0.1. See the{' '}
          <Link to="/insights" className="text-forest underline underline-offset-2">
            imported games
          </Link>
          .
        </p>
      </Section>
    </div>
  )
}
