// Opening-specific drill clues: Sicilian Najdorf (user plays black).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const sicilianNajdorf: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 1 · after: 1.e4
   * Opponent just played: e4
   * Book move (never name it, its piece+destination, or its squares): c5
   * Why the book plays it: ...c5 swaps a wing pawn for a center pawn, which is a good deal: Black gets a half-open c-file and a structural edge that lasts into the endgame, while White’s extra center pawn becomes a target rather than an asset.
   */
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -|c5": { principle: 'structure', text: 'Fight for the center from the side, aiming to trade a wing pawn for one of White’s center pawns.' },

  /*
   * Lines 1, 2, 3, 4 · ply 3 · after: 1.e4 c5 2.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): d6
   * Why the book plays it: d6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers e5.
   */
  "rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -|d6": { principle: 'center', text: 'Take a central square away from White’s knight and open a line for your queenside bishop.' },

  /*
   * Lines 1, 2, 3, 4 · ply 5 · after: 1.e4 c5 2.Nf3 d6 3.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): cxd4
   * Why the book plays it: Taking on d4 fixes the trade while White’s knight has to recapture. The resulting structure — Black’s half-open c-file against White’s extra e-pawn — is the argument the whole Sicilian makes.
   */
  "rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq -|cxd4": { principle: 'structure', text: 'White offers a central trade; take the deal that gives you a half-open file and more center pawns.' },

  /*
   * Lines 1, 2, 3, 4 · ply 7 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4
   * Opponent just played: Nxd4
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/pp2pppp/3p4/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq -|Nf6": { principle: 'every-move-a-job', text: 'White’s remaining center pawn has no defender right now; develop with a threat against it.' },

  /*
   * Lines 1, 2, 3, 4 · ply 9 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): a6
   * Why the book plays it: ...a6 is the Najdorf move: it takes b5 away from White’s knight and bishop and prepares ...e5 without allowing Nb5. Small prophylactic moves like this are what let Black spend the next ten moves on the queenside.
   */
  "rnbqkb1r/pp2pppp/3p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R b KQkq -|a6": { principle: 'every-move-a-job', text: 'Before anything else, take away the queenside square White’s knight and bishop want to jump to.' },

  /*
   * Line 1 · ply 11 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be3
   * Opponent just played: Be3
   * Book move (never name it, its piece+destination, or its squares): e5
   * Why the book plays it: ...e5 hits the knight on d4 and claims the key central square. It works here because ...a6 has already stopped Nb5, so the knight has to retreat rather than find a better square.
   */
  "rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N1B3/PPP2PPP/R2QKB1R b KQkq -|e5": { principle: 'center', text: 'Your queenside is secured, so kick White’s centralized knight and grab central space.' },

  /*
   * Line 2 · ply 11 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Bg5
   * Opponent just played: Bg5
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rnbqkb1r/1p2pppp/p2p1n2/6B1/3NP3/2N5/PPP2PPP/R2QKB1R b KQkq -|e6": { principle: 'center', text: 'White eyes your knight; guard the central square White wants and open a line for your other bishop.' },

  /*
   * Line 3 · ply 11 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be2
   * Opponent just played: Be2
   * Book move (never name it, its piece+destination, or its squares): e5
   * Why the book plays it: ...e5 hits the knight on d4 and claims the key central square. It works here because ...a6 has already stopped Nb5, so the knight has to retreat rather than find a better square.
   */
  "rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP1BPPP/R1BQK2R b KQkq -|e5": { principle: 'center', text: 'Against this quiet setup, push White’s central knight back and stake a claim to the center.' },

  /*
   * Line 4 · ply 11 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Bc4
   * Opponent just played: Bc4
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rnbqkb1r/1p2pppp/p2p1n2/8/2BNP3/2N5/PPP2PPP/R1BQK2R b KQkq -|e6": { principle: 'structure', text: 'White’s bishop aims at your kingside; blunt its diagonal with a pawn before it becomes dangerous.' },

  /*
   * Line 1 · ply 13 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be3 e5 7.Nb3
   * Opponent just played: Nb3
   * Book move (never name it, its piece+destination, or its squares): Be6
   * Why the book plays it: ...Be6 develops and covers d5, the square White’s pieces most want to use. In the Najdorf the light-squared bishop is often the best piece, because it is the one that can reach both wings.
   */
  "rnbqkb1r/1p3ppp/p2p1n2/4p3/4P3/1NN1B3/PPP2PPP/R2QKB1R b KQkq -|Be6": { principle: 'every-move-a-job', text: 'White wants the hole in front of your backward pawn; develop a piece that covers it.' },

  /*
   * Line 2 · ply 13 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Bg5 e6 7.f4
   * Opponent just played: f4
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Why the book plays it: Be7 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not.
   */
  "rnbqkb1r/1p3ppp/p2ppn2/6B1/3NPP2/2N5/PPP3PP/R2QKB1R b KQkq -|Be7": { principle: 'every-move-a-job', text: 'Your knight is pinned to the queen and White threatens a pawn push against it; break the pin.' },

  /*
   * Line 3 · ply 13 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be2 e5 7.Nb3
   * Opponent just played: Nb3
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Why the book plays it: Be7 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not.
   */
  "rnbqkb1r/1p3ppp/p2p1n2/4p3/4P3/1NN5/PPP1BPPP/R1BQK2R b KQkq -|Be7": { principle: 'every-move-a-job', text: "White's knight backed off; use the time to clear the kingside piece that keeps your king home." },

  /*
   * Line 4 · ply 13 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Bc4 e6 7.Bb3
   * Opponent just played: Bb3
   * Book move (never name it, its piece+destination, or its squares): b5
   * Why the book plays it: ...b5 starts the queenside expansion that justifies the whole Najdorf setup: the b-pawn gains space, hits the c4 bishop, and opens the b-file behind it. In opposite-side castling races, the fastest pawn wins.
   */
  "rnbqkb1r/1p3ppp/p2ppn2/8/3NP3/1BN5/PPP2PPP/R1BQK2R b KQkq -|b5": { principle: 'structure', text: 'White spent a tempo stepping back; use it to gain the queenside space your earlier pawn prepared.' },

  /*
   * Line 1 · ply 15 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be3 e5 7.Nb3 Be6 8.f3
   * Opponent just played: f3
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Why the book plays it: Be7 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not.
   */
  "rn1qkb1r/1p3ppp/p2pbn2/4p3/4P3/1NN1BP2/PPP3PP/R2QKB1R b KQkq -|Be7": { principle: 'every-move-a-job', text: "White spent a move on a slow pawn; clear your last kingside piece so your king can get safe in time." },

  /*
   * Line 2 · ply 15 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Bg5 e6 7.f4 Be7 8.Qf3
   * Opponent just played: Qf3
   * Book move (never name it, its piece+destination, or its squares): Qc7
   * Why the book plays it: Qc7 repositions the queen. By this point the minor pieces are out, so the queen can go where it is needed: a file that will open, a diagonal that hits something, or a square that supports a break. It now covers c3 and c4.
   */
  "rnbqk2r/1p2bppp/p2ppn2/6B1/3NPP2/2N2Q2/PPP3PP/R3KB1R b KQkq -|Qc7": { principle: 'every-move-a-job', text: 'Line up on your half-open file, which also makes White’s central pawn push harder to carry out.' },

  /*
   * Line 3 · ply 15 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Be2 e5 7.Nb3 Be7 8.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rnbqk2r/1p2bppp/p2p1n2/4p3/4P3/1NN5/PPP1BPPP/R1BQ1RK1 b kq -|O-O": { principle: 'connect-rooks', text: 'White’s king is tucked away; match it, so your king leaves the center and a rook joins the game.' },

  /*
   * Line 4 · ply 15 · after: 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6 6.Bc4 e6 7.Bb3 b5 8.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Why the book plays it: Be7 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not.
   */
  "rnbqkb1r/5ppp/p2ppn2/1p6/3NP3/1BN5/PPP2PPP/R1BQ1RK1 b kq -|Be7": { principle: 'every-move-a-job', text: 'Your queenside expansion is in; now develop the kingside so your king can follow White’s to safety.' },
}
