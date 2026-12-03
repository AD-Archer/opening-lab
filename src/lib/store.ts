// Local persistence + SRS state. The server is the source of truth, but every
// review is applied optimistically to a localStorage mirror so a reload
// mid-session never loses a rep.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CardState, Grade, Opening, ReviewResult, Settings } from './types'
import { api } from './api'
import { buildTree, cardKey, type OpeningTree } from './tree'
import { newCard, review as applyReview } from './srs'
import { OPENINGS } from '../data/openings'

const LS_CARDS = 'opening-lab:cards:v1'
const LS_SETTINGS = 'opening-lab:settings:v1'

/* ------------------------------------------------------------------ trees */

const treeCache = new Map<string, OpeningTree>()

export function getTree(opening: Opening): OpeningTree {
  let tree = treeCache.get(opening.id)
  if (!tree) {
    tree = buildTree(opening)
    treeCache.set(opening.id, tree)
  }
  return tree
}

export function allTrees(): OpeningTree[] {
  return OPENINGS.map(getTree)
}

export { OPENINGS }

export function getOpening(id: string): Opening | undefined {
  return OPENINGS.find((o) => o.id === id)
}

/* ------------------------------------------------------------------ cards */

function loadLocalCards(): Record<string, CardState> {
  try {
    return JSON.parse(localStorage.getItem(LS_CARDS) ?? '{}')
  } catch {
    return {}
  }
}

function saveLocalCards(cards: Record<string, CardState>) {
  try {
    localStorage.setItem(LS_CARDS, JSON.stringify(cards))
  } catch {
    /* quota — non-fatal */
  }
}

/**
 * Every card the app knows about, derived from the opening library, with any
 * saved scheduling state merged in. Cards for openings you haven't started are
 * created due-now, which is what makes a fresh install immediately playable.
 */
export function buildAllCards(saved: Record<string, CardState> = {}): CardState[] {
  const out: CardState[] = []
  for (const tree of allTrees()) {
    for (const c of tree.cards) {
      const key = cardKey(tree.opening.id, c.fen, c.san)
      out.push(
        saved[key] ?? newCard({ key, openingId: tree.opening.id, fen: c.fen, expectedSan: c.san }),
      )
    }
  }
  return out
}

/* ------------------------------------------------------------------- hook */

export interface Store {
  ready: boolean
  cards: CardState[]
  settings: Settings
  error: string | null
  byKey: Map<string, CardState>
  dueCount: number
  /** optimistic review — call once per answered card */
  recordGrade: (card: CardState, grade: Grade, ms: number) => void
  /** flush pending reviews to the server */
  flush: () => Promise<void>
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  reset: (openingId?: string) => Promise<void>
  refresh: () => Promise<void>
}

const DEFAULT_SETTINGS: Settings = {
  chesscomUsername: '',
  lichessUsername: '',
  soundOn: true,
  boardTheme: 'green',
  showCoordinates: true,
}

export function useStore(): Store {
  const [cards, setCards] = useState<CardState[]>(() => buildAllCards(loadLocalCards()))
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(LS_SETTINGS) ?? '{}') }
    } catch {
      return DEFAULT_SETTINGS
    }
  })
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<ReviewResult[]>([])

  const refresh = useCallback(async () => {
    try {
      const [remote, remoteSettings] = await Promise.all([api.getCards(), api.getSettings()])
      const map: Record<string, CardState> = {}
      for (const c of remote) map[c.key] = c
      setCards(buildAllCards(map))
      saveLocalCards(map)
      setSettings((s) => ({ ...s, ...remoteSettings }))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const flush = useCallback(async () => {
    if (pending.length === 0) return
    const batch = pending
    setPending([])
    try {
      await api.review(batch)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setPending((p) => [...batch, ...p])
    }
  }, [pending])

  const recordGrade = useCallback(
    (card: CardState, grade: Grade, ms: number) => {
      const now = Date.now()
      const next = applyReview(card, grade, now)
      setCards((prev) => {
        const map = new Map(prev.map((c) => [c.key, c]))
        map.set(next.key, next)
        const arr = [...map.values()]
        const local: Record<string, CardState> = {}
        for (const c of arr) local[c.key] = c
        saveLocalCards(local)
        return arr
      })
      setPending((p) => [...p, { key: card.key, grade, ms }])
      void api
        .putCards(card.openingId, [next])
        .catch(() => {
          /* the review log below is authoritative; card state syncs on refresh */
        })
    },
    [],
  )

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch }
      localStorage.setItem(LS_SETTINGS, JSON.stringify(next))
      return next
    })
    try {
      await api.putSettings(patch)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  const reset = useCallback(async (openingId?: string) => {
    try {
      await api.resetProgress(openingId)
      localStorage.removeItem(LS_CARDS)
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [refresh])

  const byKey = useMemo(() => new Map(cards.map((c) => [c.key, c])), [cards])
  const dueCount = useMemo(
    () => cards.filter((c) => c.dueAt <= Date.now()).length,
    [cards],
  )

  return {
    ready,
    cards,
    settings,
    error,
    byKey,
    dueCount,
    recordGrade,
    flush,
    updateSettings,
    reset,
    refresh,
  }
}

/** Cards belonging to one opening, in trie order. */
export function cardsForOpening(cards: CardState[], openingId: string) {
  return cards.filter((c) => c.openingId === openingId)
}
