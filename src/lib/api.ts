// Typed fetch wrapper. Session cookie based, so every request must send
// credentials. A 401 surfaces as a typed error the app can route on.
//
// NOTE: server/lib/auth.js is the other half of this contract — the session
// cookie name lives there and in AUTH_COOKIE below.
import type { CardState, GameRecord, OpeningStat, RepStats, ReviewResult, Settings } from './types'
import type {
  DemandReport,
  OpeningRequest,
  PasskeyInfo,
  RequestBulkAction,
  RequestBulkResult,
  RequestEcoBulkResult,
  RequestGroup,
  StreakSnapshot,
  TrainingSuggestion,
  User,
} from './auth-types'

export const AUTH_COOKIE = 'ol_session'

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, message: string, code = 'error') {
    super(message)
    this.status = status
    this.code = code
  }
}

let onUnauthorized: (() => void) | null = null
/** Register a handler so the shell can bounce to /login when a session dies. */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  })
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    let code = 'error'
    try {
      const body = await res.json()
      if (body?.error) msg = body.error
      if (body?.code) code = body.code
    } catch {
      /* non-json error body */
    }
    if (res.status === 401) onUnauthorized?.()
    throw new ApiError(res.status, msg, code)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

const post = <T>(path: string, body?: unknown) =>
  req<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
const put = <T>(path: string, body: unknown) =>
  req<T>(path, { method: 'PUT', body: JSON.stringify(body) })

export const api = {
  health: () => req<{ ok: boolean; db: string }>('/health'),

  /* ---------------------------------------------------------------- auth */
  me: () => req<{ user: User | null }>('/auth/me'),
  register: (body: { email: string; password: string; displayName?: string }) =>
    post<{ user: User }>('/auth/register', body),
  login: (body: { email: string; password: string }) => post<{ user: User }>('/auth/login', body),
  logout: () => post<{ ok: true }>('/auth/logout'),
  updateProfile: (body: { displayName?: string; email?: string }) =>
    put<{ user: User }>('/auth/profile', body),
  changePassword: (body: { currentPassword?: string; newPassword: string }) =>
    post<{ ok: true }>('/auth/password', body),

  /* ------------------------------------------------------------ passkeys */
  passkeys: () => req<{ passkeys: PasskeyInfo[] }>('/auth/passkeys'),
  renamePasskey: (id: string, name: string) =>
    put<{ ok: true }>(`/auth/passkeys/${encodeURIComponent(id)}`, { name }),
  deletePasskey: (id: string) =>
    req<{ ok: true }>(`/auth/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /* ------------------------------------------------------------ settings */
  getSettings: () => req<Partial<Settings>>('/settings'),
  putSettings: (patch: Partial<Settings>) => put<Partial<Settings>>('/settings', patch),

  /* --------------------------------------------------------------- cards */
  getCards: () => req<CardState[]>('/cards'),
  putCards: (openingId: string, cards: CardState[]) =>
    put<{ ok: true; count: number }>(`/cards/${openingId}`, { cards }),
  review: (results: ReviewResult[]) =>
    post<{ ok: true; reviewed: number }>('/cards/review', { results }),
  resetProgress: (openingId?: string) =>
    post<{ ok: true }>('/cards/reset', { openingId: openingId ?? null }),

  /* --------------------------------------------------------------- stats */
  getStats: () => req<RepStats & { covered: number }>('/stats'),
  getOpeningStats: () => req<OpeningStat[]>('/stats/openings'),
  getSuggestion: () => req<TrainingSuggestion>('/stats/suggestion'),
  recordTraining: (body: { openingId: string; mode: string }) =>
    post<{ ok: true }>('/stats/training', body),

  /* ------------------------------------------------------------- starred */
  /** The practice queue: starred opening ids, newest first. */
  getStarred: () => req<{ openingIds: string[] }>('/starred'),
  /** Star one opening. Idempotent; safe to fire optimistically. */
  starOpening: (openingId: string) =>
    put<{ starred: true }>(`/starred/${encodeURIComponent(openingId)}`, {}),
  /** Unstar one opening. Idempotent; safe to fire optimistically. */
  unstarOpening: (openingId: string) =>
    req<{ starred: false }>(`/starred/${encodeURIComponent(openingId)}`, { method: 'DELETE' }),
  /** Replace the whole queue in one call — bulk edits and a future reorder. */
  putStarred: (openingIds: string[]) => put<{ openingIds: string[] }>('/starred', { openingIds }),

  /* --------------------------------------------------------------- games */
  getGames: (limit = 200) => req<GameRecord[]>(`/games?limit=${limit}`),
  sync: (body: { source: 'chess.com' | 'lichess'; username: string; months?: number }) =>
    post<{ ok: true; imported: number; skipped: number; username: string; source: string }>(
      '/sync',
      body,
    ),
  syncStatus: () =>
    req<{ syncs: { source: string; username: string; games: number; importedAt: number }[] }>(
      '/sync',
    ),
  importPgn: (pgn: string, username: string, source: 'chess.com' | 'lichess') =>
    post<{ ok: true; imported: number; skipped: number }>('/sync/pgn', { pgn, username, source }),

  /* ------------------------------------------------------------ requests */
  submitRequest: (body: SubmitRequestBody) => post<{ request: OpeningRequest }>('/requests', body),
  myRequests: () => req<{ requests: OpeningRequest[] }>('/requests/mine'),
  adminRequests: (status?: string) =>
    req<{ requests: OpeningRequest[] }>(`/requests${status ? `?status=${status}` : ''}`),
  updateRequest: (id: number, body: { status?: string; adminNote?: string }) =>
    put<{ request: OpeningRequest }>(`/requests/${id}`, body),

  /**
   * Aggregate demand across every user. Admin only.
   *
   * `prepEcos` is the set of ECO codes the local library has a repertoire for —
   * the server cannot know them, so we compute them here and pass them along.
   * They are only used to filter `unrequestedHeavy`.
   */
  demandReport: (prepEcos: string[] = []) => {
    const q = prepEcos.length ? `?prepEcos=${encodeURIComponent(prepEcos.join(','))}` : ''
    return req<DemandReport>(`/requests/demand${q}`)
  },
  /** Mark every pending request for one ECO as planned, in one call. */
  acceptDemand: (eco: string, adminNote?: string) =>
    put<{ ok: true; eco: string; accepted: number; requests: OpeningRequest[] }>(
      `/requests/demand/${encodeURIComponent(eco)}/accept`,
      adminNote === undefined ? {} : { adminNote },
    ),
  /** Grouped triage queue: pending + accepted requests, one row per opening. */
  requestGroups: () => req<{ groups: RequestGroup[] }>('/requests/groups'),
  /** Act on many requests by id, in one transaction. */
  bulkRequests: (body: { ids: number[]; action: RequestBulkAction; adminNote?: string }) =>
    req<RequestBulkResult>('/requests/bulk', { method: 'PATCH', body: JSON.stringify(body) }),
  /** Act on every request for one ECO — the "three people asked for this" case. */
  bulkRequestsByEco: (body: { eco: string; action: RequestBulkAction; adminNote?: string; onlyPending?: boolean }) =>
    req<RequestEcoBulkResult>('/requests/by-eco', { method: 'PATCH', body: JSON.stringify(body) }),

  /* ------------------------------------------------------------- streaks */
  /** The cheap poll: current/longest run, today's count, goal, 30-day grid. */
  getStreak: () =>
    req<StreakSnapshot>(`/stats/streak?tzOffsetMinutes=${new Date().getTimezoneOffset()}`),
  setDailyGoal: (goal: number) =>
    put<{ goal: number; todayCount: number; goalMet: boolean }>(
      `/stats/goal?tzOffsetMinutes=${new Date().getTimezoneOffset()}`,
      { goal },
    ),
}

/** Body of POST /api/requests. `opening` is the only required field. */
export interface SubmitRequestBody {
  opening: string
  side?: 'white' | 'black'
  reason?: string
  /** ECO code the request is about, e.g. "B12" */
  eco?: string
  /** how many of your own games were in it when you asked */
  gameCount?: number
  /** your win rate in it, 0..100, when known */
  winRate?: number | null
}
