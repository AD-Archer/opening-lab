// Vite config + the one build-time piece of SEO wiring.
//
// The SPA is deployed at whatever host the operator runs it on, so no absolute
// URL can be baked into a source file. Instead the files that must contain
// absolute URLs (index.html's canonical/og tags, plus robots.txt and
// sitemap.xml) carry a site-URL token, and this plugin substitutes it from
// VITE_SITE_URL at build time (and in the dev server, so dev output matches).
//
// The value comes from the environment or from a .env file, in that order —
// `loadEnv` is what makes a plain `.env` work, which `process.env` alone does
// not. Vite exposes VITE_* to the client through import.meta.env as well, so
// src/components/Seo.tsx reads the same variable and the two can never disagree.
//
// Default: the current deployment. A self-hoster sets VITE_SITE_URL once.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** The placeholder in index.html, public/robots.txt and public/sitemap.xml. */
const TOKEN = '__SITE_URL__'
const DEFAULT_SITE_URL = 'https://opening-lab.tail103651.ts.net'

/** Public files that carry the token and must be rewritten for dist/. */
const TOKENISED = ['robots.txt', 'sitemap.xml'] as const

function seoSiteUrl(siteUrl: string): Plugin {
  let root = process.cwd()

  return {
    name: 'opening-lab:seo-site-url',
    configResolved(config) {
      root = config.root
    },

    // index.html: dev and build both go through this hook, so `npm run dev`
    // serves the same absolute URLs as the built app.
    transformIndexHtml(html) {
      return html.replaceAll(TOKEN, siteUrl)
    },

    // In dev, public/ is served verbatim. Rewrite the two tokenised files on the
    // way out so localhost shows a canonical sitemap rather than a placeholder.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]
        const name = TOKENISED.find((f) => url === `/${f}`)
        if (!name) return next()
        try {
          const body = readFileSync(resolve(root, 'public', name), 'utf8').replaceAll(TOKEN, siteUrl)
          res.setHeader(
            'Content-Type',
            name.endsWith('.xml') ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8',
          )
          res.setHeader('Cache-Control', 'no-cache')
          res.end(body)
        } catch {
          next()
        }
      })
    },

    // After the bundle (and the public/ copy) is on disk, rewrite the copies in
    // dist/ in place. A production server then serves plain files: no runtime
    // templating, no per-request work.
    closeBundle() {
      for (const name of TOKENISED) {
        const file = resolve(root, 'dist', name)
        try {
          const body = readFileSync(file, 'utf8')
          if (body.includes(TOKEN)) writeFileSync(file, body.replaceAll(TOKEN, siteUrl))
        } catch {
          // Not present (a partial build, or a run without public/) — the dev
          // middleware above still serves the right thing.
        }
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const siteUrl = (env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, '')

  return {
    plugins: [react(), tailwindcss(), seoSiteUrl(siteUrl)],
    server: {
      host: '0.0.0.0',
      port: 5180,
      strictPort: true,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8787',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  }
})
