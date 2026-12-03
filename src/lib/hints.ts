// Coaching clues for the drill: one sentence about what to think about, read
// off the actual position, that never names the move.
//
// Why the clue must not name the move: the drill is spaced repetition, and a
// card only gets stronger when the user retrieves the answer themselves. A
// hint that says "Nf3" or "the knight to f3" turns recall into reading, and the
// scheduler would then grade a copied answer as a remembered one. So a clue
// points at the *reason* behind the move (an undefended piece, a frozen central
// pawn, a rook with nowhere to go) and leaves the user to find the move that
// answers it.
//
// RANKING, which is the part that matters and used to be wrong:
//
// The old engine scored a fixed `strength` per detector, so a weak-but-true
// generic fact ("a knight has not moved yet") could outrank the specific idea
// the position was actually about (you need to bring the rook across). A clue
// is not worth anything because it is easy to detect; it is worth something
// because it is about what you should be thinking about *now*. So every signal
// carries a `tier` — how concrete and current it is — and selection sorts by
// tier first, strength second, and "did this just appear" third:
//
//   4  urgent and concrete: a piece is hanging, the king can no longer castle
//   3  concrete plan: a frozen central pawn and the file a rook wants, a pawn
//      break that is available, a back rank holding the rooks in
//   2  structural / central: pawn structure, who owns the middle
//   3/2 king safety that is still in play
//   1  generic development: knights and bishops that have not moved
//   0  a stage fallback, true of almost any position
//
// The relevance signal is a diff: the same detectors are run on the position
// two plies back, and any fact that was not true then is marked fresh. A fact
// that *just appeared* is what the user's own last move changed, so it is what
// the next move has to answer.
//
// Repetition: the drill passes the clues it has already given in this line, and
// a signal whose fact was just used is skipped, so a line cannot say "knights
// haven't moved" twice in a row. Only when every signal is suppressed does the
// engine fall back, and then it picks a wording that has not been used recently.
//
// The rules every clue obeys, enforced by the bank below rather than at
// runtime: no squares, no piece-plus-destination, no SAN, no castling notation,
// at most 90 characters, American spelling, no exclamation marks.
//
// Pure and deterministic: the same (fen, ply, side, context) always produces
// the same clue. `ply` picks the stage, a hash of the position picks the
// fallback principle, and the FEN's move clock picks the wording.

import { Chess, type Square } from 'chess.js'
import type { PrincipleId } from '../data/theory'

export interface Clue {
  /** a PrincipleId from src/data/theory.ts, so the UI can label the nudge */
  principle: string
  /** one situational sentence, max 90 characters */
  text: string
  /**
   * True when the sentence came from a detector that actually read the position
   * (king safety, tension, loose pieces, structure, rooks...). False for the
   * stage fallbacks, which are true of almost any position and did not check
   * anything — so their principle name is only a family, not a claim, and the
   * UI must not print it as advice.
   */
  specific: boolean
  /** stable id of the fact behind the clue — what the repetition filter keys on */
  key: string
}

/**
 * What the drill knows that the position alone does not. All of it is derived
 * from the line being drilled, so a clue stays deterministic.
 */
export interface ClueContext {
  /** the position at the previous asking ply (two plies back), if there is one */
  prevFen?: string | null
  /** clues already given earlier in this line, oldest first */
  recent?: readonly { key: string; text: string }[]
}

type Side = 'w' | 'b'
type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

interface Piece {
  type: PieceType
  color: Side
  /** 0 = a-file, 7 = h-file */
  file: number
  /** 0 = first rank, 7 = eighth rank */
  rank: number
  square: Square
}

/** One detected fact about the position, with how much it deserves to be said. */
interface Signal {
  /** stable id, used to suppress a fact that was just used */
  key: string
  /** 4 concrete and urgent · 3 concrete plan · 2 structural · 1 development */
  tier: number
  /** 1-3, breaks ties inside a tier */
  strength: number
  principle: PrincipleId
  texts: readonly string[]
}

/* ------------------------------------------------------------- clue bank */

// Several wordings per signal so a position seen twice does not read
// identically. Every string is honest for the signal that selects it.
const BANK = {
  // 4 — a piece is hanging
  loose: [
    'One of your pieces is loose — see what is attacking it before you plan anything.',
    'Something of yours is undefended and under attack — check every piece first.',
    'Before any plan, scan your pieces — one is attacked and nothing guards it.',
    'A piece of yours has nobody guarding it — that comes before any idea of yours.',
  ],
  // 4 — the king has lost the right to castle
  kingStuck: [
    'Your king can no longer castle — find it shelter by hand before lines open.',
    'Without castling, your king needs a pawn shield — keep that cover intact.',
    'Castling is gone for good, so every pawn near your king is now a wall — keep them.',
  ],
  // 4 — material up but behind in development
  grab: [
    'You are up material but behind in development — that extra material costs time.',
    'The extra material is real, but so is their head start in development — catch up.',
    'Stop collecting and start developing — their lead in pieces is the real danger.',
  ],
  // 3 — a central pawn standoff on a file a rook can reach
  tension: [
    'Your pawn and theirs are face to face in the center — a rook belongs on that file.',
    'One central file has two pawns nose to nose — that is where a rook wants to be.',
    'The middle is a standoff on one file — a rook behind your pawn makes it count.',
    'Nothing has resolved on that central file — a rook there is the follow-up.',
  ],
  // 3 — a pawn break that meets their pawn is available
  break: [
    'A pawn push in the middle would meet theirs — make that claim before a piece plan.',
    'The center can still be challenged with a pawn — that push comes before quiet moves.',
    'Your pawns can still take ground in the middle — that is the job the position has.',
  ],
  // 3 — the back rank is keeping the rooks out of the game
  rookRoom: [
    'Your own pieces still fill the back rank — clearing one is what frees the rooks.',
    'The rooks cannot see each other yet — something on the back rank has to move.',
    'Development ends with the rooks joined — a piece is still in the way of that.',
  ],
  // 3 — the center is opening with the king still on it
  kingOpen: [
    'The center is opening with your king on it — shelter it before you attack.',
    'A central file is open and your king is still in the middle — deal with that first.',
    'Lines are coming open around your own king — safety before ambition.',
  ],
  // 2 — they castled and we did not
  kingRace: [
    'Your opponent has already castled and you have not — that race favors them.',
    'Their king is tucked away while yours still sits in the middle — catch up.',
    'One king is safe and it is not yours — close that gap before the center opens.',
  ],
  // 3 — the king can still castle and is simply still at home. It sits at this
  // tier because "castle now" IS the move in these positions, and it is mutually
  // exclusive with the rook-file plan above (that one needs the king already
  // off the middle), so the two can never compete for the same position.
  kingHome: [
    'Your king is still at home and still has the right to castle — that comes first.',
    'The king is the one piece still doing nothing — it wants out of the middle.',
    'Nothing is stopping you from castling — most games are decided by who does it first.',
    'Your king sits on an open middle and can still move — deal with it before anything sharp.',
  ],
  // 2 — the center, split by what is actually true in the first moves
  centerEmpty: [
    'Nobody has staked a claim in the middle yet — be first.',
    'The center is up for grabs — whoever claims it first gets the freer game.',
    'An empty middle is an invitation — the side that fills it gets room to move.',
  ],
  centerFoothold: [
    'You have a foothold in the middle — build on it before it is challenged.',
    'Your first claim on the center is in — now back it up so it can stay.',
    'One pawn reaching the center is a start — a second makes the claim hard to shift.',
  ],
  centerContest: [
    'They have made the first claim on the middle — answer it before it settles in.',
    'Your opponent reached for the center first — meet it there rather than watch.',
    'The middle has one claimant so far, and it is not you — stake your share.',
  ],
  centerNone: [
    'No pawn in the center yet — a claim there gives every piece more room.',
    'None of your pawns has reached the middle — one there opens lines for your pieces.',
    'Pieces breathe through the middle, and you have no pawn there to give them air.',
  ],
  centerCovered: [
    'You cover the middle but no pawn of yours stands in it — one there would hold it.',
    'Your pawns watch the center from the side — stepping into it makes the claim real.',
    'Guarding the middle is good; occupying it is better — your pawns can do both.',
  ],
  centerBehind: [
    'They have more say in the middle than you do — contest it or take it.',
    'Your opponent controls more of the center — challenge it before it grows.',
    'Their pawns own the middle, so your pieces have less room — push back.',
    'A big center is strong only while it stands — look for a pawn that strikes at it.',
  ],
  centerLocked: [
    'The center is locked, so the game moves to the wings — pick a side and get there.',
    'The pawns have met in the middle and neither side can advance — look wider.',
    'Nothing will open in the center for a while — the play is now on one flank.',
  ],
  // 2 — pawn structure
  doubled: [
    'You have a doubled pawn — the file it opened is worth more than the pawn.',
    'Two of your pawns share a file — put a rook behind the open line they left.',
    'Stacked pawns are slow, but the half-open file beside them is yours to use.',
  ],
  isolated: [
    'You have an isolated pawn — it wants pieces defending it, not more pawn pushes.',
    'A pawn with no neighbors needs pieces nearby — keep them close, not scattered.',
    'Your lone pawn cannot be guarded by another pawn — plan around that weakness.',
  ],
  islands: [
    'Your pawns are split into two groups — decide which side you are playing on.',
    'Two pawn groups means two fronts — choose the one where your pieces belong.',
  ],
  manyIslands: [
    'Your pawns are split into several groups — each gap is a hole they can use.',
    'Lots of small pawn groups leave gaps — keep pieces near the holes between them.',
  ],
  // 2 — a space advantage is worth trading pieces into
  trades: [
    'You are behind in development but ahead in space — trade pieces, not pawns.',
    'Your pawns have the room and their pieces have the speed — swapping pieces helps you.',
    'Fewer pieces on the board means your slow start matters less — offer a trade.',
  ],
  // 1 — moves spent on the same piece
  repeat: [
    'You have spent moves on the same piece — bring a new one into the game.',
    'One piece has done most of the walking — let the others take a turn.',
    'Moving a piece twice leaves another at home — count who has not moved yet.',
  ],
  // 1 — development. The knights-vs-bishops ordering rule, when it is the point.
  devOrder: [
    'Both knights are still home — they need the most moves, so they go before bishops.',
    'Knights first, bishops after: a knight takes longer to cross the board.',
    'The knights have obvious squares; the bishops can wait to see the pawns.',
  ],
  // 1 — behind in development, with no ordering subtlety to it
  devGap: [
    'You have fewer pieces out than your opponent — bringing one in is the move now.',
    'Their army is out first — every move you spend not developing costs you time.',
    'They are further along in getting pieces out, and that lead is the thing to stop.',
  ],
  devKnight: [
    'A knight is still at home while theirs are out — that gap is the job now.',
    'One knight has not entered the game — that is the piece development is waiting on.',
  ],
  devBishop: [
    'A bishop is still behind your own pawns — a diagonal has to open for it.',
    'One bishop has not moved yet — which diagonal it wants depends on the pawns.',
  ],
} satisfies Record<string, readonly string[]>

type StagePrinciple = Exclude<PrincipleId, 'one-piece-once' | 'no-pawn-grabbing'>

/** Stage fallbacks: generic advice that is true of any position, three wordings each. */
const FALLBACK: Record<StagePrinciple, readonly string[]> = {
  center: [
    'Look at the middle of the board first — which part of it can you still influence?',
    'Start from the center — which of your pieces or pawns could reach toward it?',
    'Every opening is a fight over the middle — ask how this move joins that fight.',
  ],
  'knights-before-bishops': [
    'Count the pieces that have not moved yet — the game wants every one of them in it.',
    'Which piece is still sitting where it started? That one probably goes next.',
    'Knights usually know where they belong first — bishops can wait to see the pawns.',
  ],
  'king-safety': [
    'Before anything sharp, ask whether your king is safe enough for lines to open.',
    'Picture the center opening right now — would your king be comfortable?',
    'Attacks land hardest on a king in the open — check your own before theirs.',
  ],
  structure: [
    'Pawn moves are permanent here — ask which squares a push would stop guarding.',
    'Pawns cannot go back, so a push now shapes the whole game — choose carefully.',
    'Your pawns decide where your pieces will live — think about that shape first.',
  ],
  'connect-rooks': [
    'Picture where your rooks belong once the files open — that shapes the next move.',
    'Rooks come last in development — think about which files they will want later.',
    'Rooks want open files — think about which file will open first, and be ready.',
  ],
  'every-move-a-job': [
    'Ask what this move has to do — develop, defend, attack, or stop their idea.',
    'What did their last move want? Answering that often points to your move.',
    'A good move does at least one job — name the one this position needs most.',
  ],
}

/** early (ply < 8), middle (ply < 16), later */
const STAGES: StagePrinciple[][] = [
  ['center', 'knights-before-bishops'],
  ['king-safety', 'structure', 'every-move-a-job'],
  ['structure', 'connect-rooks'],
]

/* --------------------------------------------------------------- helpers */

/**
 * Deterministic variety.
 *
 * `ply` cannot vary a clue — the drill only asks at the user's plies (every other
 * ply), and FNV-1a's low bits barely move between two neighboring FENs, so a
 * plain `seed % n` picks the same wording for a whole run of asks. Avalanche the
 * hash first, then mix the ply in, so consecutive positions decorrelate.
 */
const seedFrom = (fen: string, ply: number) => {
  let h = 2166136261
  for (let i = 0; i < fen.length; i++) {
    h ^= fen.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  // murmur3 finalizer — without this the low bits are still clustered
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  h = (h ^ Math.imul(ply + 1, 0x9e3779b1)) >>> 0
  h ^= h >>> 15
  return h >>> 0
}

/** full-move number from the FEN: increments exactly once per asking ply */
const clockFrom = (fen: string) => {
  const n = Number(fen.split(' ')[5] ?? 1)
  return Number.isFinite(n) && n > 0 ? n : 1
}

const pick = <T>(items: readonly T[], seed: number) => items[seed % items.length]

/**
 * Wording is indexed by the move clock alone, not by `seed + clock`: the seed
 * changes between asks too, so adding it would bring collisions back. With the
 * clock alone, two consecutive asks that land in the same bank always get
 * neighboring indices, and every bank has at least two entries, so a clue can
 * never repeat on back-to-back asks. `avoid` is the belt to that braces: if the
 * clock lands on a sentence this line has just used, step to the next one.
 */
const phrase = (texts: readonly string[], clock: number, avoid: readonly string[] = []) => {
  const first = clock % texts.length
  for (let i = 0; i < texts.length; i++) {
    const candidate = texts[(first + i) % texts.length]
    if (!avoid.includes(candidate)) return candidate
  }
  return texts[first]
}

const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const MINOR_HOMES: Record<Side, Record<'n' | 'b', string[]>> = {
  w: { n: ['b1', 'g1'], b: ['c1', 'f1'] },
  b: { n: ['b8', 'g8'], b: ['c8', 'f8'] },
}
const CENTER = [
  [3, 3],
  [4, 3],
  [3, 4],
  [4, 4],
] as const

const other = (side: Side): Side => (side === 'w' ? 'b' : 'w')

const readPieces = (chess: Chess): Piece[] =>
  chess
    .board()
    .flat()
    .flatMap((cell) => {
      if (!cell) return []
      const file = cell.square.charCodeAt(0) - 97
      const rank = Number(cell.square[1]) - 1
      return [{ type: cell.type, color: cell.color, file, rank, square: cell.square }]
    })

const homeRank = (side: Side) => (side === 'w' ? 0 : 7)
const pawnRank = (side: Side) => (side === 'w' ? 1 : 6)
const forward = (side: Side) => (side === 'w' ? 1 : -1)
const isCenterSquare = (file: number, rank: number) =>
  CENTER.some(([f, r]) => f === file && r === rank)

const undeveloped = (pieces: Piece[], side: Side, type: 'n' | 'b') =>
  pieces.filter((p) => p.color === side && p.type === type && MINOR_HOMES[side][type].includes(p.square))
    .length

/** How many of our four minor pieces have left their home squares. */
const developedMinors = (pieces: Piece[], side: Side) =>
  4 - undeveloped(pieces, side, 'n') - undeveloped(pieces, side, 'b')

/** Central squares a side occupies with a pawn or covers with one. */
const centerSay = (pieces: Piece[], side: Side) => {
  const pawns = pieces.filter((p) => p.color === side && p.type === 'p')
  return CENTER.filter(([f, r]) =>
    pawns.some(
      (p) => (p.file === f && p.rank === r) || (p.rank + forward(side) === r && Math.abs(p.file - f) === 1),
    ),
  ).length
}

const occupiesCenter = (pieces: Piece[], side: Side) =>
  pieces.some((p) => p.color === side && p.type === 'p' && CENTER.some(([f, r]) => p.file === f && p.rank === r))

/** Pawns past the middle of the board: a rough count of space. */
const space = (pieces: Piece[], side: Side) =>
  pieces.filter((p) => p.color === side && p.type === 'p' && (side === 'w' ? p.rank >= 4 : p.rank <= 3)).length

const material = (pieces: Piece[], side: Side) =>
  pieces.filter((p) => p.color === side).reduce((sum, p) => sum + VALUE[p.type], 0)

/** Every central-file pawn blocked head-on and no pawn capture available near the middle. */
const centerLocked = (pieces: Piece[]) => {
  const pawns = pieces.filter((p) => p.type === 'p')
  const at = (file: number, rank: number) => pawns.find((p) => p.file === file && p.rank === rank)
  const central = pawns.filter((p) => p.file === 3 || p.file === 4)
  if (central.length < 4) return false
  const blocked = central.every((p) => at(p.file, p.rank + forward(p.color)) !== undefined)
  const canCapture = pawns
    .filter((p) => p.file >= 2 && p.file <= 5)
    .some((p) =>
      [-1, 1].some((df) => {
        const target = at(p.file + df, p.rank + forward(p.color))
        return target !== undefined && target.color !== p.color
      }),
    )
  return blocked && !canCapture
}

/** Files (0-7) that hold at least one pawn of this side, with counts. */
const pawnFiles = (pieces: Piece[], side: Side) => {
  const counts = new Array<number>(8).fill(0)
  for (const p of pieces) if (p.color === side && p.type === 'p') counts[p.file]++
  return counts
}

const islandCount = (files: number[]) =>
  files.reduce((n, c, i) => (c > 0 && (i === 0 || files[i - 1] === 0) ? n + 1 : n), 0)

/** Rough minimum number of moves a side's current setup accounts for. */
const accountedMoves = (pieces: Piece[], side: Side) => {
  const own = pieces.filter((p) => p.color === side)
  const minors = own.filter((p) => p.type === 'n' || p.type === 'b')
  const developed = minors.filter((p) => !MINOR_HOMES[side][p.type as 'n' | 'b'].includes(p.square)).length
  const missingMinors = 4 - minors.length
  const pawns = own.filter((p) => p.type === 'p')
  const pawnMoves = pawns.reduce((n, p) => {
    const steps = Math.abs(p.rank - pawnRank(side))
    return n + (steps === 0 ? 0 : steps <= 2 ? 1 : steps - 1)
  }, 0)
  const missingPawns = 8 - pawns.length
  const back = homeRank(side)
  const king = own.find((p) => p.type === 'k')
  const kingMoved = king && !(king.file === 4 && king.rank === back) ? 1 : 0
  const queenMoved = own.some((p) => p.type === 'q' && p.file === 3 && p.rank === back) ? 0 : 1
  const rooksMoved = own.filter((p) => p.type === 'r' && !((p.file === 0 || p.file === 7) && p.rank === back))
    .length
  // Castling moves king and rook in one move, so it must not count as two.
  const castled = king && king.rank === back && (king.file === 6 || king.file === 2) ? 1 : 0
  return developed + missingMinors + pawnMoves + missingPawns + kingMoved + queenMoved + rooksMoved - castled
}

/** True once a king has left the middle of its back rank (castled or walked out). */
const kingHasMoved = (pieces: Piece[], side: Side) => {
  const king = pieces.find((p) => p.color === side && p.type === 'k')
  if (!king) return false
  return !(king.file === 4 && king.rank === homeRank(side))
}

/**
 * A central pawn of ours facing one of theirs directly on the same file. Nothing
 * has resolved there yet, so the file is a standoff — and a standoff on a central
 * file is the classic case of "a rook belongs behind that pawn". This is the fact
 * a clue needs when the answer is a rook move and a knight happens to still be at
 * home: the knight is true, but the standoff is the reason.
 */
const facingPawn = (pieces: Piece[], us: Side) => {
  const them = other(us)
  const theirPawns = pieces.filter((p) => p.color === them && p.type === 'p')
  for (const p of pieces) {
    if (p.color !== us || p.type !== 'p') continue
    if (p.file !== 3 && p.file !== 4) continue
    if (theirPawns.some((q) => q.file === p.file && q.rank === p.rank + forward(us))) return p
  }
  return null
}

/** A rook of ours that can reach `file` along its own back rank, given the pieces in the way. */
const rookReaches = (pieces: Piece[], us: Side, file: number) => {
  const back = homeRank(us)
  const rooks = pieces.filter((p) => p.color === us && p.type === 'r' && p.rank === back)
  return rooks.some((r) => {
    const lo = Math.min(r.file, file)
    const hi = Math.max(r.file, file)
    const blocked = pieces.some((p) => p.color === us && p.rank === back && p.file > lo && p.file < hi)
    return !blocked
  })
}

/** Pawn pushes of ours that land on a central square and meet a pawn there. */
const breakPushes = (chess: Chess, pieces: Piece[], us: Side) => {
  const theirPawns = pieces.filter((p) => p.color === other(us) && p.type === 'p')
  const out: string[] = []
  for (const move of chess.moves({ verbose: true })) {
    if (move.piece !== 'p' || move.captured) continue
    const file = move.to.charCodeAt(0) - 97
    const rank = Number(move.to[1]) - 1
    if (!isCenterSquare(file, rank)) continue
    const meets = theirPawns.some(
      (q) => Math.abs(q.file - file) === 1 && q.rank === rank + forward(us),
    )
    if (meets) out.push(move.san)
  }
  return out
}

/* ------------------------------------------------------------- detectors */

interface Facts {
  chess: Chess
  pieces: Piece[]
  us: Side
  them: Side
  ply: number
}

const detectLoose = ({ chess, pieces, us, them }: Facts): Signal | null => {
  const loose = pieces.some(
    (p) =>
      p.color === us &&
      p.type !== 'p' &&
      p.type !== 'k' &&
      chess.isAttacked(p.square, them) &&
      !chess.isAttacked(p.square, us),
  )
  return loose ? { key: 'loose', tier: 4, strength: 3, principle: 'every-move-a-job', texts: BANK.loose } : null
}

const detectKingStuck = ({ chess, pieces, us, ply }: Facts): Signal | null => {
  if (ply < 4) return null
  const rights = chess.getCastlingRights(us)
  if (rights.k || rights.q) return null
  const king = pieces.find((p) => p.color === us && p.type === 'k')
  if (!king || king.file < 3 || king.file > 5) return null
  return { key: 'kingStuck', tier: 4, strength: 3, principle: 'king-safety', texts: BANK.kingStuck }
}

const detectGrab = ({ pieces, us, them, ply }: Facts): Signal | null => {
  if (ply < 4) return null
  if (material(pieces, us) - material(pieces, them) < 1) return null
  const behind =
    undeveloped(pieces, us, 'n') + undeveloped(pieces, us, 'b') >
    undeveloped(pieces, them, 'n') + undeveloped(pieces, them, 'b')
  return behind ? { key: 'grab', tier: 4, strength: 3, principle: 'no-pawn-grabbing', texts: BANK.grab } : null
}

/**
 * The specific plan the reported bug was missing: a central pawn that cannot be
 * settled by pawns, with a rook that can get behind it. This is the clue that
 * belongs on a position whose answer is a rook move while a knight is still at
 * home, and it outranks every development fact by construction.
 */
const detectTension = ({ pieces, us, ply }: Facts): Signal | null => {
  if (ply < 6) return null
  if (!kingHasMoved(pieces, us)) return null
  const pair = facingPawn(pieces, us)
  if (!pair) return null
  if (!rookReaches(pieces, us, pair.file)) return null
  return { key: 'tension', tier: 3, strength: 3, principle: 'connect-rooks', texts: BANK.tension }
}

const detectBreak = ({ chess, pieces, us, ply }: Facts): Signal | null => {
  if (ply < 6) return null
  // a break is the move after development, not instead of it
  if (developedMinors(pieces, us) < 2) return null
  // and it is the move after the king is safe, not instead of that: while the
  // king can still castle and has not, castle is the answer and the pawn lever
  // is the plan behind it
  const rights = chess.getCastlingRights(us)
  if ((rights.k || rights.q) && !kingHasMoved(pieces, us)) return null
  return breakPushes(chess, pieces, us).length
    ? { key: 'break', tier: 3, strength: 2, principle: 'center', texts: BANK.break }
    : null
}

const detectRookRoom = ({ pieces, us, ply }: Facts): Signal | null => {
  if (ply < 8) return null
  if (!kingHasMoved(pieces, us)) return null
  const back = homeRank(us)
  const queenHome = pieces.some((p) => p.color === us && p.type === 'q' && p.rank === back)
  const queensOff = !pieces.some((p) => p.type === 'q')
  if (!queenHome && !queensOff) return null
  const rooks = pieces.filter((p) => p.color === us && p.type === 'r' && p.rank === back)
  if (rooks.length < 2) return null
  const [lo, hi] = [rooks[0].file, rooks[1].file].sort((a, b) => a - b)
  const between = pieces.filter((p) => p.rank === back && p.file > lo && p.file < hi)
  if (between.length === 0) return null
  const crowded = pieces.filter((p) => p.color === us && p.rank === back && p.type !== 'r' && p.type !== 'k')
    .length
  return crowded >= 2
    ? { key: 'rookRoom', tier: 3, strength: 2, principle: 'connect-rooks', texts: BANK.rookRoom }
    : null
}

const detectKingOpen = ({ chess, pieces, us, ply }: Facts): Signal | null => {
  if (ply < 4) return null
  const king = pieces.find((p) => p.color === us && p.type === 'k')
  if (!king) return null
  const rights = chess.getCastlingRights(us)
  if (!(rights.k || rights.q)) return null
  if (!(king.file === 4 && king.rank === homeRank(us))) return null
  const files = pieces.filter((p) => p.type === 'p').map((p) => p.file)
  if (!(!files.includes(3) || !files.includes(4))) return null
  return { key: 'kingOpen', tier: 3, strength: 2, principle: 'king-safety', texts: BANK.kingOpen }
}

const detectCenter = ({ pieces, us, them, ply }: Facts): Signal | null => {
  if (centerLocked(pieces)) {
    return { key: 'centerLocked', tier: 2, strength: 2, principle: 'center', texts: BANK.centerLocked }
  }
  const ours = centerSay(pieces, us)
  const theirs = centerSay(pieces, them)
  if (ours <= 1 && theirs <= 1 && ply < 4) {
    // Same branch as before; the wording follows who has claimed what.
    const texts =
      ours === 0 && theirs === 0
        ? BANK.centerEmpty
        : ours >= theirs
          ? BANK.centerFoothold
          : BANK.centerContest
    const key = ours === 0 && theirs === 0 ? 'centerEmpty' : ours >= theirs ? 'centerFoothold' : 'centerContest'
    return { key, tier: 2, strength: 2, principle: 'center', texts }
  }
  if (theirs - ours >= 2) {
    return { key: 'centerBehind', tier: 2, strength: 2, principle: 'center', texts: BANK.centerBehind }
  }
  if (!occupiesCenter(pieces, us) && ply >= 1 && ply < 12) {
    return {
      key: ours > 0 ? 'centerCovered' : 'centerNone',
      tier: 2,
      strength: 2,
      principle: 'center',
      texts: ours > 0 ? BANK.centerCovered : BANK.centerNone,
    }
  }
  return null
}

const detectStructure = ({ pieces, us, ply }: Facts): Signal | null => {
  const files = pawnFiles(pieces, us)
  const strength = ply >= 8 ? 2 : 1
  if (files.some((c) => c >= 2)) {
    return { key: 'doubled', tier: 2, strength, principle: 'structure', texts: BANK.doubled }
  }
  const isolated = files.some((c, i) => c > 0 && !(files[i - 1] > 0) && !(files[i + 1] > 0))
  if (isolated) {
    return { key: 'isolated', tier: 2, strength, principle: 'structure', texts: BANK.isolated }
  }
  const islands = islandCount(files)
  if (islands >= 3) {
    return { key: 'manyIslands', tier: 2, strength: 1, principle: 'structure', texts: BANK.manyIslands }
  }
  if (islands === 2) {
    return { key: 'islands', tier: 2, strength: 1, principle: 'structure', texts: BANK.islands }
  }
  return null
}

const detectTrades = ({ pieces, us, them, ply }: Facts): Signal | null => {
  if (ply < 4) return null
  const behind =
    undeveloped(pieces, us, 'n') + undeveloped(pieces, us, 'b') >
    undeveloped(pieces, them, 'n') + undeveloped(pieces, them, 'b')
  if (!behind) return null
  if (material(pieces, us) - material(pieces, them) >= 1) return null
  const aheadInSpace =
    space(pieces, us) > space(pieces, them) && centerSay(pieces, us) >= centerSay(pieces, them)
  return aheadInSpace
    ? { key: 'trades', tier: 2, strength: 2, principle: 'every-move-a-job', texts: BANK.trades }
    : null
}

/**
 * Moves spent on the same piece. True for a couple of plies at a time and easy to
 * see from the move counter, so it sits in tier 1 next to development — but it is
 * a real, actionable observation when nothing more concrete fires.
 */
const detectRepeat = ({ chess, pieces, us, ply }: Facts): Signal | null => {
  if (ply < 6 || ply >= 20) return null
  // Moves this side has actually made, read off the FEN's move counter.
  const made = chess.moveNumber() - 1 + (us === 'w' && chess.turn() === 'b' ? 1 : 0)
  if (made - accountedMoves(pieces, us) >= 2) {
    return { key: 'repeat', tier: 1, strength: 2, principle: 'one-piece-once', texts: BANK.repeat }
  }
  return null
}

const detectKingRace = ({ chess, pieces, us, them, ply }: Facts): Signal | null => {
  if (ply < 4) return null
  const king = pieces.find((p) => p.color === us && p.type === 'k')
  const theirKing = pieces.find((p) => p.color === them && p.type === 'k')
  if (!king || !theirKing) return null
  const rights = chess.getCastlingRights(us)
  if (!(rights.k || rights.q)) return null
  if (!(king.file === 4 && king.rank === homeRank(us))) return null
  const theirRights = chess.getCastlingRights(them)
  const theyCastled =
    !theirRights.k && !theirRights.q && theirKing.rank === homeRank(them) && (theirKing.file >= 6 || theirKing.file <= 2)
  return theyCastled
    ? { key: 'kingRace', tier: 2, strength: 2, principle: 'king-safety', texts: BANK.kingRace }
    : null
}

const detectKingHome = ({ chess, pieces, us, ply }: Facts): Signal | null => {
  // castling is the next thing once the pieces are out, not the first thing: at
  // ply 0 "your king has not castled" is true of every game ever played
  if (ply < 6) return null
  if (developedMinors(pieces, us) < 2) return null
  const king = pieces.find((p) => p.color === us && p.type === 'k')
  if (!king) return null
  const rights = chess.getCastlingRights(us)
  if (!(rights.k || rights.q)) return null
  if (!(king.file === 4 && king.rank === homeRank(us))) return null
  return { key: 'kingHome', tier: 3, strength: 1, principle: 'king-safety', texts: BANK.kingHome }
}

/**
 * Development facts. Deliberately tier 1: they are true of most opening
 * positions for several plies in a row, so they answer "what should I think
 * about" much worse than anything concrete, and they are switched off entirely
 * once a side has most of its pieces out — at that point "a knight has not moved
 * yet" is not the reason for any move, it is just a true observation.
 */
const developmentFacts = (facts: Facts): Signal | null => {
  const { pieces, us, them, ply } = facts
  if (ply < 4) return null
  if (developedMinors(pieces, us) >= 3) return null
  const knightsHome = undeveloped(pieces, us, 'n')
  const bishopsHome = undeveloped(pieces, us, 'b')
  const knightGap = knightsHome - undeveloped(pieces, them, 'n')
  const bishopGap = bishopsHome - undeveloped(pieces, them, 'b')
  // Both knights and a bishop still home: the ordering rule itself is the point.
  if (knightsHome >= 2 && bishopsHome >= 1 && ply < 12) {
    return { key: 'devOrder', tier: 1, strength: 3, principle: 'knights-before-bishops', texts: BANK.devOrder }
  }
  if (knightGap > 0 && bishopGap <= 0) {
    return { key: 'devKnight', tier: 1, strength: 2, principle: 'every-move-a-job', texts: BANK.devKnight }
  }
  if (bishopGap > 0 && knightGap <= 0) {
    return { key: 'devBishop', tier: 1, strength: 1, principle: 'structure', texts: BANK.devBishop }
  }
  const gap = knightGap + bishopGap
  if (gap <= 0) return null
  return { key: 'devGap', tier: 1, strength: 2, principle: 'every-move-a-job', texts: BANK.devGap }
}

/**
 * Priority order. Within a tier and a strength the earlier detector wins, which
 * is why the concrete plans sit above the generic ones in this list.
 */
const DETECTORS: ((f: Facts) => Signal | null)[] = [
  detectKingStuck,
  detectLoose,
  detectGrab,
  detectTension,
  detectBreak,
  detectRookRoom,
  detectKingOpen,
  detectCenter,
  detectStructure,
  detectTrades,
  detectKingRace,
  detectKingHome,
  detectRepeat,
  developmentFacts,
]

/* ------------------------------------------------------------------- api */

const score = (signal: Signal, fresh: boolean) => signal.tier * 100 + signal.strength * 10 + (fresh ? 5 : 0)

const factsFor = (fen: string | null | undefined, ply: number, us: Side): Facts | null => {
  if (!fen) return null
  try {
    const chess = new Chess(fen)
    return { chess, pieces: readPieces(chess), us, them: other(us), ply }
  } catch {
    return null
  }
}

const readAll = (facts: Facts) => DETECTORS.map((detect) => detect(facts)).filter((s): s is Signal => !!s)

/**
 * The clue for a position: the most useful fact about *this* move, never the
 * move itself.
 *
 * `ctx.prevFen` is the position at the previous asking ply. Running the same
 * detectors there and diffing the keys is what "prefer what just changed" means
 * in practice: a fact that was not true two plies ago is a fact the user's own
 * last move created, so it is the thing the next move has to answer.
 */
export function clueFor(
  fen: string,
  ply: number,
  openingSide: 'white' | 'black',
  ctx: ClueContext = {},
): Clue {
  const seed = seedFrom(fen, ply)
  const clock = clockFrom(fen)
  const us: Side = openingSide === 'white' ? 'w' : 'b'
  const recent = ctx.recent ?? []
  const recentKeys = new Set(recent.slice(-2).map((c) => c.key))
  const recentTexts = recent.slice(-2).map((c) => c.text)

  const fallback = (): Clue => {
    const stage = ply < 8 ? STAGES[0] : ply < 16 ? STAGES[1] : STAGES[2]
    const principle = pick(stage, seed)
    return {
      principle,
      text: phrase(FALLBACK[principle], clock, recentTexts),
      specific: false,
      key: `stage:${principle}`,
    }
  }

  const facts = factsFor(fen, ply, us)
  if (!facts) return fallback()

  const prevFacts = factsFor(ctx.prevFen, Math.max(0, ply - 2), us)
  const wasTrue = new Set(prevFacts ? readAll(prevFacts).map((s) => s.key) : [])

  const ranked = readAll(facts)
    .map((signal) => ({
      signal,
      fresh: !wasTrue.has(signal.key),
      // true when this line has already said this exact fact
      repeat: recentKeys.has(signal.key),
      rank: score(signal, !wasTrue.has(signal.key)),
    }))
    .sort((a, b) => b.rank - a.rank)

  /*
   * A weak signal only beats the stage fallback once the opening is underway.
   *
   * Then the repetition filter, which is deliberately weaker than relevance: a
   * fact may only be dropped for having just been used if what replaces it is at
   * least as concrete. Saying the rook plan twice with different words is a
   * better clue than switching to "a knight has not moved yet" — that switch is
   * exactly the bug the user reported, and a filter that can cause it is worse
   * than no filter. So: the same fact, reworded, when nothing of its tier is
   * left; a different fact only when it is genuinely as good.
   */
  const usable = ranked.filter((r) => r.signal.tier >= 2 || ply >= 8)
  if (!usable.length) return fallback()

  const top = usable[0]
  const alternative = top.repeat ? usable.find((r) => !r.repeat && r.signal.tier >= top.signal.tier) : null
  const chosen = alternative ?? top

  return {
    principle: chosen.signal.principle,
    text: phrase(chosen.signal.texts, clock, recentTexts),
    specific: true,
    key: chosen.signal.key,
  }
}
