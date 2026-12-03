// Verifies the SEO surface against a running build. Nothing here is mocked:
// it fetches the served files, parses the served HTML, and runs the real page
// in Chromium so the runtime <Seo> writes are checked too.
//
//   node server/index.js &          # or `just run`
//   node scripts/verify-seo.mjs
//
// Env: BASE_URL (default http://127.0.0.1:8787), CHROMIUM, PUPPETEER.
//
// Exit code is 1 if any assertion fails, so it works as a CI gate.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const BASE = (process.env.BASE_URL ?? 'http://127.0.0.1:8787').replace(/\/+$/, '')
const CHROMIUM = process.env.CHROMIUM ?? '/usr/bin/chromium'
const PUPPETEER =
  process.env.PUPPETEER ?? '/tmp/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

// The absolute URLs in robots.txt and sitemap.xml are built from VITE_SITE_URL,
// not from wherever the app happens to be served, so they are read from the
// build rather than assumed. SITE_URL overrides this (e.g. when checking a build
// made for the real domain while serving it on localhost).
let SITE = (process.env.SITE_URL ?? '').replace(/\/+$/, '')

/** @returns {string[]} absolute public URLs, once SITE is known */
const expectedSitemap = () => ['/', '/register', '/login', '/terms', '/privacy'].map((p) => `${SITE}${p}`)

let failures = 0
let checks = 0

function ok(name, detail = '') {
  checks += 1
  console.log(`  ok   ${name}${detail ? `  ${detail}` : ''}`)
}

function bad(name, detail) {
  failures += 1
  console.log(`  FAIL ${name}  ${detail}`)
}

function assert(name, cond, detail = '') {
  if (cond) ok(name, detail)
  else bad(name, detail || 'assertion failed')
  return cond
}

/**
 * Heading outline problems, as a list of sentences (empty means clean).
 *
 * The rules are the ones a document outline actually has: exactly one <h1>,
 * no level skipped going down (h2 → h4 is a break), and no heading whose text
 * ends in a stray glyph borrowed from a control that got put inside it — which
 * is what happened on the legal pages before the "#" anchor moved out of the
 * <h2>. A heading's text is its accessible name; junk in it is junk in the
 * outline a search engine summarises.
 */
function outlineProblems(headings) {
  const problems = []
  const h1s = headings.filter((h) => h.level === 1)
  if (h1s.length !== 1) problems.push(`${h1s.length} h1 elements`)
  if (headings.length && headings[0].level !== 1) problems.push('first heading is not an h1')

  let prev = 0
  for (const h of headings) {
    if (prev && h.level > prev + 1) problems.push(`h${prev} → h${h.level} ("${h.text}") skips a level`)
    prev = h.level
  }

  for (const h of headings) {
    if (!h.text) problems.push(`empty h${h.level}`)
    else if (/[#$¶↗]$/.test(h.text)) problems.push(`h${h.level} ends in a control glyph: "${h.text}"`)
  }
  return problems
}

/* --------------------------------------------------------------- the files */

console.log(`\nserved files  (${BASE})\n`)

const FILES = [
  ['/robots.txt', 'text/plain', 'Sitemap:'],
  ['/sitemap.xml', 'xml', '<urlset'],
  ['/manifest.webmanifest', 'manifest+json', '"short_name"'],
  ['/og-image.png', 'image/png', 'PNG'],
  ['/icons/icon-192.png', 'image/png', 'PNG'],
  ['/icons/icon-512.png', 'image/png', 'PNG'],
  ['/icons/apple-touch-icon.png', 'image/png', 'PNG'],
]

const bodies = {}
for (const [path, type, needle] of FILES) {
  const res = await fetch(`${BASE}${path}`)
  const buf = Buffer.from(await res.arrayBuffer())
  const text = buf.toString('utf8')
  bodies[path] = path.endsWith('.png') ? buf : text
  const contentType = res.headers.get('content-type') ?? ''
  assert(`${path} → 200`, res.status === 200, `status ${res.status}`)
  assert(`${path} content-type is ${type}`, contentType.includes(type), contentType)
  if (path.endsWith('.png')) {
    assert(`${path} is a PNG`, buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG')
  } else {
    assert(`${path} contains ${needle}`, text.includes(needle))
  }
  const cache = res.headers.get('cache-control') ?? ''
  assert(`${path} is cacheable`, /max-age=\d+/.test(cache), cache)
  assert(`${path} varies on Accept-Encoding`, res.headers.get('vary')?.includes('Accept-Encoding'))
}

// The SPA fallback must not swallow any of them: a body that starts with <!doctype
// is index.html wearing the wrong hat.
for (const path of ['/robots.txt', '/sitemap.xml', '/manifest.webmanifest']) {
  assert(`${path} was not answered by the SPA shell`, !String(bodies[path]).startsWith('<!doctype'))
}

/* --------------------------------------------------- the build's own origin */

if (!SITE) {
  const html = await (await fetch(`${BASE}/`)).text()
  const m = html.match(/<link rel="canonical" href="([^"]+)"/)
  SITE = (m?.[1] ?? '').replace(/\/+$/, '')
}
console.log(`\ncanonical origin\n\n  ${SITE}`)
assert('the built app has a canonical origin', /^https?:\/\//.test(SITE), SITE)
assert('no __SITE_URL__ token survived the build', !String(bodies['/robots.txt']).includes('__SITE_URL__'))
assert('no __SITE_URL__ token survived in the sitemap', !String(bodies['/sitemap.xml']).includes('__SITE_URL__'))

/* ------------------------------------------------------------- robots rules */

console.log('\nrobots.txt\n')
const robots = String(bodies['/robots.txt'])
assert('robots allows the front page', robots.includes('Allow: /$'))
for (const p of ['/api/', '/dashboard', '/drill', '/settings', '/account', '/admin/', '/insights', '/requests']) {
  assert(`robots disallows ${p}`, robots.includes(`Disallow: ${p}`))
}
assert('robots points at the sitemap', robots.includes(`Sitemap: ${SITE}/sitemap.xml`))

/* ---------------------------------------------------------------- the card */

console.log('\nsocial card\n')
const png = bodies['/og-image.png']
// PNG IHDR: width and height are big-endian uint32 at bytes 16 and 20.
assert('og-image is 1200×630', png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, `${png.readUInt32BE(16)}×${png.readUInt32BE(20)}`)
assert('og-image is not a placeholder', png.length > 20_000, `${(png.length / 1024).toFixed(0)} kB`)

for (const [file, size] of [
  ['icons/icon-192.png', 192],
  ['icons/icon-512.png', 512],
  ['icons/apple-touch-icon.png', 180],
]) {
  const buf = readFileSync(resolve(root, 'public', file))
  assert(`${file} is ${size}×${size}`, buf.readUInt32BE(16) === size && buf.readUInt32BE(20) === size)
}

/* ------------------------------------------------------------------ browser */

console.log('\nrendered page\n')
const { default: puppeteer } = await import(PUPPETEER)
const browser = await puppeteer.launch({
  executablePath: CHROMIUM,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

async function inspect(path) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e.message)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle2', timeout: 30_000 })
  await page.waitForSelector('h1', { timeout: 10_000 })
  const data = await page.evaluate(() => ({
    title: document.title,
    h1s: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
    description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '',
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
    ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? '',
    ogUrl: document.querySelector('meta[property="og:url"]')?.getAttribute('content') ?? '',
    ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? '',
    lang: document.documentElement.lang,
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map(
      (s) => s.textContent,
    ),
    imgsWithoutAlt: [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length,
    srOnly: [...document.querySelectorAll('.sr-only')].map((e) => e.textContent.trim()).join(' '),
    headings: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => ({
      level: Number(h.tagName[1]),
      text: h.textContent.trim().replace(/\s+/g, ' '),
    })),
    linksWithoutText: [...document.querySelectorAll('a[href]')].filter(
      (a) => !a.textContent.trim() && !a.getAttribute('aria-label'),
    ).length,
  }))
  await page.close()
  return { ...data, errors }
}

/* --------------------------------------------------------- the front page */

const home = await inspect('/')

assert('front page has exactly one <h1>', home.h1s.length === 1, `${home.h1s.length}: ${home.h1s.join(' | ')}`)
assert('front page <h1> is the promise', /drill the opening/i.test(home.h1s[0] ?? ''), home.h1s[0])
assert('front page title is right', home.title === 'Opening Lab — drill chess openings, then find your real gaps', home.title)
assert('front page title fits a result', home.title.length <= 65, `${home.title.length} chars`)
assert('front page description is non-empty', home.description.length > 0)
assert('front page description is ~155 chars', home.description.length >= 120 && home.description.length <= 165, `${home.description.length} chars`)
assert('front page description mentions drilling openings', /drill chess openings/i.test(home.description))
assert('front page description mentions spaced repetition', /spaced repetition/i.test(home.description))
assert('front page description mentions chess.com and Lichess', /chess\.com/i.test(home.description) && /lichess/i.test(home.description))
assert('front page description mentions free', /free/i.test(home.description))
assert('front page is indexable', home.robots.includes('index') && home.robots.includes('follow'), home.robots)
assert('canonical is the origin root', home.canonical === `${SITE}/`, home.canonical)
assert('og:url matches the canonical', home.ogUrl === home.canonical, home.ogUrl)
assert('og:title is set', home.ogTitle.length > 0)
assert('og:image is absolute', /^https?:\/\//.test(home.ogImage), home.ogImage)
assert('lang is en', home.lang === 'en', home.lang)
assert('every <img> has an alt attribute', home.imgsWithoutAlt === 0, `${home.imgsWithoutAlt} missing`)
assert('every link has text or a label', home.linksWithoutText === 0, `${home.linksWithoutText}`)
assert('there is a crawlable summary', home.srOnly.length > 300, `${home.srOnly.length} chars`)
assert('no console or page errors', home.errors.length === 0, home.errors.join(' | '))

// A document outline that skips levels or buries a heading behind a control is
// what a summarising crawler reads as the structure of the page.
assert('the landing has an ordered heading outline', outlineProblems(home.headings).length === 0, outlineProblems(home.headings).join('; '))
assert(
  'section headings are real <h2>s, not styled paragraphs',
  home.headings.filter((h) => h.level === 2).length >= 4,
  `${home.headings.filter((h) => h.level === 2).length} h2`,
)

// Exactly one JSON-LD block, it parses, and it says what it claims to say.
assert('exactly one JSON-LD block', home.jsonLd.length === 1, `${home.jsonLd.length}`)
let graph = null
try {
  graph = JSON.parse(home.jsonLd[0])
  ok('JSON-LD parses')
} catch (err) {
  bad('JSON-LD parses', String(err))
}

if (graph) {
  assert('JSON-LD has @context', graph['@context'] === 'https://schema.org')
  const nodes = graph['@graph'] ?? []
  assert('JSON-LD has an @graph', Array.isArray(nodes) && nodes.length > 0)
  const app = nodes.find((n) => n['@type'] === 'SoftwareApplication')
  const site = nodes.find((n) => n['@type'] === 'WebSite')
  assert('JSON-LD has a SoftwareApplication', !!app)
  assert('JSON-LD has a WebSite', !!site)
  if (app) {
    assert('app name is Opening Lab', app.name === 'Opening Lab', app.name)
    assert('app category is GameApplication', app.applicationCategory === 'GameApplication', app.applicationCategory)
    assert('app is free', app.offers?.price === '0', JSON.stringify(app.offers))
    assert('offer currency is USD', app.offers?.priceCurrency === 'USD')
    assert('app description is a real sentence', typeof app.description === 'string' && app.description.length > 80)
    assert('app url is absolute', /^https?:\/\//.test(app.url ?? ''), app.url)
  }
  if (site) {
    assert('WebSite name is Opening Lab', site.name === 'Opening Lab')
    assert('WebSite url is absolute', /^https?:\/\//.test(site.url ?? ''), site.url)
    // An honest graph: no invented ratings, no search a crawler cannot reach.
    assert('no aggregateRating is claimed', !JSON.stringify(graph).includes('aggregateRating'))
    assert('no SearchAction is claimed', !JSON.stringify(graph).includes('SearchAction'))
  }
}

/* ---------------------------------------------------------- the other routes */

const ROUTES = [
  ['/login', 'Sign in — Opening Lab'],
  ['/register', 'Create a free account — Opening Lab'],
  ['/terms', 'Terms of Service — Opening Lab'],
  ['/privacy', 'Privacy Policy — Opening Lab'],
]

console.log('\nother public pages\n')
for (const [path, title] of ROUTES) {
  const page = await inspect(path)
  assert(`${path} title is distinct and correct`, page.title === title, page.title)
  assert(`${path} has one <h1>`, page.h1s.length === 1, `${page.h1s.length}`)
  assert(`${path} has a description`, page.description.length >= 100, `${page.description.length} chars`)
  assert(`${path} canonical is its own URL`, page.canonical === `${SITE}${path}`, page.canonical)
  assert(`${path} is indexable`, page.robots.includes('index'), page.robots)
  assert(`${path} has no page errors`, page.errors.length === 0, page.errors.join(' | '))
  assert(
    `${path} has an ordered heading outline`,
    outlineProblems(page.headings).length === 0,
    outlineProblems(page.headings).join('; '),
  )
  assert(`${path} has no unlabelled links`, page.linksWithoutText === 0, `${page.linksWithoutText}`)
}

/* ------------------------------------------------------------ private pages */

// A route with no <Seo> must not keep the last public page's title and canonical:
// the canonical would then describe a URL whose content is not there, which gets
// both dropped. The catch-all 404 is the reachable such route, and it exercises
// exactly the fallback the signed-in pages rely on.
console.log('\nroute with no metadata of its own\n')
{
  const page = await browser.newPage()
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' })
  await page.waitForSelector('h1')

  const onLogin = await page.evaluate(() => ({
    title: document.title,
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '',
  }))
  assert('/login is indexable while it is shown', onLogin.robots === 'index,follow', onLogin.robots)

  // A real client-side transition to an address with no <Seo> (the catch-all
  // 404). React Router reacts to popstate, so this is the same code path a link
  // click would take — no reload, no fresh shell.
  await page.evaluate(() => {
    window.history.pushState({}, '', '/no-such-page')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await page.waitForFunction(() => document.title !== 'Sign in — Opening Lab', { timeout: 5000 })

  const after = await page.evaluate(() => ({
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '',
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
    ldBlocks: document.querySelectorAll('script[type="application/ld+json"]').length,
    h1s: document.querySelectorAll('h1').length,
  }))
  await page.close()
  assert('the 404 page rendered', after.h1s === 1, `${after.h1s} h1`)
  assert('a route with no metadata asks not to be indexed', after.robots === 'noindex,follow', after.robots)
  assert('a route with no metadata keeps the origin canonical', after.canonical === `${SITE}/`, after.canonical)
  assert('a route with no metadata still has one JSON-LD block', after.ldBlocks === 1, `${after.ldBlocks}`)
}

/* --------------------------------------------------------------- the sitemap */

console.log('\nsitemap.xml\n')
{
  // Parsed with DOMParser in the browser, from the raw bytes — a browser's XML
  // viewer page would otherwise be what gets parsed.
  const raw = String(bodies['/sitemap.xml'])
  const page = await browser.newPage()
  const parsed = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    const error = doc.querySelector('parsererror')
    return {
      ok: !error,
      error: error?.textContent ?? '',
      urls: [...doc.querySelectorAll('url > loc')].map((n) => n.textContent.trim()),
      lastmods: [...doc.querySelectorAll('url > lastmod')].map((n) => n.textContent.trim()),
    }
  }, raw)
  await page.close()
  assert('sitemap parses as XML', parsed.ok, parsed.error)
  assert(
    'sitemap lists exactly the public URLs',
    JSON.stringify(parsed.urls) === JSON.stringify(expectedSitemap()),
    parsed.urls.join(', '),
  )
  assert('every url has a lastmod', parsed.lastmods.length === parsed.urls.length)
  assert(
    'lastmods are ISO dates',
    parsed.lastmods.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    parsed.lastmods.join(', '),
  )
  // Every advertised URL must resolve on the origin being checked, whatever host
  // the sitemap names (a local build for the real domain would fail here, which
  // is the point: it is the deploy's job to make the two agree).
  for (const url of parsed.urls) {
    const res = await fetch(`${BASE}${new URL(url).pathname}`)
    assert(`sitemap entry resolves: ${new URL(url).pathname}`, res.status === 200, `${res.status}`)
  }
}

/* -------------------------------------------------------------------- wrap */

await browser.close()

if (!existsSync(resolve(root, 'public', 'og-image.png'))) bad('og-image.png is committed', 'missing')

console.log(`\n${checks - failures}/${checks} checks passed\n`)
if (failures > 0) process.exit(1)
