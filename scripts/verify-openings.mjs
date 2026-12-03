#!/usr/bin/env node
// Verify the authored opening library.
//
//   node scripts/verify-openings.mjs
//
// Strategy: try to import src/data/openings.ts directly with Node's
// --experimental-strip-types (re-exec ourselves with the flag if it is missing),
// so the validator always tests the *real* module the app imports. If that is
// not possible on this Node build, fall back to parsing the lines arrays out of
// the .ts source as text — degraded (no type checking, no notes object) but
// still able to prove every move is legal.
//
// Exit code 1 on any failure, 0 when the library is clean.

import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Chess } from 'chess.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const DATA_TS = resolve(ROOT, 'src/data/openings.ts')

// Re-exec ourselves with type stripping enabled so the import below works even
// when the script is invoked as plain `node scripts/verify-openings.mjs`.
const hasStripTypes = process.execArgv.some((a) => a.includes('strip-types') || a.includes('transform-types'))
if (!hasStripTypes && !process.env.OPENING_VERIFY_REEXEC) {
  const child = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--no-warnings', fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    { stdio: 'inherit', cwd: ROOT, env: { ...process.env, OPENING_VERIFY_REEXEC: '1' } },
  )
  if (child.error || child.status === null) {
    console.error('could not re-exec with --experimental-strip-types:', child.error?.message)
  } else if (child.status === 0 || child.status === 1) {
    process.exit(child.status)
  }
}

/* ------------------------------------------------------- load the library */

const FAMILIES = ["King's Pawn", "Queen's Pawn", 'Flank', 'Indian Defenses', 'Sicilian']

async function loadOpenings() {
  try {
    const mod = await import(pathToFileURL(DATA_TS).href)
    if (!Array.isArray(mod.OPENINGS)) {
      throw new Error('module loaded but did not export an OPENINGS array')
    }
    return { openings: mod.OPENINGS, how: 'strip-types import' }
  } catch (err) {
    const text = readFileSync(DATA_TS, 'utf8')
    const openings = parseSource(text)
    return {
      openings,
      how: `text fallback (strip-types failed: ${firstLine(err)})`,
      degraded: true,
    }
  }
}

function firstLine(err) {
  return String((err && err.message) || err).split('\n')[0]
}

/**
 * Last-resort parser: pull `id`/`side`/`lines` out of each object literal in the
 * source. Only used when the TS module cannot be imported.
 */
function parseSource(text) {
  const blocks = text.split(/\n\s*\{\n/).slice(1)
  const out = []
  for (const block of blocks) {
    const id = pick(block, /id:\s*'([^']+)'/)
    const side = pick(block, /side:\s*'(white|black)'/)
    const name = pick(block, /name:\s*'([^']*)'/)
    const eco = pick(block, /eco:\s*'([^']*)'/)
    const family = pick(block, /family:\s*'([^']*)'/)
    const difficulty = Number(pick(block, /difficulty:\s*([123])/))
    const linesBlock = block.match(/lines:\s*\[([\s\S]*?)\n\s*\]/)
    const lines = linesBlock
      ? [...linesBlock[1].matchAll(/'([^']*)'/g)].map((m) => m[1])
      : []
    if (!id) continue
    out.push({ id, name, eco, side, family, difficulty, lines, tags: [] })
  }
  return out
}

function pick(text, re) {
  const m = text.match(re)
  return m ? m[1] : undefined
}

/* ------------------------------------------------------------- validation */

/*
 * Facet vocabulary. These lists MUST stay byte-identical to the union types in
 * src/lib/types.ts (Structure, Style, Method, TheoryLoad, PawnStructure). This
 * script cannot import types, so they are duplicated here and enforced below —
 * add a value in one place, add it in the other, or the run fails.
 */
const STRUCTURES = ['open', 'semi-open', 'closed', 'semi-closed', 'asymmetrical']
const STYLES = ['tactical', 'positional', 'solid', 'aggressive', 'universal']
const METHODS = ['gambit', 'system', 'mainline', 'hypermodern', 'counterattack']
const THEORY_LOADS = ['light', 'moderate', 'heavy']
const PAWN_STRUCTURES = [
  'fixed-center',
  'tension',
  'iqp',
  'hanging-pawns',
  'fianchetto',
  'doubled-pawns',
  'space-grab',
  'symmetrical',
]

/** One entry per single-valued facet dimension, in report order. */
const SINGLE_VALUED = [
  { key: 'structure', label: 'structure', allowed: STRUCTURES },
  { key: 'style', label: 'style', allowed: STYLES },
  { key: 'method', label: 'method', allowed: METHODS },
  { key: 'theory', label: 'theory', allowed: THEORY_LOADS },
]

const MAX_PAWNS = 3

const failures = []
const warnings = []

function fail(openingId, msg) {
  failures.push(`${openingId}: ${msg}`)
}

const SAN_STRICT = /^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?|O-O(-O)?)$/

/** Deepest position (in plies played) where it is the user's turn. */
function lastUserDepth(plies, userIsWhite) {
  let best = -1
  for (let d = 0; d <= plies; d++) {
    if (userIsWhite ? d % 2 === 0 : d % 2 === 1) best = d
  }
  return best
}

function normalize(san) {
  return san.replace(/[+#!?]+$/g, '').replace(/0/g, 'O').trim()
}

/** Replay one line; returns plies or null on failure. */
function replay(opening, line) {
  const sans = line.trim().split(/\s+/).filter(Boolean)
  if (sans.length === 0) {
    fail(opening.id, 'empty line')
    return null
  }
  const chess = new Chess()
  const plies = []
  for (let i = 0; i < sans.length; i++) {
    const san = sans[i]
    const expectedWhite = i % 2 === 0
    if (expectedWhite && chess.turn() !== 'w') {
      fail(opening.id, `ply ${i} — line starts a Black move too early: "${line}"`)
      return null
    }
    if (!expectedWhite && chess.turn() !== 'b') {
      fail(opening.id, `ply ${i} — expected a White move, got "${san}" in "${line}"`)
      return null
    }
    if (!SAN_STRICT.test(san)) {
      fail(opening.id, `ply ${i} — "${san}" is not plain SAN (annotations/check marks/zeros?) in "${line}"`)
    }
    let move
    try {
      move = chess.move(san)
    } catch (err) {
      fail(opening.id, `ply ${i} — ILLEGAL move "${san}" in "${line}" (${firstLine(err)})`)
      return null
    }
    if (!move) {
      fail(opening.id, `ply ${i} — ILLEGAL move "${san}" in "${line}"`)
      return null
    }
    if (move.san !== san) {
      fail(
        opening.id,
        `ply ${i} — SAN is not canonical: wrote "${san}", chess.js says "${move.san}" in "${line}"`,
      )
    }
    plies.push({ san, fen: chess.fen(), white: expectedWhite })
  }
  return plies
}

/**
 * Fold lines into a trie (same shape as src/lib/tree.ts) and count quiz cards:
 * a card exists at every node where it is the user's turn AND we know a move.
 * Depth is plies played, so White is to move at even depths.
 */
function countCards(pliesByLine, userIsWhite) {
  const root = { children: new Map() }
  for (const plies of pliesByLine) {
    let node = root
    for (const p of plies) {
      let child = node.children.get(p.san)
      if (!child) {
        child = { san: p.san, children: new Map() }
        node.children.set(p.san, child)
      }
      node = child
    }
  }

  let cards = 0
  let maxDepth = 0
  const walk = (node, depth) => {
    maxDepth = Math.max(maxDepth, depth)
    const userToMove = userIsWhite ? depth % 2 === 0 : depth % 2 === 1
    if (node.children.size > 0 && userToMove) cards++
    for (const child of node.children.values()) walk(child, depth + 1)
  }
  walk(root, 0)
  return { cards, maxDepth }
}

/* ---------------------------------------------- explanation-field checks */

/** Minimum character counts for the prose fields, per the content spec. */
const MIN_CHARS = { idea: 40, character: 5, structure: 30, plan: 30 }
const KEY_IDEA_MIN_CHARS = 15
const KEY_IDEA_MIN_COUNT = 3
const KEY_IDEA_MAX_COUNT = 4

/** True when a value is a string with at least `min` non-space characters. */
function isProse(value, min) {
  return typeof value === 'string' && value.trim().length >= min
}

function describe(value) {
  if (value === undefined) return 'missing'
  if (value === null) return 'null'
  if (typeof value !== 'string') return `not a string (${typeof value})`
  const len = value.trim().length
  return len === 0 ? 'empty' : `${len} chars`
}

/**
 * Every opening has to explain itself in plain English: why you play it
 * (idea), how it feels (character), the pawn skeleton (structure), what each
 * side is trying to do (plans.white / plans.black) and 3-4 takeaways
 * (keyIdeas). Fails the run when any of them is missing or too short.
 *
 * Counts six checks per opening (keyIdeas counts once however many entries it
 * has), so the report can show e.g. "6/6".
 */
function checkExplanations(opening, id) {
  let ok = 0
  let bad = 0

  const check = (label, value, min) => {
    if (isProse(value, min)) {
      ok++
      return
    }
    fail(id, `${label} must be a string of at least ${min} chars, got ${describe(value)}`)
    bad++
  }

  check('idea', opening.idea, MIN_CHARS.idea)
  check('character', opening.character, MIN_CHARS.character)
  check('structure', opening.structure, MIN_CHARS.structure)

  const plans = opening.plans
  if (plans === null || typeof plans !== 'object' || Array.isArray(plans)) {
    fail(id, `plans must be an object { white, black }, got ${describe(plans)}`)
    bad += 2
  } else {
    check('plans.white', plans.white, MIN_CHARS.plan)
    check('plans.black', plans.black, MIN_CHARS.plan)
  }

  const keyIdeas = opening.keyIdeas
  const badBeforeKeyIdeas = bad
  if (!Array.isArray(keyIdeas)) {
    fail(id, `keyIdeas must be an array of 3-4 non-empty strings, got ${describe(keyIdeas)}`)
    bad++
  } else {
    if (keyIdeas.length < KEY_IDEA_MIN_COUNT || keyIdeas.length > KEY_IDEA_MAX_COUNT) {
      fail(
        id,
        `keyIdeas needs ${KEY_IDEA_MIN_COUNT}-${KEY_IDEA_MAX_COUNT} entries, has ${keyIdeas.length}`,
      )
      bad++
    }
    const seen = new Set()
    keyIdeas.forEach((text, i) => {
      const label = `keyIdeas[${i}]`
      if (!isProse(text, KEY_IDEA_MIN_CHARS)) {
        fail(id, `${label} must be a string of at least ${KEY_IDEA_MIN_CHARS} chars, got ${describe(text)}`)
        bad++
        return
      }
      if (text.trim().length > 110) {
        warnings.push(`${id}: ${label} is ${text.trim().length} chars, the convention is <= 110`)
      }
      const key = text.trim().toLowerCase()
      if (seen.has(key)) fail(id, `${label} duplicates another key idea`)
      seen.add(key)
    })
  }
  if (bad === badBeforeKeyIdeas) ok++

  return { ok, bad, total: ok + bad }
}

/**
 * Facets are the filterable classification (see src/lib/types.ts). Each
 * single-valued dimension must hold exactly one allowed string, `pawns` must be
 * a 1-3 item array of distinct allowed values, and `symmetrical` a boolean.
 * Returns the opening's facets (or null) so the report can build distributions.
 */
function checkFacets(opening, id) {
  const facets = opening.facets
  if (facets === null || typeof facets !== 'object' || Array.isArray(facets)) {
    fail(id, `facets must be an object, got ${describe(facets)}`)
    return null
  }

  for (const { key, allowed } of SINGLE_VALUED) {
    const value = facets[key]
    if (value === undefined) {
      fail(id, `facets.${key} is missing`)
    } else if (!allowed.includes(value)) {
      fail(id, `facets.${key} "${String(value)}" is not one of ${allowed.join(' | ')}`)
    }
  }

  const pawns = facets.pawns
  if (!Array.isArray(pawns)) {
    fail(id, `facets.pawns must be an array, got ${describe(pawns)}`)
  } else if (pawns.length === 0) {
    fail(id, 'facets.pawns must not be empty')
  } else if (pawns.length > MAX_PAWNS) {
    fail(id, `facets.pawns has ${pawns.length} entries, max ${MAX_PAWNS}`)
  } else {
    const seen = new Set()
    for (const p of pawns) {
      if (!PAWN_STRUCTURES.includes(p)) {
        fail(id, `facets.pawns value "${String(p)}" is not one of ${PAWN_STRUCTURES.join(' | ')}`)
      } else if (seen.has(p)) {
        fail(id, `facets.pawns lists "${p}" twice`)
      }
      seen.add(p)
    }
  }

  if (typeof facets.symmetrical !== 'boolean') {
    fail(id, `facets.symmetrical must be a boolean, got ${describe(facets.symmetrical)}`)
  }

  return facets
}

function checkStructure(opening, ids) {
  const id = opening.id ?? '<missing id>'
  for (const field of ['id', 'name', 'eco', 'side', 'family', 'summary', 'lines', 'difficulty', 'tags']) {
    if (opening[field] === undefined || opening[field] === null || opening[field] === '') {
      fail(id, `missing required field "${field}"`)
    }
  }
  // The text fallback cannot see `facets` (it only scrapes id/side/lines), so
  // checking them there would report false failures for every opening.
  const facets = degraded ? null : checkFacets(opening, id)
  const explain = skipExplanations
    ? { ok: 0, bad: 0, total: 0 }
    : checkExplanations(opening, id)
  if (typeof opening.id === 'string') {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(opening.id)) fail(id, 'id is not a url-safe kebab slug')
    if (ids.has(opening.id)) fail(id, 'duplicate id')
    ids.add(opening.id)
  }
  if (opening.side !== 'white' && opening.side !== 'black') {
    fail(id, `side must be 'white' or 'black', got ${JSON.stringify(opening.side)}`)
  }
  if (![1, 2, 3].includes(opening.difficulty)) {
    fail(id, `difficulty must be 1|2|3, got ${JSON.stringify(opening.difficulty)}`)
  }
  if (opening.eco !== undefined && !/^[A-E]\d{2}$/.test(String(opening.eco))) {
    fail(id, `eco "${opening.eco}" is not a real ECO code`)
  }
  if (opening.family !== undefined && !FAMILIES.includes(opening.family)) {
    warnings.push(`${id}: family "${opening.family}" is outside the agreed set`)
  }
  if (typeof opening.summary === 'string') {
    // strip move numbers like "1.e4" so their dots do not look like full stops
    const plain = opening.summary.replace(/\b\d\.+/g, ' ')
    const sentences = plain.split(/[.!?](\s|$)/).filter((s) => s.trim().length > 0)
    if (sentences.length > 1) warnings.push(`${id}: summary reads as ${sentences.length} sentences, keep it to one`)
  }
  if (opening.tags !== undefined && (!Array.isArray(opening.tags) || opening.tags.length === 0)) {
    warnings.push(`${id}: tags should be a non-empty array`)
  }
  if (!Array.isArray(opening.lines) || opening.lines.length < 3) {
    fail(id, `needs >= 3 lines, has ${opening.lines?.length ?? 0}`)
  }

  return { ...explain, facets }
}

/* ------------------------------------------------------------------- main */

const { openings, how, degraded } = await loadOpenings()

// The text fallback cannot see object values like plans/keyIdeas, so the
// explanation checks would report false failures. Note it instead of crying wolf.
const skipExplanations = Boolean(degraded)

if (!Array.isArray(openings) || openings.length === 0) {
  console.error('FAIL — no openings loaded from', DATA_TS)
  process.exit(1)
}

const ids = new Set()
const rows = []
const facetRows = []
let totalLines = 0
let totalCards = 0
let totalExplainOk = 0
let totalExplainBad = 0
const perSide = { white: 0, black: 0 }

for (const opening of openings) {
  const explain = checkStructure(opening, ids)
  const id = opening.id ?? '<missing id>'
  const userIsWhite = opening.side === 'white'
  const lines = Array.isArray(opening.lines) ? opening.lines : []
  const pliesByLine = []
  let openingOk = true

  const seen = new Map()
  for (const line of lines) {
    const key = line.trim().split(/\s+/).filter(Boolean).join(' ')
    if (seen.has(key)) {
      fail(id, `duplicate line "${line}"`)
      openingOk = false
    }
    seen.set(key, true)

    const plies = replay(opening, line)
    if (!plies) {
      openingOk = false
      continue
    }
    if (plies.length < 8 || plies.length > 18) {
      fail(id, `line has ${plies.length} plies, must be 8–18: "${line}"`)
      openingOk = false
    }
    // A line must reach at least one user-turn position after the opening seed,
    // otherwise it contributes no drillable card at all.
    const lastUserPly = lastUserDepth(plies.length, userIsWhite)
    if (lastUserPly < 2) {
      fail(id, `line ends before the user ever has a decision: "${line}"`)
      openingOk = false
    }
    pliesByLine.push(plies)
  }

  // prefix relations: shorter line that is a strict prefix of a longer one
  for (const a of pliesByLine) {
    for (const b of pliesByLine) {
      if (a === b || a.length >= b.length) continue
      const isPrefix = a.every((p, i) => p.san === b[i].san)
      if (isPrefix) {
        warnings.push(
          `${id}: line of ${a.length} plies is a strict prefix of a ${b.length}-ply line — intentional truncation, drills stop cleanly`,
        )
      }
    }
  }

  const { cards, maxDepth } = countCards(pliesByLine, userIsWhite)
  if (cards < 8) {
    fail(id, `only ${cards} quiz cards, need >= 8`)
    openingOk = false
  }

  // notes: `<existingId>:<plyIndex>`
  let noteCount = 0
  if (opening.notes !== undefined) {
    if (typeof opening.notes !== 'object' || Array.isArray(opening.notes)) {
      fail(id, 'notes must be a Record<string, string>')
      openingOk = false
    } else {
      const knownIds = new Set(openings.map((o) => o.id))
      for (const [key, value] of Object.entries(opening.notes)) {
        noteCount++
        const m = /^([a-z0-9]+(?:-[a-z0-9]+)*):(\d+)$/.exec(key)
        if (!m) {
          fail(id, `notes key "${key}" does not parse as <openingId>:<plyIndex>`)
          openingOk = false
          continue
        }
        if (!knownIds.has(m[1])) {
          fail(id, `notes key "${key}" references unknown opening "${m[1]}"`)
          openingOk = false
        }
        if (m[1] !== id) {
          warnings.push(`${id}: notes key "${key}" describes another opening`)
        }
        const ply = Number(m[2])
        if (ply >= maxDepth) {
          fail(id, `notes key "${key}" ply ${ply} is beyond the longest line (${maxDepth} plies)`)
          openingOk = false
        }
        if (typeof value !== 'string' || value.trim() === '') {
          fail(id, `notes key "${key}" has an empty note`)
          openingOk = false
          continue
        }
        // If the note opens with a move token, it must be the move that actually
        // sits at that ply in the opening's main (first) line — otherwise the
        // coaching text silently points at the wrong move.
        const main = pliesByLine[0]
        const token = value.trim().replace(/^\.\.\./, '').split(/[\s,;:]/)[0].replace(/[.!?]+$/, '')
        if (main && ply < main.length && SAN_STRICT.test(token) && token !== main[ply].san) {
          fail(
            id,
            `notes key "${key}" says "${token}" but ply ${ply} of the main line is "${main[ply].san}"`,
          )
          openingOk = false
        }
      }
    }
  }

  if (noteCount < 2) {
    fail(id, `only ${noteCount} coaching notes, want 2–3`)
    openingOk = false
  } else if (noteCount > 3) {
    warnings.push(`${id}: ${noteCount} coaching notes, the convention is 2–3`)
  }

  perSide[opening.side] = (perSide[opening.side] ?? 0) + 1
  if (explain.facets) facetRows.push({ id, ...explain.facets })
  totalLines += lines.length
  totalCards += cards
  totalExplainOk += explain.ok
  totalExplainBad += explain.bad
  rows.push({
    id,
    side: opening.side ?? '?',
    lines: lines.length,
    maxPly: maxDepth,
    cards,
    explain: explain.ok,
    explainBad: explain.bad,
    explainTotal: explain.total,
    ok: openingOk,
  })
}

if (perSide.white < 6) fail('library', `needs >= 6 White openings, has ${perSide.white}`)
if (perSide.black < 6) fail('library', `needs >= 6 Black openings, has ${perSide.black}`)

/* ----------------------------------------------------------------- report */

const pad = (s, n) => String(s).padEnd(n)
const padL = (s, n) => String(s).padStart(n)

console.log(`\nOpening library: ${openings.length} openings`)
console.log(`Loaded via: ${how}${degraded ? '  ⚠ DEGRADED' : ''}\n`)
console.log(
  pad('opening', 24) +
    pad('side', 7) +
    padL('lines', 7) +
    padL('max ply', 9) +
    padL('cards', 7) +
    padL('explain', 9) +
    '  result',
)
console.log('-'.repeat(78))
for (const r of rows) {
  console.log(
    pad(r.id, 24) +
      pad(r.side, 7) +
      padL(r.lines, 7) +
      padL(r.maxPly, 9) +
      padL(r.cards, 7) +
      padL(skipExplanations ? 'n/a' : `${r.explain}/${r.explainTotal}`, 9) +
      '  ' +
      (r.ok ? 'ok' : 'FAIL'),
  )
}
console.log('-'.repeat(78))
console.log(
  `total: ${openings.length} openings (${perSide.white} white / ${perSide.black} black), ` +
    `${totalLines} lines, ${totalCards} quiz cards`,
)
console.log(
  skipExplanations
    ? 'explanations: not checked (degraded text fallback cannot read plans/keyIdeas)'
    : `explanations: ${totalExplainOk}/${totalExplainOk + totalExplainBad} field checks ok ` +
        `(idea, character, structure, plans.white, plans.black, keyIdeas per opening)`,
)

/* ----------------------------------------------- facet distribution table */

/**
 * Print the spread of every dimension across the library and flag lazy
 * classification. A dimension where one value covers >70% of the openings is
 * not filtering anything; a value used by exactly one opening is suspicious but
 * sometimes legitimate (the only gambit in the book), so it only warns.
 */
const DEGENERATE_SHARE = 0.7

function distribution(values) {
  const counts = new Map()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return counts
}

function facetReport(facetRows) {
  if (facetRows.length === 0) {
    console.log('facets: not checked (degraded text fallback)')
    return
  }

  console.log('\nfacets:')
  for (const { label, allowed } of SINGLE_VALUED) {
    const counts = distribution(facetRows.map((r) => r[label]))
    const cells = allowed.map((v) => `${v} ${counts.get(v) ?? 0}`).join(' | ')
    console.log(`  ${pad(label + ':', 12)}${cells}`)

    const total = facetRows.length
    const [topValue, topCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? []
    if (topCount / total > DEGENERATE_SHARE) {
      warnings.push(
        `facets.${label}: ${topCount}/${total} openings are "${topValue}" ` +
          `(${Math.round((topCount / total) * 100)}%) — this dimension cannot filter anything`,
      )
    }
    for (const v of allowed) {
      if (counts.get(v) === 1) {
        const only = facetRows.find((r) => r[label] === v)
        warnings.push(`facets.${label}: "${v}" is used by only one opening (${only.id})`)
      }
    }
  }

  const pawnCounts = distribution(facetRows.flatMap((r) => r.pawns))
  const pawnCells = PAWN_STRUCTURES.map((v) => `${v} ${pawnCounts.get(v) ?? 0}`).join(' | ')
  console.log(`  ${pad('pawns:', 12)}${pawnCells}`)
  for (const v of PAWN_STRUCTURES) {
    if (pawnCounts.get(v) === 1) {
      const only = facetRows.filter((r) => r.pawns.includes(v)).map((r) => r.id)
      warnings.push(`facets.pawns: "${v}" occurs in only one opening (${only.join(', ')})`)
    } else if (!pawnCounts.has(v)) {
      warnings.push(`facets.pawns: "${v}" is never used — drop it from the vocabulary or use it`)
    }
  }

  const sym = facetRows.filter((r) => r.symmetrical).length
  console.log(`  ${pad('symmetrical:', 12)}true ${sym} | false ${facetRows.length - sym}`)
  if (sym === 0 || sym === facetRows.length) {
    warnings.push(`facets.symmetrical: all ${facetRows.length} openings have the same value`)
  }
}

facetReport(facetRows)

if (warnings.length) {
  console.log(`\nnotes (${warnings.length}):`)
  for (const w of warnings) console.log(`  · ${w}`)
}

if (failures.length) {
  console.log(`\nFAILURES (${failures.length}):`)
  for (const f of failures) console.log(`  ✗ ${f}`)
  console.log('\nFAIL\n')
  process.exit(1)
}

console.log('\nPASS\n')
process.exit(0)
