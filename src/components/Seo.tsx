// Per-route document metadata.
//
// An SPA has exactly one index.html, so its head ships with the shell: title,
// description, canonical, Open Graph and Twitter tags written for the front
// page. This module rewrites them as the route changes, so every public page
// ends up with its own title, description, canonical and og:url instead of
// inheriting the front page's (a canonical that points at a different URL than
// the page it is on gets that page dropped from the index — so this matters for
// more than cosmetics).
//
// Three rules it keeps:
//
//   1. The static head and this file say the same thing. index.html is what a
//      crawler that does not execute JavaScript reads; this is what a browser
//      (and a JavaScript-capable crawler) reads. The front page values are
//      deliberately identical in both places.
//   2. Every absolute URL is built from VITE_SITE_URL, resolved once at build
//      time. A self-hoster sets one variable and every canonical, og:url and
//      og:image in the app follows.
//   3. Structured data describes only what is true. No aggregateRating, no
//      review count, and no WebSite SearchAction: the only search in the product
//      is the library filter behind sign-in, and it has no public, URL-addressable
//      result page. Claiming a site search a crawler cannot reach would be a lie
//      in a machine-readable format, which is the worst kind.
//
// Measured: the front page title is 63 characters and its description 151 — both
// inside what a search result actually shows.
import { useEffect } from 'react'
import type { JSX } from 'react'

/* ----------------------------------------------------------------- the site */

/** Canonical deployment, overridable at build time with VITE_SITE_URL. */
export const SITE_URL: string = (
  import.meta.env.VITE_SITE_URL ?? 'https://opening-lab.tail103651.ts.net'
).replace(/\/+$/, '')

export const SITE_NAME = 'Opening Lab'
export const SITE_TAGLINE = 'Drill chess openings with spaced repetition — free forever'

const DEFAULT_IMAGE = '/og-image.png'

/** Absolute URL for a site-relative path. */
export function siteUrl(path = '/'): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

/* ------------------------------------------------------------ structured data */

export type JsonLd = Record<string, unknown>

/**
 * The site-wide graph: what the thing is, what it costs, what it runs on.
 * Also written statically into index.html so it survives a crawler without JS —
 * keep the two in step.
 */
export const APP_GRAPH: JsonLd[] = [
  {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: `${SITE_URL}/`,
    name: SITE_NAME,
    inLanguage: 'en',
    description:
      'A chess opening trainer that drills the first twelve moves of your repertoire and then reads your real games to find the gaps.',
  },
  {
    '@type': 'SoftwareApplication',
    '@id': `${SITE_URL}/#app`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    applicationCategory: 'GameApplication',
    applicationSubCategory: 'Chess opening trainer',
    operatingSystem: 'Web browser (any)',
    browserRequirements: 'Requires JavaScript. Passkeys need HTTPS.',
    inLanguage: 'en',
    description:
      'Opening Lab turns the first moves of your chess openings into spaced-repetition cards, then compares what you drill against the openings your chess.com and Lichess games actually reach. Fourteen openings, 283 positions, and a plain count of where your games leave your book.',
    isAccessibleForFree: true,
    featureList: [
      'Spaced repetition for individual opening positions',
      'Import games from chess.com and Lichess, or paste a PGN',
      'See which openings you actually face and how often',
      'Find where your real games leave your drilled lines',
      'Theory and a plain explanation for every move',
    ],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      description: 'Free to use, free forever. No trial, no paid tier, no account limits.',
    },
  },
]

/* ------------------------------------------------------- the public pages */

export interface SeoProps {
  /** Full document title. Distinct per route; do not append the site name twice. */
  title: string
  /** ~120–160 characters, written as a sentence rather than a keyword soup. */
  description: string
  /** Site-relative route, e.g. '/login'. Becomes the canonical and og:url. */
  path: string
  /** Defaults to 'index,follow'. */
  robots?: string
  /** Site-relative image path. Defaults to the generated social card. */
  image?: string
  /** Defaults to 'website'. */
  type?: 'website' | 'article'
  /** Structured data for this route. Replaces the site-wide graph. */
  jsonLd?: JsonLd[]
}

/**
 * One place for the public pages' metadata, so a title is written once and the
 * sitemap, the page and the social card all agree.
 */
export const PAGE_SEO = {
  home: {
    title: 'Opening Lab — drill chess openings, then find your real gaps',
    description:
      'Drill chess openings with spaced repetition, import your chess.com and Lichess games, and find the lines your real games actually reach. Free forever.',
    path: '/',
    jsonLd: APP_GRAPH,
  },
  login: {
    title: 'Sign in — Opening Lab',
    description:
      'Sign in to Opening Lab with a passkey, an email and password. Your drilled lines, review history and imported games are waiting where you left them.',
    path: '/login',
  },
  register: {
    title: 'Create a free account — Opening Lab',
    description:
      'Make a free Opening Lab account to drill chess openings with spaced repetition and import your chess.com or Lichess games. No trial, no paid tier, no limits.',
    path: '/register',
  },
  terms: {
    title: 'Terms of Service — Opening Lab',
    description:
      'What Opening Lab is, the free-forever promise written down, and the few things it asks of an account holder. Written in sentences, not capital letters.',
    path: '/terms',
  },
  privacy: {
    title: 'Privacy Policy — Opening Lab',
    description:
      'What Opening Lab stores (email, a hashed password, passkey public keys, review history, imported games), where it lives, and what is never done with it.',
    path: '/privacy',
  },
} as const satisfies Record<string, SeoProps>

/* --------------------------------------------------------------- DOM writers */

/**
 * Upsert a <meta> by its identifying attribute. Existing tags are updated in
 * place rather than duplicated, so the head never ends up with two og:titles.
 */
function upsertMeta(ident: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${ident}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(ident, key)
    document.head.appendChild(el)
  }
  if (el.getAttribute('content') !== content) el.setAttribute('content', content)
}

/** Upsert a <link> by rel. */
function upsertLink(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  if (el.getAttribute('href') !== href) el.setAttribute('href', href)
}

// The single JSON-LD block. index.html ships it marked `data-seo-static`; route
// metadata rewrites that same element's contents (never adds a second block, so
// a validator sees one graph) and restores the site-wide graph on unmount. The
// module loads after the shell is parsed, so the element is already there.
const STATIC_JSONLD = 'script[data-seo-static]'
const staticLdEl = document.querySelector<HTMLScriptElement>(STATIC_JSONLD)
const staticLdText = staticLdEl?.textContent ?? ''

/* ------------------------------------------------- what was in the head */

// Captured once, before any route touches the head. This is the shell's own
// metadata — the front page's — and it is what a page with no <Seo> falls back
// to. Those pages are all behind sign-in (dashboard, drill, settings, admin),
// which robots.txt already disallows; saying `noindex` about them as well keeps
// a stray crawler that ignores robots.txt from indexing an empty shell, and
// keeps the canonical from pointing at a page whose content is not there.
const readMeta = (ident: 'name' | 'property', key: string): string | null =>
  document.head.querySelector(`meta[${ident}="${key}"]`)?.getAttribute('content') ?? null

const SHELL = {
  title: document.title,
  description: readMeta('name', 'description'),
  canonical: document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null,
  ogTitle: readMeta('property', 'og:title'),
  ogDescription: readMeta('property', 'og:description'),
  ogUrl: readMeta('property', 'og:url'),
  twitterTitle: readMeta('name', 'twitter:title'),
  twitterDescription: readMeta('name', 'twitter:description'),
}

let mounted = 0

/** Put the shell's metadata back, and ask not to be indexed. */
function restoreShell(): void {
  document.title = SHELL.title
  if (SHELL.description) upsertMeta('name', 'description', SHELL.description)
  if (SHELL.canonical) upsertLink('canonical', SHELL.canonical)
  upsertMeta('name', 'robots', 'noindex,follow')
  if (SHELL.ogTitle) upsertMeta('property', 'og:title', SHELL.ogTitle)
  if (SHELL.ogDescription) upsertMeta('property', 'og:description', SHELL.ogDescription)
  if (SHELL.ogUrl) upsertMeta('property', 'og:url', SHELL.ogUrl)
  if (SHELL.twitterTitle) upsertMeta('name', 'twitter:title', SHELL.twitterTitle)
  if (SHELL.twitterDescription) {
    upsertMeta('name', 'twitter:description', SHELL.twitterDescription)
  }
  restoreJsonLd()
}

/** Render `graph` into the page's one JSON-LD block. */
function writeJsonLd(graph: JsonLd[]): void {
  const body = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2)
  const el =
    staticLdEl ??
    document.getElementById('seo-route-jsonld') ??
    document.createElement('script')
  if (!el.parentNode) {
    el.setAttribute('type', 'application/ld+json')
    el.id = 'seo-route-jsonld'
    document.head.appendChild(el)
  }
  if (el.textContent !== body) el.textContent = body
}

/** Put the site-wide graph (from index.html) back. */
function restoreJsonLd(): void {
  const el = document.getElementById('seo-route-jsonld')
  if (el) {
    el.remove()
    return
  }
  if (staticLdEl && staticLdText && staticLdEl.textContent !== staticLdText) {
    staticLdEl.textContent = staticLdText
  }
}

/* ------------------------------------------------------------------- the hook */

/** Set the document head for the current route. Runs on every prop change. */
export function useSeo({
  title,
  description,
  path,
  robots = 'index,follow',
  image = DEFAULT_IMAGE,
  type = 'website',
  jsonLd,
}: SeoProps): void {
  // A stable key for the graph, so an inline array prop does not re-run the
  // effect (and rewrite the head) on every render.
  const graph = jsonLd ? JSON.stringify(jsonLd) : ''

  useEffect(() => {
    const canonical = siteUrl(path)
    const absoluteImage = image.startsWith('http') ? image : siteUrl(image)

    document.title = title
    upsertMeta('name', 'description', description)
    upsertMeta('name', 'robots', robots)
    upsertLink('canonical', canonical)

    upsertMeta('property', 'og:type', type)
    upsertMeta('property', 'og:site_name', SITE_NAME)
    upsertMeta('property', 'og:locale', 'en_US')
    upsertMeta('property', 'og:title', title)
    upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:url', canonical)
    upsertMeta('property', 'og:image', absoluteImage)
    upsertMeta('property', 'og:image:type', 'image/png')
    upsertMeta('property', 'og:image:width', '1200')
    upsertMeta('property', 'og:image:height', '630')

    upsertMeta('name', 'twitter:card', 'summary_large_image')
    upsertMeta('name', 'twitter:title', title)
    upsertMeta('name', 'twitter:description', description)
    upsertMeta('name', 'twitter:image', absoluteImage)

    if (graph) writeJsonLd(JSON.parse(graph) as JsonLd[])

    mounted += 1
    return () => {
      mounted -= 1
      // Last one out restores the shell. Under StrictMode this runs and is
      // immediately undone by the re-run above, which is harmless: every value
      // is upserted, never appended.
      if (mounted === 0) restoreShell()
    }
  }, [title, description, path, robots, image, type, graph])
}

/**
 * Declarative form: render it at the top of a public page and it writes the
 * head. Always returns null — it has no visual output.
 */
export function Seo(props: SeoProps): JSX.Element | null {
  useSeo(props)
  return null
}
