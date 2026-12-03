// Opening-specific drill clues: Queen's Gambit (user plays white).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const queensGambit: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 0 · after: (start position)
   * Opponent just played: (nothing, first move)
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 plants a pawn on d4, from where it covers c5 and e5 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|d4": { principle: 'center', text: "Queen's Gambit plan: stake out the middle with a pawn that is already protected." },

  /*
   * Lines 1, 2, 3, 4 · ply 2 · after: 1.d4 d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): c4
   * Why the book plays it: c4 offers a pawn to challenge d5. It is not really a sacrifice: if Black takes, White recaptures with the bishop and gets the center for free; if Black declines, the tension on d5 stays and White keeps the initiative.
   */
  "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -|c4": { principle: 'center', text: "Hit their center pawn from the side, even if it means offering a pawn for it." },

  /*
   * Lines 1, 3 · ply 4 · after: 1.d4 d5 2.c4 e6
   * Opponent just played: e6
   * Book move (never name it, its piece+destination, or its squares): Nc3
   * Why the book plays it: Nc3 defends the c-pawn and supports the e4 break, which is the move the whole opening is building toward. It develops and prepares a central pawn advance at the same time.
   */
  "rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -|Nc3": { principle: 'center', text: "Black has propped up the center pawn; add a piece that hits it and backs a later central push." },

  /*
   * Line 2 · ply 4 · after: 1.d4 d5 2.c4 c6
   * Opponent just played: c6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkbnr/pp2pppp/2p5/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Black chose the solid Slav; develop toward the kingside while adding a guard to your center pawn." },

  /*
   * Line 4 · ply 4 · after: 1.d4 d5 2.c4 dxc4
   * Opponent just played: dxc4
   * Book move (never name it, its piece+destination, or its squares): e3
   * Why the book plays it: e3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d4.
   */
  "rnbqkbnr/ppp1pppp/8/8/2pP4/8/PP2PPPP/RNBQKBNR w KQkq -|e3": { principle: 'every-move-a-job', text: "Black gave up the center; support yours and open the diagonal that wins the pawn back." },

  /*
   * Line 1 · ply 6 · after: 1.d4 d5 2.c4 e6 3.Nc3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Bg5
   * Other book moves here in other lines: cxd5
   * Why the book plays it: Bg5 pins the f6 knight and increases the pressure on d5, which is doing two jobs with one move. The bishop should only be traded for that knight when the trade improves the structure — otherwise it is the best piece on the board.
   */
  "rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq -|Bg5": { principle: 'every-move-a-job', text: "Their new knight guards the center pawn; tie it down instead of releasing the tension." },

  /*
   * Line 2 · ply 6 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Nc3
   * Why the book plays it: Nc3 puts the knight on c3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b5, d5 and e4.
   */
  "rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/5N2/PP2PPPP/RNBQKB1R w KQkq -|Nc3": { principle: 'knights-before-bishops', text: "Pile more pressure on their center pawn and cover the square your king pawn wants to reach." },

  /*
   * Line 3 · ply 6 · after: 1.d4 d5 2.c4 e6 3.Nc3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): cxd5
   * Other book moves here in other lines: Bg5
   * Why the book plays it: Trading on d5 fixes the structure: White gets a half-open c-file and a fixed target on d5 in exchange for releasing the tension. In the Exchange Variation that fixed target is the whole plan.
   */
  "rnbqkb1r/ppp2ppp/4pn2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq -|cxd5": { principle: 'structure', text: "Exchange idea: release the tension now and leave their center pawn fixed as a lasting target." },

  /*
   * Line 4 · ply 6 · after: 1.d4 d5 2.c4 dxc4 3.e3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Bxc4
   * Why the book plays it: Bxc4 takes a pawn on c4. A bishop capture is judged by what it leaves behind: a doubled pawn, a knight that has to find a new square, or a file for the rook. It now covers a6, b5 and d5.
   */
  "rnbqkb1r/ppp1pppp/5n2/8/2pP4/4P3/PP3PPP/RNBQKBNR w KQkq -|Bxc4": { principle: 'every-move-a-job', text: "The gambit pawn can come back now, with a move that also develops a piece." },

  /*
   * Line 1 · ply 8 · after: 1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7
   * Opponent just played: Be7
   * Book move (never name it, its piece+destination, or its squares): e3
   * Why the book plays it: e3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d4.
   */
  "rnbqk2r/ppp1bppp/4pn2/3p2B1/2PP4/2N5/PP2PPPP/R2QKBNR w KQkq -|e3": { principle: 'every-move-a-job', text: "Black has shielded the pinned knight; firm up your center and open a path for your other bishop." },

  /*
   * Line 2 · ply 8 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4
   * Opponent just played: dxc4
   * Book move (never name it, its piece+destination, or its squares): a4
   * Why the book plays it: a4 stops ...b5 before Black can play it, which is the move that would hold the c4 pawn and free the bishop. Preventing a resource is cheaper than answering it.
   */
  "rnbqkb1r/pp2pppp/2p2n2/8/2pP4/2N2N2/PP2PPPP/R1BQKB1R w KQkq -|a4": { principle: 'every-move-a-job', text: "Black wants to hold the extra pawn with a queenside pawn advance; stop it before it starts." },

  /*
   * Line 3 · ply 8 · after: 1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5
   * Opponent just played: exd5
   * Book move (never name it, its piece+destination, or its squares): Bg5
   * Why the book plays it: Bg5 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the knight on f6. It now covers f6 and h6.
   */
  "rnbqkb1r/ppp2ppp/5n2/3p4/3P4/2N5/PP2PPPP/R1BQKBNR w KQkq -|Bg5": { principle: 'every-move-a-job', text: "The knight is now the key defender of their fixed center pawn; put it under pressure." },

  /*
   * Line 4 · ply 8 · after: 1.d4 d5 2.c4 dxc4 3.e3 Nf6 4.Bxc4 e6
   * Opponent just played: e6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkb1r/ppp2ppp/4pn2/8/2BP4/4P3/PP3PPP/RNBQK1NR w KQkq -|Nf3": { principle: 'every-move-a-job', text: "Black's next pawn strike hits your center pawn; add a piece guard that also clears your kingside." },

  /*
   * Line 1 · ply 10 · after: 1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7 5.e3 O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbq1rk1/ppp1bppp/4pn2/3p2B1/2PP4/2N1P3/PP3PPP/R2QKBNR w KQ -|Nf3": { principle: 'knights-before-bishops', text: "Black's king is safe and yours isn't; clear your kingside with a piece that also watches the center." },

  /*
   * Line 2 · ply 10 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5
   * Opponent just played: Bf5
   * Book move (never name it, its piece+destination, or its squares): e3
   * Why the book plays it: e3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d4.
   */
  "rn1qkb1r/pp2pppp/2p2n2/5b2/P1pP4/2N2N2/1P2PPPP/R1BQKB1R w KQkq -|e3": { principle: 'every-move-a-job', text: "Their bishop now stops your big central push; open a path to win back the gambit pawn instead." },

  /*
   * Line 3 · ply 10 · after: 1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5 5.Bg5 c6
   * Opponent just played: c6
   * Book move (never name it, its piece+destination, or its squares): e3
   * Why the book plays it: e3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d4.
   */
  "rnbqkb1r/pp3ppp/2p2n2/3p2B1/3P4/2N5/PP2PPPP/R2QKBNR w KQkq -|e3": { principle: 'structure', text: "Black has bolstered the center pawn; shore up your own and free the bishop still at home." },

  /*
   * Line 4 · ply 10 · after: 1.d4 d5 2.c4 dxc4 3.e3 Nf6 4.Bxc4 e6 5.Nf3 c5
   * Opponent just played: c5
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rnbqkb1r/pp3ppp/4pn2/2p5/2BP4/4PN2/PP3PPP/RNBQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: "Opening the center now would allow a queen trade with check; get your king out of there first." },

  /*
   * Line 1 · ply 12 · after: 1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Be7 5.e3 O-O 6.Nf3 h6
   * Opponent just played: h6
   * Book move (never name it, its piece+destination, or its squares): Bh4
   * Why the book plays it: Bh4 moves the bishop again — a retreat, not development. It is justified when the bishop keeps a useful diagonal and dodges the pawn or piece attacking it, but it costs a tempo the other pieces do not get. It now covers f6 and g5.
   */
  "rnbq1rk1/ppp1bpp1/4pn1p/3p2B1/2PP4/2N1PN2/PP3PPP/R2QKB1R w KQ -|Bh4": { principle: 'every-move-a-job', text: "Don't hand over the bishop pair for free; keep pressure on the knight guarding their center." },

  /*
   * Line 2 · ply 12 · after: 1.d4 d5 2.c4 c6 3.Nf3 Nf6 4.Nc3 dxc4 5.a4 Bf5 6.e3 e6
   * Opponent just played: e6
   * Book move (never name it, its piece+destination, or its squares): Bxc4
   * Why the book plays it: Recapturing with the bishop puts it on the a2–g8 diagonal, where it eyes f7 and supports e4 later. Recapturing with the queen would block the c-file and put the strongest piece where the rooks want to go.
   */
  "rn1qkb1r/pp3ppp/2p1pn2/5b2/P1pP4/2N1PN2/1P3PPP/R1BQKB1R w KQkq -|Bxc4": { principle: 'every-move-a-job', text: "Collect the gambit pawn now, with a move that develops instead of a queen trip." },

  /*
   * Line 3 · ply 12 · after: 1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5 5.Bg5 c6 6.e3 Bf5
   * Opponent just played: Bf5
   * Book move (never name it, its piece+destination, or its squares): Bd3
   * Why the book plays it: Bd3 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the bishop on f5. It now covers a6, b5 and e4.
   */
  "rn1qkb1r/pp3ppp/2p2n2/3p1bB1/3P4/2N1P3/PP3PPP/R2QKBNR w KQkq -|Bd3": { principle: 'every-move-a-job', text: "Black freed their problem bishop; contest its diagonal before it settles in." },

  /*
   * Line 4 · ply 12 · after: 1.d4 d5 2.c4 dxc4 3.e3 Nf6 4.Bxc4 e6 5.Nf3 c5 6.O-O a6
   * Opponent just played: a6
   * Book move (never name it, its piece+destination, or its squares): dxc5
   * Why the book plays it: dxc5 takes on c5. The pawn is not the prize — the point is which file opens, which pawn ends up doubled, and which squares in front of the new pawn are no longer defended.
   */
  "rnbqkb1r/1p3ppp/p3pn2/2p5/2BP4/4PN2/PP3PPP/RNBQ1RK1 w kq -|dxc5": { principle: 'structure', text: "Your king is safe now, so trading the center pawns opens a file that your rook reaches first." },
}
