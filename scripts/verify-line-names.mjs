#!/usr/bin/env node
// Verify the line names shown in the drill header.
//
//   node scripts/verify-line-names.mjs
//
// Imports src/data/openings.ts and src/data/lineNames.ts directly with Node's
// --experimental-strip-types (re-execing itself with the flag if it is
// missing), so it checks the real modules the app imports.
//
// Checks: every opening has an entry, each entry is index-aligned with the
// opening's `lines` array, every name is a non-empty string of at most
// MAX_LENGTH characters, names are unique within an opening, and there are no
// entries for opening ids that do not exist.
//
// Exit code 1 on any failure, 0 when clean.

import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const OPENINGS_TS = resolve(ROOT, 'src/data/openings.ts')
const LINE_NAMES_TS = resolve(ROOT, 'src/data/lineNames.ts')

const MAX_LENGTH = 32

const hasStripTypes = process.execArgv.some((a) => a.includes('strip-types') || a.includes('transform-types'))
if (!hasStripTypes && !process.env.LINE_NAMES_VERIFY_REEXEC) {
  const child = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--no-warnings', fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    { stdio: 'inherit', cwd: ROOT, env: { ...process.env, LINE_NAMES_VERIFY_REEXEC: '1' } },
  )
  if (child.error || child.status === null) {
    console.error('could not re-exec with --experimental-strip-types:', child.error?.message)
    process.exit(1)
  }
  process.exit(child.status)
}

async function load() {
  try {
    const [openingsMod, namesMod] = await Promise.all([
      import(pathToFileURL(OPENINGS_TS).href),
      import(pathToFileURL(LINE_NAMES_TS).href),
    ])
    if (!Array.isArray(openingsMod.OPENINGS)) throw new Error('openings.ts did not export an OPENINGS array')
    const names = namesMod.LINE_NAMES
    if (!names || typeof names !== 'object' || Array.isArray(names)) {
      throw new Error('lineNames.ts did not export a LINE_NAMES object')
    }
    return { openings: openingsMod.OPENINGS, names }
  } catch (err) {
    console.error(`could not load the data modules: ${err?.message ?? err}`)
    process.exit(1)
  }
}

function checkOpening(opening, entry) {
  const errors = []
  if (entry === undefined) return [`no LINE_NAMES entry`]
  if (!Array.isArray(entry)) return [`entry is not an array`]
  const lineCount = opening.lines.length
  if (entry.length !== lineCount) {
    errors.push(`${entry.length} names for ${lineCount} lines`)
  }
  const seen = new Map()
  entry.forEach((name, i) => {
    if (typeof name !== 'string' || name.trim() === '') {
      errors.push(`line ${i}: name is empty or not a string`)
      return
    }
    if (name.length > MAX_LENGTH) {
      errors.push(`line ${i}: "${name}" is ${name.length} characters (max ${MAX_LENGTH})`)
    }
    if (name !== name.trim()) errors.push(`line ${i}: "${name}" has leading or trailing whitespace`)
    if (seen.has(name)) errors.push(`line ${i}: "${name}" duplicates line ${seen.get(name)}`)
    else seen.set(name, i)
  })
  return errors
}

const { openings, names } = await load()
const failures = []
const knownIds = new Set(openings.map((o) => o.id))

console.log(`\nLine names: ${openings.length} openings\n`)
for (const opening of openings) {
  const entry = names[opening.id]
  const errors = checkOpening(opening, entry)
  for (const e of errors) failures.push(`${opening.id}: ${e}`)
  console.log(`${opening.id.padEnd(24)}${errors.length ? 'FAIL' : 'ok'}`)
  if (Array.isArray(entry)) {
    entry.forEach((name, i) => console.log(`  ${i}  ${name}`))
  }
}

for (const id of Object.keys(names)) {
  if (!knownIds.has(id)) failures.push(`${id}: LINE_NAMES has an entry for an opening that does not exist`)
}

if (failures.length) {
  console.log(`\nFAILURES (${failures.length}):`)
  for (const f of failures) console.log(`  - ${f}`)
  console.log('\nFAIL\n')
  process.exit(1)
}

console.log('\nPASS\n')
process.exit(0)
