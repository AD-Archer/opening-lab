// Per-route document metadata.
//
// An SPA has exactly one index.html, so the head ships with the shell: the
// title, description, canonical, Open Graph and Twitter tags there are written
// for the front page. This module rewrites them as the route changes, so every
// public page gets its own title, its own description, its own canonical and a
// correct og:url instead of inheriting the landing page's.
//
// Three rules it keeps:
//
//   1. The static head and this file must say the same thing. index.html is what
//      a crawler that does not execute JavaScript reads; this is what a browser
//      (and a JavaScript-capable crawler) reads. They are deliberately duplicative
//      and the values below mirror the ones in index.html.
//   2. Every absolute URL is built from VITE_SITE_URL, resolved once at build
//      time. A self-hoster sets one variable and every canonical, og:url and
//      og:image in the app follows.
//   3. Structured data describes only what is true. No aggregateRating, no
//      review count, and no WebSite SearchAction: the only search in the product
//      is the library filter behind sign-in, and it has no public result URL a
//      crawler could hit. Claiming otherwise would be a lie in a machine
//      readable format, which is the worst kind.
//
// Usage:
//
//   <Seo title="…" description="…" path="/login" />
//   useSeo({ … })            // the hook, for a page that cannot render early
import { useEffect } from 'react'
import type { JSX } from 'react'

/* ----------------------------------------------------------------- the site */

/** Canonical deployment, overridable at build time with VITE_SITE_URL. */
export const SITE_URL: string = (
  import.meta.env.VITE_SITE_URL ?? 'https://opening-lab.tail103651.ts.net'
).replace(/\/+$/, '')

export const SITE_NAME = 'Opening Lab'

const DEFAULT_IMAGE = '/og-image.png'

/** Absolute URL for a site-relative path. */
export function siteUrl(path = '/'): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

/* ------------------------------------------------------------ structured data */

export type JsonLd = Record<string, unknown>

/**
 * The site-wide graph: what the thing is, what it costs, what it runs on.
 * Mirrored statically in index.html so it survives a crawler without JS.
 */
export function appJsonLd(): JsonLd[] {
  return [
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
}

/* --------------------------------------------------------------- DOM writers */

/**
 * Upsert a <meta> by its identifying attribute. Existing tags are updated in
 * place rather than duplicated, so the head never ends up with two og:titles.
 */
function upsertMeta(ident: 'name' | 'property', key: string, content: string): void {
  const selector = `meta[${ident}="${key}"]`
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(ident, key)
    el.dataset.seo = 'route'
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
    el.dataset.seo = 'route'
    document.head.appendChild(el)
  }
  if (el.getAttribute('href') !== href) el.setAttribute('href', href)
}

const JSONLD_ID = 'seo-route-jsonld'
// The static graph from index.html is parked — not deleted — while a route
// supplies its own, so the page describes the app exactly once and the original
// block is still there if this component unmounts without a replacement.
const STATIC_JSONLD = 'script[data-seo-static]'

function parkStaticJsonLd(parked: boolean): void {
  for (const el of document.querySelectorAll<HTMLScriptElement>(STATIC_JSONLD)) {
    if (parked) {
      if (el.type !== 'application/x-seo-parked') {
        el.dataset.seoOriginalType = el.type
        el.type = 'application/x-seo-parked'
      }
    } else if (el.dataset.seoOriginalType) {
      el.type = el.dataset.seoOriginalType
      delete el.dataset.seoOriginalType
    }
  }
}

/* ------------------------------------------------------------------- the hook */

export interface SeoProps {
  /** Full document title. Distinct per route; do not append the site name twice. */
  title: string
  /** ~120–160 characters. Written as a sentence, not a keyword soup. */
  description: string
  /** Site-relative route, e.g. '/login'. Becomes the canonical and og:url. */
  path: string
  /** Defaults to 'index,follow'. */
  robots?: string
  /** Site-relative image path. Defaults to the generated social card. */
  image?: string
  /** Defaults to 'website'. */
  type?: 'website' | 'article'
  /** Route-specific structured data, merged into one @graph. */
  jsonLd?: JsonLd[]
}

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
  // A stable key for the graph, so an array literal prop does not re-run the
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

    const existing = document.getElementById(JSONLD_ID)
    if (graph) {
      const el = document.createElement('script')
      el.type = 'application/ld+json'
      el.id = JSONLD_ID
      el.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': JSON.parse(graph) })
      existing?.remove()
      document.head.appendChild(el)
      parkStaticJsonLd(true)
    } else if (existing) {
      existing.remove()
      parkStaticJsonLd(false)
    }

    return () => {
      const mine = document.getElementById(JSONLD_ID)
      if (mine) {
        mine.remove()
        parkStaticJsonLd(false)
      }
    }
  }, [title, description, path, robots, image, type, graph])
}

/**
 * Declarative form: render it at the top of a page and it writes the head.
 * Always returns null — it has no visual output.
 */
export function Seo(props: SeoProps): JSX.Element | null {
  useSeo(props)
  return null
}
