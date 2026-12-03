// Opening-specific drill clues: Nimzo-Indian Defense (user plays black).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const nimzoIndian: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 1 · after: 1.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -|Nf6": { principle: 'center', text: 'Nimzo plan: hold back White\'s second center pawn with pieces, not pawns.' },

  /*
   * Lines 1, 2, 3, 4 · ply 3 · after: 1.d4 Nf6 2.c4
   * Opponent just played: c4
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: ...e6 keeps every option open and clears the way for ...Bb4. It also prepares ...d5, which is the move that will challenge White’s center once the bishop has done its work.
   */
  "rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -|e6": { principle: 'every-move-a-job', text: 'Open the diagonal your dark-squared bishop will use to pin a knight White wants to develop.' },

  /*
   * Lines 1, 2, 3, 4 · ply 5 · after: 1.d4 Nf6 2.c4 e6 3.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): Bb4
   * Why the book plays it: ...Bb4 pins the knight that guards e4, so White has to spend a move on e3 or a3 before the center is finished. This bishop is not just a pin — it is a fight for the e4 square, and e4 decides the opening.
   */
  "rnbqkb1r/pppp1ppp/4pn2/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq -|Bb4": { principle: 'center', text: 'White\'s new knight guards the key central light square; take it out of that fight.' },

  /*
   * Line 1 · ply 7 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3
   * Opponent just played: e3
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Other book moves here in other lines: c5
   * Why the book plays it: Castling before the center resolves is the standard Nimzo decision: Black’s king is safer on g8 than in the middle, and the rook can go to c8 or e8 depending on which file opens.
   */
  "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N1P3/PP3PPP/R1BQKBNR b KQkq -|O-O": { principle: 'connect-rooks', text: 'White\'s quiet reply gives you time: shelter the king and bring a corner rook toward the middle.' },

  /*
   * Line 2 · ply 7 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Qc2
   * Opponent just played: Qc2
   * Book move (never name it, its piece+destination, or its squares): d5
   * Why the book plays it: d5 plants a pawn on d5, from where it covers c4 and e4 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PPQ1PPPP/R1B1KBNR b KQkq -|d5": { principle: 'center', text: 'The queen now covers the key central square, so contest it with a pawn of your own.' },

  /*
   * Line 3 · ply 7 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): b6
   * Why the book plays it: ...b6 prepares ...Bb7, where the bishop controls the long diagonal and the e4 square. In the Nimzo the light-squared bishop is the piece that has to find a job, because the dark-squared one already has one.
   */
  "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N2N2/PP2PPPP/R1BQKB1R b KQkq -|b6": { principle: 'center', text: 'Prepare a second piece to watch the key central light square from long range.' },

  /*
   * Line 4 · ply 7 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3
   * Opponent just played: e3
   * Book move (never name it, its piece+destination, or its squares): c5
   * Other book moves here in other lines: O-O
   * Why the book plays it: c5 is a central pawn move from the side: from c5 the pawn takes b4 and d4 away from the opponent’s pieces. A pawn on c4/c5 or f4/f5 fights for the center without standing on it, which is why it is harder to attack than a pawn on d4 — and it prepares to hit the pawn in front of it.
   */
  "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N1P3/PP3PPP/R1BQKBNR b KQkq -|c5": { principle: 'center', text: 'Strike the head of White\'s center from the side before White finishes building it.' },

  /*
   * Line 1 · ply 9 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3 O-O 5.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): d5
   * Why the book plays it: ...d5 challenges the center now that the knight on c3 is pinned and cannot comfortably support e4. The order is the point: the pin comes first, the pawn strike second.
   */
  "rnbq1rk1/pppp1ppp/4pn2/8/1bPP4/2NBP3/PP3PPP/R1BQK1NR b KQ -|d5": { principle: 'center', text: 'White\'s bishop now eyes the key square too; answer with a pawn that covers it.' },

  /*
   * Line 2 · ply 9 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Qc2 d5 5.cxd5
   * Opponent just played: cxd5
   * Book move (never name it, its piece+destination, or its squares): exd5
   * Why the book plays it: exd5 recaptures on d5. That is the structural pay-off for the trade: a pawn arrives there, one file half-opens, and the squares the captured pawn used to cover change hands.
   */
  "rnbqk2r/ppp2ppp/4pn2/3P4/1b1P4/2N5/PPQ1PPPP/R1B1KBNR b KQkq -|exd5": { principle: 'structure', text: 'Take back in the way that frees your queen\'s bishop and keeps a pawn in the center.' },

  /*
   * Line 3 · ply 9 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Nf3 b6 5.g3
   * Opponent just played: g3
   * Book move (never name it, its piece+destination, or its squares): Bb7
   * Why the book plays it: Bb7 fianchettoes: the bishop controls the long diagonal from a distance, which fights for the center without occupying it. It is also the safest square on the board for a bishop, because no pawn can ever attack it there. It now covers d5, e4 and f3.
   */
  "rnbqk2r/p1pp1ppp/1p2pn2/8/1bPP4/2N2NP1/PP2PP1P/R1BQKB1R b KQkq -|Bb7": { principle: 'every-move-a-job', text: 'White\'s last move aims at the long diagonal; finish what your earlier pawn move prepared.' },

  /*
   * Line 4 · ply 9 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3 c5 5.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: Nc6 puts the knight on c6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b4, d4 and e5.
   */
  "rnbqk2r/pp1p1ppp/4pn2/2p5/1bPP4/2NBP3/PP3PPP/R1BQK1NR b KQkq -|Nc6": { principle: 'center', text: 'Pile more pressure on the center pawn your side pawn is already attacking.' },

  /*
   * Line 1 · ply 11 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3 O-O 5.Bd3 d5 6.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): c5
   * Why the book plays it: ...c5 puts pressure on d4 so White spends the middlegame defending instead of attacking. In the Nimzo the dark-squared bishop and the c-pawn are the two pieces that do the work.
   */
  "rnbq1rk1/ppp2ppp/4pn2/3p4/1bPP4/2NBPN2/PP3PPP/R1BQK2R b KQ -|c5": { principle: 'center', text: 'The second Nimzo strike: hit White\'s center pawn from the side.' },

  /*
   * Line 2 · ply 11 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Qc2 d5 5.cxd5 exd5 6.Bg5
   * Opponent just played: Bg5
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Why the book plays it: Be7 moves the bishop again — a retreat, not development. It is justified when the bishop keeps a useful diagonal and dodges the pawn or piece attacking it, but it costs a tempo the other pieces do not get. It now covers a3 and b4.
   */
  "rnbqk2r/ppp2ppp/5n2/3p2B1/1b1P4/2N5/PPQ1PPPP/R3KBNR b KQkq -|Be7": { principle: 'every-move-a-job', text: 'Your knight is pinned to the queen; break the pin, even if it costs a second move.' },

  /*
   * Line 3 · ply 11 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Nf3 b6 5.g3 Bb7 6.Bg2
   * Opponent just played: Bg2
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rn1qk2r/pbpp1ppp/1p2pn2/8/1bPP4/2N2NP1/PP2PPBP/R1BQK2R b KQkq -|O-O": { principle: 'connect-rooks', text: 'The long-diagonal standoff is set; get the king safe and a rook closer to the center.' },

  /*
   * Line 4 · ply 11 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3 c5 5.Bd3 Nc6 6.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): cxd4
   * Why the book plays it: cxd4 settles the central tension by taking on d4. Whoever captures first chooses the structure: one file half-opens and a pawn arrives on d4, so the trade is a decision about the rest of the game rather than a gain of material.
   */
  "r1bqk2r/pp1p1ppp/2n1pn2/2p5/1bPP4/2NBPN2/PP3PPP/R1BQK2R b KQkq -|cxd4": { principle: 'structure', text: 'Trade in the center so White recaptures with a pawn that your next strike can leave isolated.' },

  /*
   * Line 1 · ply 13 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3 O-O 5.Bd3 d5 6.Nf3 c5 7.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: Nc6 puts the knight on c6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b4, d4 and e5.
   */
  "rnbq1rk1/pp3ppp/4pn2/2pp4/1bPP4/2NBPN2/PP3PPP/R1BQ1RK1 b - -|Nc6": { principle: 'center', text: 'White\'s center pawn has two guards and one attacker; develop a piece that evens the count.' },

  /*
   * Line 2 · ply 13 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Qc2 d5 5.cxd5 exd5 6.Bg5 Be7 7.e3
   * Opponent just played: e3
   * Book move (never name it, its piece+destination, or its squares): c6
   * Why the book plays it: c6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rnbqk2r/ppp1bppp/5n2/3p2B1/3P4/2N1P3/PPQ2PPP/R3KBNR b KQkq -|c6": { principle: 'structure', text: 'Give your lone center pawn a pawn defender from the side, the standard setup here.' },

  /*
   * Line 3 · ply 13 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Nf3 b6 5.g3 Bb7 6.Bg2 O-O 7.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): d5
   * Why the book plays it: d5 plants a pawn on d5, from where it covers c4 and e4 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "rn1q1rk1/pbpp1ppp/1p2pn2/8/1bPP4/2N2NP1/PP2PPBP/R1BQ1RK1 b - -|d5": { principle: 'center', text: 'Both kings are safe; now claim central space with a pawn that also hits White\'s side pawn.' },

  /*
   * Line 4 · ply 13 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3 c5 5.Bd3 Nc6 6.Nf3 cxd4 7.exd4
   * Opponent just played: exd4
   * Book move (never name it, its piece+destination, or its squares): d5
   * Why the book plays it: d5 plants a pawn on d5, from where it covers c4 and e4 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "r1bqk2r/pp1p1ppp/2n1pn2/8/1bPP4/2NB1N2/PP3PPP/R1BQK2R b KQkq -|d5": { principle: 'center', text: 'Stop White\'s center pawn from advancing and attack its neighbor at the same time.' },

  /*
   * Line 1 · ply 15 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3 O-O 5.Bd3 d5 6.Nf3 c5 7.O-O Nc6 8.cxd5
   * Opponent just played: cxd5
   * Book move (never name it, its piece+destination, or its squares): exd5
   * Why the book plays it: exd5 recaptures on d5. That is the structural pay-off for the trade: a pawn arrives there, one file half-opens, and the squares the captured pawn used to cover change hands.
   */
  "r1bq1rk1/pp3ppp/2n1pn2/2pP4/1b1P4/2NBPN2/PP3PPP/R1BQ1RK1 b - -|exd5": { principle: 'structure', text: 'Recapture with the pawn that frees your queen\'s bishop and half-opens a file for a rook.' },

  /*
   * Line 2 · ply 15 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Qc2 d5 5.cxd5 exd5 6.Bg5 Be7 7.e3 c6 8.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): Nbd7
   * Why the book plays it: Nbd7 develops a knight off the back rank. Knights are short-range pieces, so they need to start moving early; the exact square matters less than getting the piece into play before the center opens. It now covers e5.
   */
  "rnbqk2r/pp2bppp/2p2n2/3p2B1/3P4/2NBP3/PPQ2PPP/R3K1NR b KQkq -|Nbd7": { principle: 'every-move-a-job', text: 'Develop a piece that also reinforces your kingside knight against White\'s bishop.' },

  /*
   * Line 3 · ply 15 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.Nf3 b6 5.g3 Bb7 6.Bg2 O-O 7.O-O d5 8.cxd5
   * Opponent just played: cxd5
   * Book move (never name it, its piece+destination, or its squares): exd5
   * Why the book plays it: exd5 recaptures on d5. That is the structural pay-off for the trade: a pawn arrives there, one file half-opens, and the squares the captured pawn used to cover change hands.
   */
  "rn1q1rk1/pbp2ppp/1p2pn2/3P4/1b1P4/2N2NP1/PP2PPBP/R1BQ1RK1 b - -|exd5": { principle: 'structure', text: 'Keep a pawn on the key central square rather than a piece White can chase off.' },

  /*
   * Line 4 · ply 15 · after: 1.d4 Nf6 2.c4 e6 3.Nc3 Bb4 4.e3 c5 5.Bd3 Nc6 6.Nf3 cxd4 7.exd4 d5 8.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "r1bqk2r/pp3ppp/2n1pn2/3p4/1bPP4/2NB1N2/PP3PPP/R1BQ1RK1 b kq -|O-O": { principle: 'connect-rooks', text: 'White\'s king just reached safety; match it and bring your corner rook toward the center.' },
}
