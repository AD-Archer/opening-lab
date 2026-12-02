// Opening Lab API — production multi-user wiring.
//
// One process serves JSON at /api/* and the built SPA out of dist/. All state
// lives in Postgres (see server/db/pg.js) and every row is owned by a user;
// authentication is a signed-out-proof opaque session cookie.
//
// Boot order matters: migrate() applies schema.sql before anything can query.
import express from 'express'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { healthCheck, migrate } from './db/pg.js'
import { optionalAuth, pruneSessions } from './lib/auth.js'
import { fail, log, logError } from './lib/http.js'
import authRoutes from './routes/auth.js'
import cardRoutes from './routes/cards.js'
import gameRoutes from './routes/games.js'
import requestRoutes from './routes/requests.js'
import settingsRoutes from './routes/settings.js'
import statsRoutes from './routes/stats.js'
import syncRoutes from './routes/sync.js'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const PORT = Number(process.env.PORT ?? 8787)
const IS_PROD = process.env.NODE_ENV === 'production'

const app = express()

// Behind a reverse proxy (tailscale funnel, caddy, fly) we need the real client
// IP for rate limiting and we need Express to know the connection is https.
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.disable('x-powered-by')

/* -------------------------------------------------------- security headers */

// Hand-rolled instead of helmet: a handful of headers, zero dependencies.
const CSP = [
  "default-src 'self'",
  // Vite emits inline <script type="module"> for nothing, but keep self only.
  "script-src 'self'",
  // Tailwind writes inline style="" attributes, so 'unsafe-inline' is required.
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

app.use((_req, res, next) => {
  res.set('Content-Security-Policy', CSP)
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('X-Frame-Options', 'DENY')
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.set('Cross-Origin-Opener-Policy', 'same-origin')
  if (IS_PROD) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  next()
})

/* --------------------------------------------------------------- plumbing */

// Parsing and session lookup are mounted on /api only, so a request for a
// static asset never touches Postgres.
const api = express.Router()
// 25 MB: a pasted multi-game PGN is the only large body we accept.
api.use(express.json({ limit: '25mb' }))
api.use(optionalAuth)

/* ------------------------------------------------------------------ routes */

api.get('/health', async (_req, res) => {
  try {
    const ok = await healthCheck()
    res.status(ok ? 200 : 503).json({ ok, db: 'postgres', uptime: process.uptime() })
  } catch (err) {
    logError('[health]', err?.message ?? err)
    res.status(503).json({ ok: false, db: 'postgres', uptime: process.uptime() })
  }
})

api.use('/auth', authRoutes)
api.use('/settings', settingsRoutes)
api.use('/cards', cardRoutes)
api.use('/games', gameRoutes)
api.use('/sync', syncRoutes)
api.use('/stats', statsRoutes)
api.use('/requests', requestRoutes)

api.use((_req, res) => fail(res, 404, 'no such endpoint', 'not_found'))

app.use('/api', api)

/* ---------------------------------------------------------------- the SPA */

const dist = resolve(root, 'dist')
if (existsSync(dist)) {
  // Hashed assets are content-addressed: cache them forever.
  app.use(
    '/assets',
    express.static(resolve(dist, 'assets'), {
      immutable: true,
      maxAge: '365d',
      fallthrough: true,
    }),
  )
  // Everything else (pieces/, favicon) gets a short cache.
  app.use(express.static(dist, { index: false, maxAge: '1h' }))

  // index.html is the app shell: it must never be cached or a deploy strands
  // browsers on a stale bundle referencing deleted asset hashes.
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.set('Cache-Control', 'no-store, must-revalidate')
    res.sendFile(resolve(dist, 'index.html'))
  })
} else {
  // `npm run dev` serves the SPA from Vite, which proxies /api here. Anything
  // that falls through to this server is therefore a genuine 404 — /api is
  // already handled above, so no path matching is needed.
  app.use((_req, res) => {
    res
      .status(404)
      .type('text/plain')
      .send('Opening Lab API is running. Build the SPA with `npm run build`.')
  })
}

/* --------------------------------------------------------------- fallbacks */

app.use((err, _req, res, _next) => {
  // Body-parser and friends surface `status`/`statusCode`; honour them.
  const status = Number(err?.status ?? err?.statusCode) || 500
  if (status >= 500) logError('[api]', err)
  const code =
    status === 401
      ? 'unauthenticated'
      : status === 403
        ? 'forbidden'
        : status === 413
          ? 'too_large'
          : 'error'
  res.status(status).json({ error: String(err?.message ?? err), code })
})

/* ------------------------------------------------------------------- boot */

async function main() {
  await migrate()
  await pruneSessions().catch(() => {})

  const server = app.listen(PORT, '0.0.0.0', () => {
    log(`opening-lab api on http://127.0.0.1:${PORT}  (db: postgres)`)
  })

  const shutdown = (signal) => {
    log(`[api] ${signal}, shutting down`)
    server.close(() => process.exit(0))
    // Don't hang forever on keep-alive sockets.
    setTimeout(() => process.exit(0), 5_000).unref()
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))

  return server
}

main().catch((err) => {
  logError('[api] failed to start:', err)
  process.exit(1)
})

export default app
