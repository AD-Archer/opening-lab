// Opening-specific drill clues: Scandinavian Defense (user plays black).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const scandinavianDefense: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 1 · after: 1.e4
   * Opponent just played: e4
   * Book move (never name it, its piece+destination, or its squares): d5
   * Why the book plays it: ...d5 challenges e4 on move one, before White can defend it with a piece. The trade is the point: Black gets a compact position and a known structure in exchange for a slightly exposed queen.
   */
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -|d5": { principle: 'center', text: 'White’s center pawn stands alone; challenge it now, before a piece can come to defend it.' },

  /*
   * Lines 1, 3, 4 · ply 3 · after: 1.e4 d5 2.exd5
   * Opponent just played: exd5
   * Book move (never name it, its piece+destination, or its squares): Qxd5
   * Other book moves here in other lines: Nf6
   * Why the book plays it: Recapturing with the queen restores material and keeps the structure compact, but it breaks the usual rule about early queens for a reason: the position is simple enough that the lost tempi are affordable.
   */
  "rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq -|Qxd5": { principle: 'every-move-a-job', text: 'This opening’s point: win the pawn back at once and accept losing a tempo or two for it.' },

  /*
   * Line 2 · ply 3 · after: 1.e4 d5 2.exd5
   * Opponent just played: exd5
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Other book moves here in other lines: Qxd5
   * Why the book plays it: Meeting the pawn with a knight keeps the structure intact and develops at the same time. It gives White a free hand on d4, which is the trade Black makes for a piece in the center rather than a queen there.
   */
  "rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq -|Nf6": { principle: 'knights-before-bishops', text: 'Hit the stray pawn with a developing move, so you win it back without exposing the queen.' },

  /*
   * Lines 1, 4 · ply 5 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): Qa5
   * Other book moves here in other lines: Qd6
   * Why the book plays it: ...Qa5 puts the queen on the a5–e1 diagonal where it eyes e1 and stays out of range of Nc3 and d4 tempi. A queen that has to move should move to a square where it is doing something.
   */
  "rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq -|Qa5": { principle: 'every-move-a-job', text: 'Your queen is hit; choose a retreat that keeps it active on a diagonal aimed at White’s king.' },

  /*
   * Line 2 · ply 5 · after: 1.e4 d5 2.exd5 Nf6 3.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): Nxd5
   * Why the book plays it: Nxd5 takes the pawn on d5 with a knight that had already moved. A capture is the standard justification for moving the same piece twice, because material changes hands immediately — and whichever piece recaptures decides the structure that follows. It now covers b4, c3 and e3.
   */
  "rnbqkb1r/ppp1pppp/5n2/3P4/3P4/8/PPP2PPP/RNBQKBNR b KQkq -|Nxd5": { principle: 'every-move-a-job', text: 'White chose to build a center instead of holding the extra pawn; collect what you are owed.' },

  /*
   * Line 3 · ply 5 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): Qd6
   * Other book moves here in other lines: Qa5
   * Why the book plays it: ...Qd6 keeps the queen central and defends the d5/e6 complex, which is safer than it looks once ...c6 and ...e6 are in. The risk is that Nc3 and Nb5 ideas gain tempo, so the retreat has to be chosen carefully.
   */
  "rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq -|Qd6": { principle: 'every-move-a-job', text: 'Your queen is hit; keep it near the center, where it still guards your middle squares.' },

  /*
   * Lines 1, 4 · ply 7 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnb1kbnr/ppp1pppp/8/q7/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq -|Nf6": { principle: 'knights-before-bishops', text: "Your queen is placed; develop a piece that covers the central squares White's knight wants to use." },

  /*
   * Line 2 · ply 7 · after: 1.e4 d5 2.exd5 Nf6 3.d4 Nxd5 4.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Bg4
   * Why the book plays it: Bg4 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the knight on f3. It now covers f3 and h3.
   */
  "rnbqkb1r/ppp1pppp/8/3n4/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq -|Bg4": { principle: 'every-move-a-job', text: 'White’s new knight guards the center pawn; put pressure on that defender.' },

  /*
   * Line 3 · ply 7 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qd6 4.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnb1kbnr/ppp1pppp/3q4/8/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq -|Nf6": { principle: 'knights-before-bishops', text: "White's knight eyes the square your queen just left; cover it with a kingside developing move." },

  /*
   * Lines 1, 4 · ply 9 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): c6
   * Why the book plays it: ...c6 builds a solid triangle with d5 and e6 and gives the queen a retreat on c7. Structure first, activity later is the Scandinavian’s whole approach.
   */
  "rnb1kb1r/ppp1pppp/5n2/q7/3P4/2N2N2/PPP2PPP/R1BQKB1R b KQkq -|c6": { principle: 'structure', text: 'Give the queen an escape route and start the solid pawn triangle this opening is built on.' },

  /*
   * Line 2 · ply 9 · after: 1.e4 d5 2.exd5 Nf6 3.d4 Nxd5 4.Nf3 Bg4 5.Be2
   * Opponent just played: Be2
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rn1qkb1r/ppp1pppp/8/3n4/3P2b1/5N2/PPP1BPPP/RNBQK2R b KQkq -|e6": { principle: 'every-move-a-job', text: 'Shore up your centralized knight and open a path for the bishop that is still at home.' },

  /*
   * Line 3 · ply 9 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qd6 4.d4 Nf6 5.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): a6
   * Why the book plays it: a6 is prophylaxis: it takes b4 away from the opponent’s bishop and knight, and gives the king a flight square for later. It looks like a wasted tempo, which is what prophylaxis always looks like — the point is the plan it stops.
   */
  "rnb1kb1r/ppp1pppp/3q1n2/8/3P4/2N2N2/PPP2PPP/R1BQKB1R b KQkq -|a6": { principle: 'every-move-a-job', text: 'One knight hop would hit your queen and gain time again; take that landing square away first.' },

  /*
   * Lines 1, 4 · ply 11 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3 c6 6.Bc4
   * Opponent just played: Bc4
   * Book move (never name it, its piece+destination, or its squares): Bf5
   * Why the book plays it: ...Bf5 develops the problem bishop outside the pawn chain, before ...e6 can shut it in. Even in a low-theory opening, that one move order is worth remembering.
   */
  "rnb1kb1r/pp2pppp/2p2n2/q7/2BP4/2N2N2/PPP2PPP/R1BQK2R b KQkq -|Bf5": { principle: 'structure', text: 'Your next pawn move will shut one of your pieces behind the chain; get it outside first.' },

  /*
   * Line 2 · ply 11 · after: 1.e4 d5 2.exd5 Nf6 3.d4 Nxd5 4.Nf3 Bg4 5.Be2 e6 6.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Why the book plays it: Be7 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers a3, b4 and h4.
   */
  "rn1qkb1r/ppp2ppp/4p3/3n4/3P2b1/5N2/PPP1BPPP/RNBQ1RK1 b kq -|Be7": { principle: 'every-move-a-job', text: 'White’s king is already safe; clear the last piece off your kingside so yours can follow.' },

  /*
   * Line 3 · ply 11 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qd6 4.d4 Nf6 5.Nf3 a6 6.g3
   * Opponent just played: g3
   * Book move (never name it, its piece+destination, or its squares): b5
   * Why the book plays it: b5 gains space on the b-file with a pawn another pawn defends. That is the cheapest kind of space to keep — pieces cannot undermine it, only pawns can — but it also gives the opponent a hook to attack, so the push usually comes with a plan for the next pawn. It now covers a4 and c4.
   */
  "rnb1kb1r/1pp1pppp/p2q1n2/8/3P4/2N2NP1/PPP2P1P/R1BQKB1R b KQkq -|b5": { principle: 'structure', text: 'White’s bishop is heading for the long diagonal; gain queenside space and prepare to contest it.' },

  /*
   * Lines 1, 4 · ply 13 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3 c6 6.Bc4 Bf5 7.Bd2
   * Opponent just played: Bd2
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rn2kb1r/pp2pppp/2p2n2/q4b2/2BP4/2N2N2/PPPB1PPP/R2QK2R b KQkq -|e6": { principle: 'structure', text: 'Your bishop is already outside the chain, so finish the pawn triangle and free the other one.' },

  /*
   * Line 2 · ply 13 · after: 1.e4 d5 2.exd5 Nf6 3.d4 Nxd5 4.Nf3 Bg4 5.Be2 e6 6.O-O Be7 7.c4
   * Opponent just played: c4
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 sends the same knight backwards to regroup it. That is a genuine concession — the knight was already developed and now has to find a new job — but it is often the only way to put it somewhere the pawn structure cannot reach. It now covers d5, e4 and g4.
   */
  "rn1qk2r/ppp1bppp/4p3/3n4/2PP2b1/5N2/PP2BPPP/RNBQ1RK1 b kq -|Nf6": { principle: 'every-move-a-job', text: 'A pawn hits your central piece; retreat it where White’s pawns cannot easily chase it again.' },

  /*
   * Line 3 · ply 13 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qd6 4.d4 Nf6 5.Nf3 a6 6.g3 b5 7.Bg2
   * Opponent just played: Bg2
   * Book move (never name it, its piece+destination, or its squares): Bb7
   * Why the book plays it: Bb7 fianchettoes: the bishop controls the long diagonal from a distance, which fights for the center without occupying it. It is also the safest square on the board for a bishop, because no pawn can ever attack it there. It now covers d5, e4 and f3.
   */
  "rnb1kb1r/2p1pppp/p2q1n2/1p6/3P4/2N2NP1/PPP2PBP/R1BQK2R b KQkq -|Bb7": { principle: 'center', text: 'Contest the long diagonal White just claimed, using the path your last pawn move opened.' },

  /*
   * Line 1 · ply 15 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3 c6 6.Bc4 Bf5 7.Bd2 e6 8.Qe2
   * Opponent just played: Qe2
   * Book move (never name it, its piece+destination, or its squares): Bb4
   * Other book moves here in other lines: Be7
   * Why the book plays it: Bb4 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the knight on c3. It now covers a3 and c3.
   */
  "rn2kb1r/pp3ppp/2p1pn2/q4b2/2BP4/2N2N2/PPPBQPPP/R3K2R b KQkq -|Bb4": { principle: 'every-move-a-job', text: 'White’s queenside knight already faces your queen; add a second attacker and clear your kingside.' },

  /*
   * Line 2 · ply 15 · after: 1.e4 d5 2.exd5 Nf6 3.d4 Nxd5 4.Nf3 Bg4 5.Be2 e6 6.O-O Be7 7.c4 Nf6 8.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): c6
   * Why the book plays it: c6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rn1qk2r/ppp1bppp/4pn2/8/2PP2b1/2N2N2/PP2BPPP/R1BQ1RK1 b kq -|c6": { principle: 'structure', text: 'White would love to push the center pawn forward; add another pawn guard to the square it needs.' },

  /*
   * Line 3 · ply 15 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qd6 4.d4 Nf6 5.Nf3 a6 6.g3 b5 7.Bg2 Bb7 8.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rn2kb1r/1bp1pppp/p2q1n2/1p6/3P4/2N2NP1/PPP2PBP/R1BQ1RK1 b kq -|e6": { principle: 'every-move-a-job', text: 'White’s king is tucked away; open a path for your other bishop so your own king can follow.' },

  /*
   * Line 4 · ply 15 · after: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qa5 4.d4 Nf6 5.Nf3 c6 6.Bc4 Bf5 7.Bd2 e6 8.Qe2
   * Opponent just played: Qe2
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Other book moves here in other lines: Bb4
   * Why the book plays it: Be7 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers a3 and b4.
   */
  "rn2kb1r/pp3ppp/2p1pn2/q4b2/2BP4/2N2N2/PPPBQPPP/R3K2R b KQkq -|Be7": { principle: 'every-move-a-job', text: "White's queen joins your king's file; clear the last kingside piece so the king can leave it." },
}
