// Check the hand-written drill clues in src/data/clues/ against the library.
//
//   node --experimental-strip-types scripts/verify-clues.mjs [openingId ...]
//
// For every opening (or only the ones named) it checks that:
//   · every asking position of every line has a clue, and there are no extras
//   · each clue obeys the rules in src/data/clues/index.ts that a machine can
//     check: non-empty, at most 100 characters, a real principle, no SAN of any
//     book move at that position, no square names, no castling notation (and no
//     "castle" or the king-safety principle, labeled "Castle early", when the
//     book move is castling), American spelling, no "!", no
//     emoji, no hype words
//   · consecutive asking positions in one line never repeat the same text
//
// Exit code 1 on any failure, with one line per problem.

import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Chess } from 'chess.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')

const hasStripTypes = process.execArgv.some((a) => a.includes('strip-types') || a.includes('transform-types'))
if (!hasStripTypes) {
  const child = spawnSync(
    process.execPath,
    ['--experimental-strip-types', '--no-warnings', fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    { stdio: 'inherit' },
  )
  process.exit(child.status ?? 1)
}

const { OPENINGS } = await import(pathToFileURL(resolve(ROOT, 'src/data/openings.ts')).href)

const PRINCIPLES = new Set([
  'center',
  'knights-before-bishops',
  'one-piece-once',
  'king-safety',
  'no-pawn-grabbing',
  'connect-rooks',
  'every-move-a-job',
  'structure',
])
const BRITISH =
  /\b(centre|centres|centred|colour|defence|defences|favour|favourite|organis\w*|analys(e|ed|ing)|manoeuvr\w*|licence|practise)\b/i
const HYPE = /\b(supercharge|unlock)\w*/i
const EMOJI = /\p{Extended_Pictographic}/u
const SQUARE = /\b[a-h][1-8]\b/
const FILE_NAME = /\b[a-h]-(file|pawn)s?\b/i
const MAX = 100

const key = (fen) => fen.split(' ').slice(0, 4).join(' ')
const camel = (id) => id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const only = new Set(process.argv.slice(2))
const problems = []
let checked = 0

for (const opening of OPENINGS) {
  if (only.size && !only.has(opening.id)) continue
  const us = opening.side === 'white' ? 'w' : 'b'
  let clues
  try {
    const mod = await import(pathToFileURL(resolve(ROOT, `src/data/clues/${opening.id}.ts`)).href)
    clues = mod[camel(opening.id)]
  } catch (e) {
    problems.push(`${opening.id}: cannot load clue file (${e.message})`)
    continue
  }
  if (!clues) {
    problems.push(`${opening.id}: clue file does not export ${camel(opening.id)}`)
    continue
  }

  // every book move at every position, across all lines
  const bookAt = new Map()
  const lines = opening.lines.map((l) => l.trim().split(/\s+/))
  for (const sans of lines) {
    const c = new Chess()
    for (const san of sans) {
      const k = key(c.fen())
      if (!bookAt.has(k)) bookAt.set(k, new Set())
      bookAt.get(k).add(san)
      c.move(san)
    }
  }

  const expected = new Set()
  lines.forEach((sans, li) => {
    const c = new Chess()
    let prevText = null
    // squares our pieces have landed on, so a second move of one piece is known
    const movedBefore = new Set()
    sans.forEach((san, ply) => {
      if (c.turn() === us) {
        const id = `${key(c.fen())}|${san}`
        expected.add(id)
        const clue = clues[id]
        const where = `${opening.id} line ${li + 1} ply ${ply} (${san})`
        if (!clue) problems.push(`${where}: missing clue`)
        else {
          const t = clue.text ?? ''
          if (!t.trim()) problems.push(`${where}: empty text`)
          if (t.length > MAX) problems.push(`${where}: ${t.length} chars, max ${MAX}`)
          if (!PRINCIPLES.has(clue.principle)) problems.push(`${where}: unknown principle "${clue.principle}"`)
          for (const book of bookAt.get(key(c.fen()))) {
            const bare = book.replace(/[+#]/g, '')
            if (new RegExp(`(^|[^A-Za-z0-9])${escape(bare)}($|[^A-Za-z0-9])`).test(t))
              problems.push(`${where}: names a book move "${bare}"`)
          }
          if (SQUARE.test(t)) problems.push(`${where}: names a square "${t.match(SQUARE)[0]}"`)
          if (FILE_NAME.test(t)) problems.push(`${where}: names a file "${t.match(FILE_NAME)[0]}"`)
          if (/\b(O-O|0-0)\b/.test(t)) problems.push(`${where}: castling notation`)
          if (san.startsWith('O-O') && /castl/i.test(t)) problems.push(`${where}: says "castle" when the move is castling`)
          // The drill prints the principle's name above the clue as advice, so the
          // label must not argue with the move. "Castle early" either names the
          // move (castling) or points at one that cannot be played yet; "Don't
          // move the same piece twice" is wrong on a piece's second move.
          if (clue.principle === 'king-safety')
            problems.push(`${where}: principle king-safety is labeled "Castle early", which names or contradicts the move`)
          if (clue.principle === 'one-piece-once' && movedBefore.has(new Chess(c.fen()).move(san).from))
            problems.push(`${where}: labeled "Don't move the same piece twice" on that piece's second move`)
          if (t.includes('!')) problems.push(`${where}: exclamation mark`)
          if (EMOJI.test(t)) problems.push(`${where}: emoji`)
          if (BRITISH.test(t)) problems.push(`${where}: British spelling "${t.match(BRITISH)[0]}"`)
          if (HYPE.test(t)) problems.push(`${where}: hype word`)
          if (prevText !== null && t && t === prevText) problems.push(`${where}: same text as the previous asking position`)
          prevText = t
          checked++
        }
      }
      const m = c.move(san)
      if (m.color === us) {
        movedBefore.delete(m.from)
        movedBefore.add(m.to)
      }
    })
  })

  for (const id of Object.keys(clues)) {
    if (!expected.has(id)) problems.push(`${opening.id}: extra clue not in any line: ${id}`)
  }
}

for (const p of problems) console.log(`FAIL ${p}`)
console.log(`${checked} clues checked, ${problems.length} problem${problems.length === 1 ? '' : 's'}`)
process.exit(problems.length ? 1 : 0)
