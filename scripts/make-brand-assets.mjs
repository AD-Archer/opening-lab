// Generates the raster assets that cannot be hand-written: the PWA icons and the
// 1200×630 social card. Run with `node scripts/make-brand-assets.mjs`.
//
// Why a script and not committed HTML: the mark is one SVG path (the cburnett
// knight already in public/pieces/wN.svg) and the card is one page of HTML, so
// the sources are tiny and the PNGs are reproducible. Re-run it after changing
// DESIGN.md's palette.
//
// Chromium and puppeteer-core are expected from the environment, not from this
// project's dependencies — nothing here is needed at runtime.
//
//   CHROMIUM=/usr/bin/chromium PUPPETEER=/tmp/node_modules/puppeteer-core \
//     node scripts/make-brand-assets.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const publicDir = resolve(root, 'public')
const iconsDir = resolve(publicDir, 'icons')

const CHROMIUM = process.env.CHROMIUM ?? '/usr/bin/chromium'
const PUPPETEER =
  process.env.PUPPETEER ?? '/tmp/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

// The domain printed on the card, read from the same variable everything else
// uses (or .env), so a self-hosted build does not advertise someone else's host.
const SITE_HOST = (() => {
  const raw = process.env.VITE_SITE_URL
  if (!raw) {
    // No .env in this process: read it the way vite would, if it exists.
    try {
      const file = readFileSync(resolve(root, '.env'), 'utf8')
      const hit = file.match(/^VITE_SITE_URL=(.+)$/m)
      if (hit) return new URL(hit[1].trim().replace(/\/+$/, '')).host
    } catch {
      /* no .env — fall through to the default */
    }
    return 'opening-lab.tail103651.ts.net'
  }
  return new URL(raw.replace(/\/+$/, '')).host
})()

const { default: puppeteer } = await import(PUPPETEER)

/* ------------------------------------------------------------------- palette */
// Straight from src/index.css @theme. Keep in sync by hand; there are six.

const PAPER = '#EFEEE9'
const PAPER_2 = '#F8F7F3'
const RULE = '#D6D2C7'
const RULE_2 = '#C4BFB2'
const INK = '#171512'
const INK_2 = '#43403A'
const INK_3 = '#66625A'
const FOREST = '#1E4335'
const WOOD_LIGHT = '#E7CFAB'
const WOOD_DARK = '#9C6B44'
const WOOD_FRAME = '#6B4A33'

/* ---------------------------------------------------------------- the mark */

// The knight, taken verbatim from public/pieces/wN.svg, inlined so the icon can
// be recoloured without a second copy of the path data. The glyph is 45×45.
const KNIGHT_PATHS = [
  'M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21',
  'M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3',
]

/**
 * The app mark: the knight inked on the paper stock, inside a hairline rule.
 * `inset` is the fraction of the canvas left as margin — a maskable icon needs
 * its art inside the central 80% safe zone, a normal one can sit closer to the
 * edge.
 */
function markSvg({ size, inset = 0.14, background = PAPER, glyph = INK, frame = RULE_2 }) {
  const pad = size * inset
  const box = size - pad * 2
  const glyphBox = box * 0.72
  const scale = glyphBox / 45
  const offset = pad + (box - glyphBox) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${background}"/>
  <rect x="${pad}" y="${pad}" width="${box}" height="${box}" fill="${PAPER_2}" stroke="${frame}" stroke-width="${Math.max(1, size / 192)}"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})" fill="none" fill-rule="evenodd" stroke="${glyph}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5">
    <path fill="${glyph}" d="${KNIGHT_PATHS[0]}"/>
    <path fill="${glyph}" d="${KNIGHT_PATHS[1]}"/>
  </g>
</svg>`
}

/* --------------------------------------------------------------- the card */

const CARD_CSS = `
  @font-face { font-family: 'Newsreader'; src: local('Newsreader'); }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    width: 1200px; height: 630px;
    background: ${PAPER};
    color: ${INK};
    font-family: 'Newsreader', 'Iowan Old Style', Georgia, 'Times New Roman', serif;
    -webkit-font-smoothing: antialiased;
  }
  .sheet {
    position: relative; width: 100%; height: 100%;
    padding: 56px 64px 0;
    display: grid; grid-template-columns: 1fr 452px; gap: 56px;
  }
  /* printer's registration marks at the four corners of the stock */
  .crop { position: absolute; background: ${RULE_2}; }
  .crop.h { width: 22px; height: 1px; }
  .crop.v { width: 1px; height: 22px; }

  .left { display: flex; flex-direction: column; min-width: 0; }
  .kicker {
    font-size: 13px; letter-spacing: 0.16em; text-transform: uppercase;
    color: ${INK_3}; font-family: 'Archivo', ui-sans-serif, system-ui, sans-serif;
    font-weight: 500; margin: 6px 0 0;
  }
  .wordmark {
    margin: 22px 0 0; font-size: 82px; line-height: 0.94; letter-spacing: -0.024em;
    font-weight: 600; color: ${INK};
  }
  .wordmark .rule {
    display: block; width: 84px; height: 5px; background: ${FOREST}; margin: 20px 0 0;
  }
  .value {
    margin: 26px 0 0; font-size: 33px; line-height: 1.26; color: ${INK_2};
    max-width: 22ch; letter-spacing: -0.006em;
  }
  .value em { font-style: italic; color: ${INK}; }
  /* the score sheet of what is in it — ruled, like a table head */
  .facts {
    margin: 34px 0 0; padding: 14px 0 0; border-top: 1px solid ${RULE};
    max-width: 400px; display: flex; gap: 30px;
    font-family: 'Archivo', ui-sans-serif, system-ui, sans-serif;
    font-size: 13px; color: ${INK_3}; letter-spacing: 0.01em;
  }
  .facts b { font-weight: 600; color: ${INK_2}; }
  .foot {
    margin-top: auto; padding: 0 0 46px;
    display: flex; align-items: baseline; gap: 18px;
    font-family: 'Archivo', ui-sans-serif, system-ui, sans-serif;
  }
  .free {
    font-size: 15px; letter-spacing: 0.02em; font-weight: 600; color: ${FOREST};
    border: 1px solid ${FOREST}; padding: 7px 12px;
  }
  .domain { font-size: 13.5px; color: ${INK_3}; letter-spacing: 0.01em; }

  /* the diagram: a wood frame around an inset surface, coords in the margin */
  figure { margin: 0; align-self: center; }
  .frame {
    width: 452px; height: 452px; background: ${WOOD_FRAME};
    padding: 15px; box-shadow: 0 14px 34px rgba(23, 21, 18, 0.20);
  }
  .surface {
    position: relative; width: 100%; height: 100%;
    display: grid; grid-template-columns: repeat(8, 1fr); grid-template-rows: repeat(8, 1fr);
  }
  .sq { position: relative; }
  .sq.l { background: ${WOOD_LIGHT}; }
  .sq.d { background: ${WOOD_DARK}; }
  .sq svg { position: absolute; inset: 4%; width: 92%; height: 92%; }
  figcaption {
    margin-top: 12px; font-size: 14.5px; font-style: italic; color: ${INK_3};
    text-align: left;
  }
`

// The Italian Game after 1.e4 e5 2.Nf3 Nc6 3.Bc4, Black to move — the same
// diagram the landing page uses.
const ITALIAN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3'

const PIECE_FILES = { k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N', p: 'P' }

function boardHtml(fen) {
  const [placement] = fen.split(' ')
  const rows = placement.split('/')
  const squares = []
  rows.forEach((row, r) => {
    let file = 0
    for (const ch of row) {
      if (/\d/.test(ch)) {
        for (let i = 0; i < Number(ch); i += 1) {
          squares.push({ dark: (r + file) % 2 === 1, piece: null })
          file += 1
        }
      } else {
        squares.push({ dark: (r + file) % 2 === 1, piece: ch })
        file += 1
      }
    }
  })
  return squares
    .map(({ dark, piece }) => {
      if (!piece) return `<div class="sq ${dark ? 'd' : 'l'}"></div>`
      const color = piece === piece.toUpperCase() ? 'w' : 'b'
      const name = `${color}${PIECE_FILES[piece.toLowerCase()]}`
      const svg = readFileSync(resolve(publicDir, 'pieces', `${name}.svg`), 'utf8')
        .replace(/<\?xml[^>]*\?>/g, '')
        .replace(/width="45" height="45"/, 'width="45" height="45"')
      return `<div class="sq ${dark ? 'd' : 'l'}">${svg}</div>`
    })
    .join('\n')
}

function cardHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..600&family=Archivo:wght@400..600&display=swap">
<style>${CARD_CSS}</style>
</head>
<body>
  <div class="sheet">
    <div class="crop h" style="top:28px; left:28px;"></div>
    <div class="crop v" style="top:28px; left:28px;"></div>
    <div class="crop h" style="top:28px; right:28px;"></div>
    <div class="crop v" style="top:28px; right:28px;"></div>
    <div class="crop h" style="bottom:28px; left:28px;"></div>
    <div class="crop v" style="bottom:28px; left:28px;"></div>
    <div class="crop h" style="bottom:28px; right:28px;"></div>
    <div class="crop v" style="bottom:28px; right:28px;"></div>

    <div class="left">
      <p class="kicker">A chess opening trainer</p>
      <h1 class="wordmark">Opening Lab<span class="rule"></span></h1>
      <p class="value">
        Drill the opening.<br>
        Then find where your real<br>
        games <em>leave the book</em>.
      </p>
      <p class="facts">
        <span><b>14</b> openings</span>
        <span><b>283</b> positions</span>
        <span><b>0</b> engine reviews</span>
      </p>
      <div class="foot">
        <span class="free">Free forever</span>
        <span class="domain">${SITE_HOST}</span>
      </div>
    </div>

    <figure>
      <div class="frame">
        <div class="surface">
          ${boardHtml(ITALIAN)}
        </div>
      </div>
      <figcaption>Diagram — Black to move after 3.Bc4.</figcaption>
    </figure>
  </div>
</body>
</html>`
}

/* ------------------------------------------------------------------- render */

mkdirSync(iconsDir, { recursive: true })

const browser = await puppeteer.launch({
  executablePath: CHROMIUM,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
})

async function render(html, width, height, out) {
  const page = await browser.newPage()
  await page.setViewport({ width, height, deviceScaleFactor: 1 })
  await page.setContent(html, { waitUntil: 'networkidle0' })
  // The webfonts come from Google; wait for them or the card falls back to
  // DejaVu and the whole tone of it changes.
  await page.evaluate(() => document.fonts.ready)
  await new Promise((r) => setTimeout(r, 250))
  await page.screenshot({ path: out, type: 'png' })
  await page.close()
  console.log(`  ${out.replace(`${root}/`, '')}  ${width}×${height}`)
}

console.log('icons:')
await render(markSvg({ size: 192, inset: 0.12 }), 192, 192, resolve(iconsDir, 'icon-192.png'))
await render(markSvg({ size: 512, inset: 0.12 }), 512, 512, resolve(iconsDir, 'icon-512.png'))
// Maskable: art inside the central 80% circle, so the platform may crop to any shape.
await render(
  markSvg({ size: 512, inset: 0.2 }),
  512,
  512,
  resolve(iconsDir, 'icon-maskable-512.png'),
)
// Apple touch icons are rendered on the page background and never rounded by us.
await render(
  markSvg({ size: 180, inset: 0.1, background: PAPER, frame: RULE_2 }),
  180,
  180,
  resolve(iconsDir, 'apple-touch-icon.png'),
)
// A plain favicon PNG for clients that ignore the SVG.
await render(markSvg({ size: 32, inset: 0.04 }), 32, 32, resolve(iconsDir, 'favicon-32.png'))

console.log('social:')
await render(cardHtml(), 1200, 630, resolve(publicDir, 'og-image.png'))

await browser.close()

// Sanity: PNG magic bytes, so a silent Chromium failure cannot ship a 0-byte card.
for (const file of [
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'og-image.png',
]) {
  const bytes = readFileSync(resolve(publicDir, file))
  if (bytes.length < 200 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    throw new Error(`not a usable PNG: ${file} (${bytes.length} bytes)`)
  }
}

console.log('\ndone')
