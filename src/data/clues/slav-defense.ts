// Opening-specific drill clues: Slav Defense (user plays black).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const slavDefense: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 1 · after: 1.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): d5
   * Why the book plays it: d5 plants a pawn on d5, from where it covers c4 and e4 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -|d5": { principle: 'center', text: 'Meet White\'s center pawn head-on and claim your own share of the middle.' },

  /*
   * Lines 1, 2, 3, 4 · ply 3 · after: 1.d4 d5 2.c4
   * Opponent just played: c4
   * Book move (never name it, its piece+destination, or its squares): c6
   * Why the book plays it: ...c6 defends d5 with a pawn and keeps the c8 bishop’s diagonal open, which is the Slav trick. The French defends d5 with ...e6 and pays for it with a bishop that never gets out.
   */
  "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -|c6": { principle: 'structure', text: 'Your center pawn is attacked; defend it without shutting in your light-squared bishop.' },

  /*
   * Lines 1, 4 · ply 5 · after: 1.d4 d5 2.c4 c6 3.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/pp2pppp/2p5/3p4/2PP4/5N2/PP2PPPP/RNBQKB1R b KQkq -|Nf6": { principle: 'knights-before-bishops', text: "Add a piece guard to your center pawn that also stops White's king pawn from advancing." },

  /*
   * Line 2 · ply 5 · after: 1.d4 d5 2.c4 c6 3.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/pp2pppp/2p5/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq -|Nf6": { principle: 'center', text: 'Add a defender to your center pawn that also covers the square White\'s knight supports.' },

  /*
   * Line 3 · ply 5 · after: 1.d4 d5 2.c4 c6 3.cxd5
   * Opponent just played: cxd5
   * Book move (never name it, its piece+destination, or its squares): cxd5
   * Why the book plays it: cxd5 recaptures on d5. That is the structural pay-off for the trade: a pawn arrives there, one file half-opens, and the squares the captured pawn used to cover change hands.
   */
  "rnbqkbnr/pp2pppp/2p5/3P4/3P4/8/PP2PPPP/RNBQKBNR b KQkq -|cxd5": { principle: 'structure', text: 'Restore the balance with a pawn and keep the center symmetrical, with your bishop\'s path open.' },

  /*
   * Line 1 · ply 7 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): dxc4
   * Why the book plays it: Taking on c4 wins a pawn and lures White’s bishop to c4, where it can be hit later by ...b5. The pawn is not the prize — the tempo White spends regaining it is.
   */
  "rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/2N2N2/PP2PPPP/R1BQKB1R b KQkq -|dxc4": { principle: 'every-move-a-job', text: 'White\'s side pawn is loose, and the bishop that could guard it is still blocked in.' },

  /*
   * Line 2 · ply 7 · after: 1.d4 d5 2.c4 c6 3.Nc3 Nf6 4.e3
   * Opponent just played: e3
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/2N1P3/PP3PPP/R1BQKBNR b KQkq -|e6": { principle: 'structure', text: 'Semi-Slav plan: complete the pawn triangle around your center and save the bishop for later.' },

  /*
   * Line 3 · ply 7 · after: 1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/pp2pppp/8/3p4/3P4/2N5/PP2PPPP/R1BQKBNR b KQkq -|Nf6": { principle: 'knights-before-bishops', text: 'White\'s knight adds pressure on your center pawn; develop a defender with an obvious square.' },

  /*
   * Line 4 · ply 7 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3
   * Opponent just played: e3
   * Book move (never name it, its piece+destination, or its squares): Bf5
   * Why the book plays it: Bf5 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the knight on b1. It now covers b1, c2 and d3.
   */
  "rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/4PN2/PP3PPP/RNBQKB1R b KQkq -|Bf5": { principle: 'every-move-a-job', text: 'Slav idea: White just shut in a bishop with a pawn; get yours out before you do the same.' },

  /*
   * Line 1 · ply 9 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4
   * Opponent just played: a4
   * Book move (never name it, its piece+destination, or its squares): Bf5
   * Why the book plays it: ...Bf5 gets the bishop outside the chain before ...e6 closes it in. This is the move that makes the Slav a better French: the problem piece is solved before the door shuts.
   */
  "rnbqkb1r/pp2pppp/2p2n2/8/P1pP4/2N2N2/1P2PPPP/R1BQKB1R b KQkq -|Bf5": { principle: 'every-move-a-job', text: 'White stopped your queenside pawn push, so spend the time freeing the Slav problem piece.' },

  /*
   * Line 2 · ply 9 · after: 1.d4 d5 2.c4 c6 3.Nc3 Nf6 4.e3 e6 5.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Nbd7
   * Why the book plays it: ...Nbd7 supports ...e5 and ...c5 and keeps the c8 bishop’s diagonal clear. The knight goes to d7 rather than c6 because c6 is where the pawn already is.
   */
  "rnbqkb1r/pp3ppp/2p1pn2/3p4/2PP4/2N1PN2/PP3PPP/R1BQKB1R b KQkq -|Nbd7": { principle: 'knights-before-bishops', text: "Bring out a piece that will back your pawn breaks against White's center from either side." },

  /*
   * Line 3 · ply 9 · after: 1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3 Nf6 5.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: Nc6 puts the knight on c6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b4, d4 and e5.
   */
  "rnbqkb1r/pp2pppp/5n2/3p4/3P4/2N2N2/PP2PPPP/R1BQKB1R b KQkq -|Nc6": { principle: 'knights-before-bishops', text: 'The pawn trade cleared a natural developing square; use it to press White\'s center pawn.' },

  /*
   * Line 4 · ply 9 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3 Bf5 5.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): Bxd3
   * Why the book plays it: Bxd3 takes the bishop on d3 with a bishop that had already moved. The capture is what justifies the second move: a separate piece and a separate structure come off the board at the same moment. It now covers b1, c2 and c4.
   */
  "rn1qkb1r/pp2pppp/2p2n2/3p1b2/2PP4/3BPN2/PP3PPP/RNBQK2R b KQkq -|Bxd3": { principle: 'every-move-a-job', text: 'Your good bishop is challenged; settle it now instead of spending a tempo retreating.' },

  /*
   * Line 1 · ply 11 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3
   * Opponent just played: e3
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: ...e6 completes the c6/d5/e6 triangle and supports d5. It is played now, not earlier, because the light-squared bishop is already out (or already traded) — that move order is the whole difference between the Slav and the French.
   */
  "rn1qkb1r/pp2pppp/2p2n2/5b2/P1pP4/2N1PN2/1P3PPP/R1BQKB1R b KQkq -|e6": { principle: 'structure', text: 'The problem bishop is already outside the chain, so the solid pawn triangle now costs nothing.' },

  /*
   * Line 2 · ply 11 · after: 1.d4 d5 2.c4 c6 3.Nc3 Nf6 4.e3 e6 5.Nf3 Nbd7 6.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): dxc4
   * Why the book plays it: dxc4 takes on c4. The pawn is not the prize — the point is which file opens, which pawn ends up doubled, and which squares in front of the new pawn are no longer defended.
   */
  "r1bqkb1r/pp1n1ppp/2p1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQK2R b KQkq -|dxc4": { principle: 'every-move-a-job', text: 'White\'s bishop just moved; make it move again by releasing the tension in the center.' },

  /*
   * Line 3 · ply 11 · after: 1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3 Nf6 5.Nf3 Nc6 6.Bf4
   * Opponent just played: Bf4
   * Book move (never name it, its piece+destination, or its squares): Bf5
   * Why the book plays it: Bf5 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers b1, c2 and d3.
   */
  "r1bqkb1r/pp2pppp/2n2n2/3p4/3P1B2/2N2N2/PP2PPPP/R2QKB1R b KQkq -|Bf5": { principle: 'every-move-a-job', text: 'Solve the Slav problem piece now, before a pawn move in front of it locks it in.' },

  /*
   * Line 4 · ply 11 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3 Bf5 5.Bd3 Bxd3 6.Qxd3
   * Opponent just played: Qxd3
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: ...e6 completes the c6/d5/e6 triangle and supports d5. It is played now, not earlier, because the light-squared bishop is already out (or already traded) — that move order is the whole difference between the Slav and the French.
   */
  "rn1qkb1r/pp2pppp/2p2n2/3p4/2PP4/3QPN2/PP3PPP/RNB1K2R b KQkq -|e6": { principle: 'structure', text: 'Light-squared bishops are off, so close the pawn triangle and open a path for your other bishop.' },

  /*
   * Line 1 · ply 13 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3 e6 7.Bxc4
   * Opponent just played: Bxc4
   * Book move (never name it, its piece+destination, or its squares): Bb4
   * Why the book plays it: ...Bb4 pins the c3 knight and fights for e4, which is the square that decides most Slav middlegames. Pinning before trading is the standard way to make a bishop count.
   */
  "rn1qkb1r/pp3ppp/2p1pn2/5b2/P1BP4/2N1PN2/1P3PPP/R1BQK2R b KQkq -|Bb4": { principle: 'center', text: 'Borrow the Nimzo idea: pin the knight that backs White\'s central pawn push.' },

  /*
   * Line 2 · ply 13 · after: 1.d4 d5 2.c4 c6 3.Nc3 Nf6 4.e3 e6 5.Nf3 Nbd7 6.Bd3 dxc4 7.Bxc4
   * Opponent just played: Bxc4
   * Book move (never name it, its piece+destination, or its squares): b5
   * Why the book plays it: b5 gains a square and attacks a piece from b5. It attacks the bishop on c4. A pawn is the cheapest attacker on the board: the piece has to move, and the pawn has already got the square for free.
   */
  "r1bqkb1r/pp1n1ppp/2p1pn2/8/2BP4/2N1PN2/PP3PPP/R1BQK2R b KQkq -|b5": { principle: 'every-move-a-job', text: 'White\'s bishop just landed where a queenside pawn can hit it; gain space with tempo.' },

  /*
   * Line 3 · ply 13 · after: 1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3 Nf6 5.Nf3 Nc6 6.Bf4 Bf5 7.e3
   * Opponent just played: e3
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "r2qkb1r/pp2pppp/2n2n2/3p1b2/3P1B2/2N1PN2/PP3PPP/R2QKB1R b KQkq -|e6": { principle: 'structure', text: 'White closed its chain behind an active bishop; yours can do the same and free the other bishop.' },

  /*
   * Line 4 · ply 13 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3 Bf5 5.Bd3 Bxd3 6.Qxd3 e6 7.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Why the book plays it: Be7 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers a3 and b4.
   */
  "rn1qkb1r/pp3ppp/2p1pn2/3p4/2PP4/3QPN2/PP3PPP/RNB2RK1 b kq -|Be7": { principle: 'every-move-a-job', text: 'White\'s king is safe; develop the last kingside piece so yours can follow.' },

  /*
   * Line 1 · ply 15 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3 e6 7.Bxc4 Bb4 8.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rn1qk2r/pp3ppp/2p1pn2/5b2/PbBP4/2N1PN2/1P3PPP/R1BQ1RK1 b kq -|O-O": { principle: 'connect-rooks', text: 'White\'s king is tucked away; get yours out of the center and wake up the corner rook.' },

  /*
   * Line 2 · ply 15 · after: 1.d4 d5 2.c4 c6 3.Nc3 Nf6 4.e3 e6 5.Nf3 Nbd7 6.Bd3 dxc4 7.Bxc4 b5 8.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): Bb7
   * Why the book plays it: Bb7 fianchettoes: the bishop controls the long diagonal from a distance, which fights for the center without occupying it. It is also the safest square on the board for a bishop, because no pawn can ever attack it there.
   */
  "r1bqkb1r/p2n1ppp/2p1pn2/1p6/3P4/2NBPN2/PP3PPP/R1BQK2R b KQkq -|Bb7": { principle: 'every-move-a-job', text: "Your last pawn move opened a long diagonal for the piece still stuck at home; develop it." },

  /*
   * Line 3 · ply 15 · after: 1.d4 d5 2.c4 c6 3.cxd5 cxd5 4.Nc3 Nf6 5.Nf3 Nc6 6.Bf4 Bf5 7.e3 e6 8.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): Bxd3
   * Why the book plays it: Bxd3 takes the bishop on d3 with a bishop that had already moved. The capture is what justifies the second move: a separate piece and a separate structure come off the board at the same moment. It now covers b1, c2 and c4.
   */
  "r2qkb1r/pp3ppp/2n1pn2/3p1b2/3P1B2/2NBPN2/PP3PPP/R2QK2R b KQkq -|Bxd3": { principle: 'every-move-a-job', text: 'White offers a bishop trade; taking first saves the tempo a retreat would cost.' },

  /*
   * Line 4 · ply 15 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.e3 Bf5 5.Bd3 Bxd3 6.Qxd3 e6 7.O-O Be7 8.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rn1qk2r/pp2bppp/2p1pn2/3p4/2PP4/2NQPN2/PP3PPP/R1B2RK1 b kq -|O-O": { principle: 'connect-rooks', text: 'Your kingside is clear; shelter the king and start bringing the rooks together.' },
}
