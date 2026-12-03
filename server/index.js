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

import { healthCheck, migrate, pool } from './db/pg.js'
import { optionalAuth, pruneSessions } from './lib/auth.js'
import { fail, log, logError } from './lib/http.js'
import authRoutes from './routes/auth.js'
import cardRoutes from './routes/cards.js'
import gameRoutes from './routes/games.js'
import requestRoutes from './routes/requests.js'
import settingsRoutes from './routes/settings.js'
import starredRoutes from './routes/starred.js'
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
  // A shared cache (or a gzip-aware proxy in front of this) must not hand a
  // gzipped body to a client that did not ask for one.
  res.set('Vary', 'Accept-Encoding')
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
api.use('/starred', starredRoutes)
api.use('/requests', requestRoutes)

api.use((_req, res) => fail(res, 404, 'no such endpoint', 'not_found'))

app.use('/api', api)

/* ---------------------------------------------------------------- the SPA */

const dist = resolve(root, 'dist')
if (existsSync(dist)) {
  // Vite has no compression middleware of its own and this project has no
  // `compression` dependency (deliberately: one fewer package in the runtime
  // image). So instead of negotiating Content-Encoding here, every static
  // response advertises `Vary: Accept-Encoding` and leaves the gzip/brotli work
  // to whatever sits in front — Caddy, nginx, a CDN, or the reverse proxy in the
  // compose file. Without a proxy, bodies go out uncompressed, which is correct
  // but larger; see DEPLOY.md, "Compression".

  // Hashed assets are content-addressed: cache them forever.
  app.use(
    '/assets',
    express.static(resolve(dist, 'assets'), {
      immutable: true,
      maxAge: '365d',
      fallthrough: true,
    }),
  )

  // Crawler and PWA files. Mounted BEFORE the SPA fallback below, for the same
  // reason /assets is: a request for /robots.txt must never be answered with
  // index.html. These are served with res.sendFile rather than through
  // express.static, because express.static owns the Cache-Control header
  // (from its maxAge option) and will overwrite anything set before it — three
  // explicit routes are clearer than fighting that, and there are only three.
  //
  //   robots.txt, sitemap.xml — rewritten at build time with VITE_SITE_URL
  //   manifest.webmanifest    — stable for as long as the icons are
  //
  // A day of cache plus a week of stale-while-revalidate: a crawler refetches
  // eventually, a visitor never waits, and a deploy does not need a purge.
  const CRAWLER_CACHE = 'public, max-age=86400, stale-while-revalidate=604800'
  const CRAWLERS = [
    ['/robots.txt', 'text/plain; charset=utf-8'],
    // A sitemap served as text/html is rejected outright by some validators; be
    // explicit rather than trusting the mime table.
    ['/sitemap.xml', 'application/xml; charset=utf-8'],
    ['/manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
  ]
  for (const [path, type] of CRAWLERS) {
    app.get(path, (_req, res, next) => {
      res.set('Cache-Control', CRAWLER_CACHE)
      res.type(type)
      res.sendFile(resolve(dist, path.slice(1)), (err) => {
        // No copy in dist/: a real 404, not the shell with a 200. A soft 404 is
        // how a crawler ends up indexing HTML for /robots.txt.
        if (err) next(err)
      })
    })
  }

  // Brand assets: the icons directory and the social card. Content-stable, so a
  // month of cache, immutable. Mounted by directory (not by file path) because
  // express.static strips the mount prefix before looking up the file.
  const BRAND_CACHE = 'public, max-age=2592000, immutable'
  app.use(
    '/icons',
    express.static(resolve(dist, 'icons'), {
      index: false,
      maxAge: '30d',
      immutable: true,
      fallthrough: true,
    }),
  )
  app.get('/og-image.png', (_req, res, next) => {
    res.set('Cache-Control', BRAND_CACHE)
    res.type('image/png')
    res.sendFile(resolve(dist, 'og-image.png'), (err) => {
      if (err) next(err)
    })
  })

  // Everything else in dist/ (pieces/, the favicon) gets a short cache.
  app.use(express.static(dist, { index: false, maxAge: '1h' }))

  // index.html is the app shell: it must never be cached or a deploy strands
  // browsers on a stale bundle referencing deleted asset hashes.
  //
  // The negative lookahead excludes /api (JSON, never a document) and the three
  // crawler files (already answered above), so a missing one of those 404s
  // honestly instead of returning HTML with a 200.
  app.get(
    /^(?!\/api\b|\/robots\.txt$|\/sitemap\.xml$|\/manifest\.webmanifest$).*/,
    (_req, res) => {
      res.set('Cache-Control', 'no-store, must-revalidate')
      res.sendFile(resolve(dist, 'index.html'))
    },
  )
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

  // Graceful shutdown, written for a container.
  //
  // Docker (and `docker compose down`, and a rolling deploy) sends SIGTERM, then
  // SIGKILL after ten seconds. So: stop accepting connections, let in-flight
  // requests finish, close the pool so Postgres sees a clean disconnect instead
  // of a dropped socket, and only then exit. The image runs tini as PID 1 so
  // this handler is actually reached rather than being the child of a shell
  // that dies first; the code is correct either way. Verified: SIGTERM logs
  // `[api] closed` and exits 0.
  let closing = false
  const shutdown = async (signal) => {
    if (closing) return
    closing = true
    log(`[api] ${signal}, shutting down`)

    // Hard stop if anything hangs (a stuck query, a socket that will not idle).
    const hardStop = setTimeout(() => {
      logError('[api] shutdown timed out, exiting')
      process.exit(1)
    }, 9_000)
    hardStop.unref()

    server.close(async () => {
      try {
        await pool.end()
      } catch (err) {
        logError('[api] pool did not close cleanly:', err?.message ?? err)
      }
      clearTimeout(hardStop)
      log('[api] closed')
      process.exit(0)
    })

    // Node 18+ closes idle keep-alive sockets on close(); ones mid-request are
    // left alone so a review submission is not cut in half.
    server.closeIdleConnections?.()
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('SIGINT', () => void shutdown('SIGINT'))

  return server
}

main().catch((err) => {
  logError('[api] failed to start:', err)
  process.exit(1)
})

export default app
