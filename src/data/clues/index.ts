// Opening-specific clues for the drill's "think about" line.
//
// The generic engine in src/lib/hints.ts reads facts off the board (an
// undeveloped knight, a half-open file). Those facts are true but often have
// nothing to do with the opening being drilled, so they pointed people away
// from the book move. These clues are written per position, per line, from the
// opening's own plan, and the engine is only the fallback for a position that
// has none.
//
// Key: the first four FEN fields of the position the user is asked about, a
// pipe, and the SAN the line plays there. The same position can have different
// book moves in different lines, and each gets the clue for its own plan.
//
// THE RULES (scripts/verify-clues.mjs enforces the mechanical ones):
//
//   · Say what to think about, never what to play. No SAN, no square names
//     (no "f7", no "the e-file" — say "the file in front of your king"), no
//     piece-plus-destination, no castling notation. If the book move is
//     castling, the clue must not say "castle" either, and its principle must not
//     be king-safety: the drill labels that one "Castle early".
//   · Avoid naming the piece that moves where the idea can be said without it.
//     "Your weakest point is next to the enemy king" beats "develop the bishop".
//   · Tie it to the opening: its plan, its typical pawn break, what the
//     opponent's last move just changed or threatened.
//   · One sentence, at most 100 characters. American spelling. No exclamation
//     marks, no emoji, no hype.
//   · Consecutive asking positions in one line never share the same text.

import type { CuratedClue } from './types'
import { italianGame } from './italian-game'
import { scotchGame } from './scotch-game'
import { viennaGame } from './vienna-game'
import { londonSystem } from './london-system'
import { queensGambit } from './queens-gambit'
import { englishOpening } from './english-opening'
import { ruyLopez } from './ruy-lopez'
import { caroKann } from './caro-kann'
import { frenchDefense } from './french-defense'
import { sicilianNajdorf } from './sicilian-najdorf'
import { scandinavianDefense } from './scandinavian-defense'
import { kingsIndianDefense } from './kings-indian-defense'
import { nimzoIndian } from './nimzo-indian'
import { slavDefense } from './slav-defense'

const BY_OPENING: Record<string, Record<string, CuratedClue>> = {
  'italian-game': italianGame,
  'scotch-game': scotchGame,
  'vienna-game': viennaGame,
  'london-system': londonSystem,
  'queens-gambit': queensGambit,
  'english-opening': englishOpening,
  'ruy-lopez': ruyLopez,
  'caro-kann': caroKann,
  'french-defense': frenchDefense,
  'sicilian-najdorf': sicilianNajdorf,
  'scandinavian-defense': scandinavianDefense,
  'kings-indian-defense': kingsIndianDefense,
  'nimzo-indian': nimzoIndian,
  'slav-defense': slavDefense,
}

const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

/** The hand-written clue for this opening, position and book move, if any. */
export function curatedClue(openingId: string, fen: string, san: string): CuratedClue | null {
  const clue = BY_OPENING[openingId]?.[`${positionKey(fen)}|${san}`]
  return clue && clue.text ? clue : null
}

export type { CuratedClue }
