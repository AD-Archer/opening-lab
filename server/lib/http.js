// Tiny shared helpers: a gated logger and a consistent error envelope.
//
// Every route answers failures as `{ error, code }` with a status that matches
// the code, so the client can branch on `code` instead of parsing prose.

/** Log only outside tests. Never used on a hot path. */
export function log(...args) {
  if (process.env.NODE_ENV === 'test') return
  console.log(...args)
}

/** Same, for recoverable-but-worth-knowing failures. */
export function logError(...args) {
  if (process.env.NODE_ENV === 'test') return
  console.error(...args)
}

/** Most specific Postgres/HTTP status carried by an error, or `fallback`. */
export function statusOf(err, fallback = 500) {
  const n = Number(err?.status)
  return Number.isFinite(n) && n >= 400 && n <= 599 ? n : fallback
}

/** Error code carried by an error, or a default for the status. */
export function codeOf(err, fallback = 'error') {
  return typeof err?.code === 'string' && err.code ? err.code : fallback
}

/** Throwable error with a status + machine code, for route-level control flow. */
export function httpError(status, message, code = 'error') {
  const err = new Error(message)
  err.status = status
  err.code = code
  return err
}

/** Send `{ error, code }`. */
export function fail(res, status, error, code = 'error') {
  return res.status(status).json({ error, code })
}

/** Send an error that already knows its status/code. */
export function failFrom(res, err, fallbackStatus = 500) {
  const status = statusOf(err, fallbackStatus)
  const code = codeOf(err, status === 401 ? 'unauthenticated' : 'error')
  if (status >= 500) logError('[api]', err)
  return fail(res, status, String(err?.message ?? err), code)
}
