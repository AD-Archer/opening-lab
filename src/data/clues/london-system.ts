// Opening-specific drill clues: London System (user plays white).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const londonSystem: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 0 · after: (start position)
   * Opponent just played: (nothing, first move)
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 takes e5 and c5 away from Black and opens the c1 bishop’s diagonal. In the London the pawn is also the anchor for the whole setup: e3 and c3 are played to defend it, not to expand.
   */
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|d4": { principle: 'center', text: "London plan: claim the center with the pawn that anchors your setup and frees your dark bishop." },

  /*
   * Line 1 · ply 2 · after: 1.d4 d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Other book moves here in other lines: Bf4
   * Why the book plays it: Nf3 develops and stops a quick ...e5 kick at the bishop before it has even arrived on f4. Order matters in a system opening: the knight goes first so the setup cannot be disturbed by a pawn move.
   */
  "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Order matters: first cover the square Black's other center pawn wants, so your setup is not kicked." },

  /*
   * Line 2 · ply 2 · after: 1.d4 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Other book moves here in other lines: Bf4
   * Why the book plays it: Nf3 develops and stops a quick ...e5 kick at the bishop before it has even arrived on f4. Order matters in a system opening: the knight goes first so the setup cannot be disturbed by a pawn move.
   */
  "rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Cover the central square Black's king pawn wants, so a pawn push cannot disturb your setup." },

  /*
   * Line 3 · ply 2 · after: 1.d4 d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): Bf4
   * Other book moves here in other lines: Nf3
   * Why the book plays it: Bf4 is the London bishop, and it has to come before e3 or it is shut inside the pawn chain. From f4 it eyes c7 and covers e5, which is the diagonal that gives the setup its point.
   */
  "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -|Bf4": { principle: 'structure', text: "London rule: get the piece your pawn chain would bury outside it before you build the chain." },

  /*
   * Line 4 · ply 2 · after: 1.d4 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Bf4
   * Other book moves here in other lines: Nf3
   * Why the book plays it: Bf4 is the London bishop, and it has to come before e3 or it is shut inside the pawn chain. From f4 it eyes c7 and covers e5, which is the diagonal that gives the setup its point.
   */
  "rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -|Bf4": { principle: 'structure', text: "Develop the piece your next pawn moves would shut in, while its diagonal is still open." },

  /*
   * Line 1 · ply 4 · after: 1.d4 d5 2.Nf3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Bf4
   * Why the book plays it: Bf4 outside the chain is the entire London idea: a bishop that is not blocked by its own pawns is worth more than a bishop on a “better” square behind them. The e3 pawn will close the diagonal, so the bishop leaves first.
   */
  "rnbqkb1r/ppp1pppp/5n2/3p4/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq -|Bf4": { principle: 'structure', text: "Now the London's signature: free the piece your pawn chain would bury, while its diagonal is open." },

  /*
   * Line 2 · ply 4 · after: 1.d4 Nf6 2.Nf3 g6
   * Opponent just played: g6
   * Book move (never name it, its piece+destination, or its squares): Bf4
   * Why the book plays it: Bf4 outside the chain is the entire London idea: a bishop that is not blocked by its own pawns is worth more than a bishop on a “better” square behind them. The e3 pawn will close the diagonal, so the bishop leaves first.
   */
  "rnbqkb1r/pppppp1p/5np1/8/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq -|Bf4": { principle: 'structure', text: "Black is going for a fianchetto; stick to the London and free the piece your pawn chain would bury." },

  /*
   * Line 3 · ply 4 · after: 1.d4 d5 2.Bf4 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): e3
   * Why the book plays it: e3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d4.
   */
  "rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR w KQkq -|e3": { principle: 'structure', text: "The dark bishop is already out; now back your central pawn and open a path for the other bishop." },

  /*
   * Line 4 · ply 4 · after: 1.d4 Nf6 2.Bf4 g6
   * Opponent just played: g6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkb1r/pppppp1p/5np1/8/3P1B2/8/PPP1PPPP/RN1QKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Black's setup aims for a central pawn push; develop so the square it needs is covered once more." },

  /*
   * Line 1 · ply 6 · after: 1.d4 d5 2.Nf3 Nf6 3.Bf4 e6
   * Opponent just played: e6
   * Book move (never name it, its piece+destination, or its squares): e3
   * Why the book plays it: e3 supports d4 and opens the f1 bishop’s diagonal, which is the only way the bishop gets out once the center is fixed. The cost is a passive light-squared bishop, so it has to be traded or activated later.
   */
  "rnbqkb1r/ppp2ppp/4pn2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R w KQkq -|e3": { principle: 'structure', text: "Your bishop is safely outside, so now close the chain: support the center and free the other bishop." },

  /*
   * Lines 2, 4 · ply 6 · after: 1.d4 Nf6 2.Nf3 g6 3.Bf4 Bg7
   * Opponent just played: Bg7
   * Book move (never name it, its piece+destination, or its squares): e3
   * Why the book plays it: e3 supports d4 and opens the f1 bishop’s diagonal, which is the only way the bishop gets out once the center is fixed. The cost is a passive light-squared bishop, so it has to be traded or activated later.
   */
  "rnbqk2r/ppppppbp/5np1/8/3P1B2/5N2/PPP1PPPP/RN1QKB1R w KQkq -|e3": { principle: 'structure', text: "Black's bishop lines up on your center pawn behind its knight; give that pawn a pawn defender." },

  /*
   * Line 3 · ply 6 · after: 1.d4 d5 2.Bf4 Nf6 3.e3 e6
   * Opponent just played: e6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkb1r/ppp2ppp/4pn2/3p4/3P1B2/4P3/PPP2PPP/RN1QKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Give your center pawn a piece guard that also covers the square your bishop eyes." },

  /*
   * Line 1 · ply 8 · after: 1.d4 d5 2.Nf3 Nf6 3.Bf4 e6 4.e3 c5
   * Opponent just played: c5
   * Book move (never name it, its piece+destination, or its squares): c3
   * Why the book plays it: c3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d4.
   */
  "rnbqkb1r/pp3ppp/4pn2/2pp4/3P1B2/4PN2/PPP2PPP/RN1QKB1R w KQkq -|c3": { principle: 'structure', text: "Black hit your center pawn from the side; complete the pawn triangle so it stays firmly held." },

  /*
   * Line 2 · ply 8 · after: 1.d4 Nf6 2.Nf3 g6 3.Bf4 Bg7 4.e3 d6
   * Opponent just played: d6
   * Book move (never name it, its piece+destination, or its squares): h3
   * Why the book plays it: h3 is prophylaxis: it takes g4 away from Black’s bishop and knight, so the f4 bishop cannot be pinned or traded by ...Bg4. It is a wasted-looking move that stops a real plan, which is what prophylaxis always looks like.
   */
  "rnbqk2r/ppp1ppbp/3p1np1/8/3P1B2/4PN2/PPP2PPP/RN1QKB1R w KQkq -|h3": { principle: 'every-move-a-job', text: "Black's pawn move freed their bishop to pin your knight; take away the square it would use." },

  /*
   * Line 3 · ply 8 · after: 1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Bd6
   * Opponent just played: Bd6
   * Book move (never name it, its piece+destination, or its squares): Bg3
   * Why the book plays it: Bg3 moves the bishop again — a retreat, not development. It is justified when the bishop keeps a useful diagonal and dodges the pawn or piece attacking it, but it costs a tempo the other pieces do not get. It now covers d6 and e5.
   */
  "rnbqk2r/ppp2ppp/3bpn2/3p4/3P1B2/4PN2/PPP2PPP/RN1QKB1R w KQkq -|Bg3": { principle: 'structure', text: "Black offers a trade that would double your pawns; keep the London's key piece on its diagonal." },

  /*
   * Line 4 · ply 8 · after: 1.d4 Nf6 2.Bf4 g6 3.Nf3 Bg7 4.e3 O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Be2
   * Why the book plays it: Be2 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers a6 and b5.
   */
  "rnbq1rk1/ppppppbp/5np1/8/3P1B2/4PN2/PPP2PPP/RN1QKB1R w KQ -|Be2": { principle: 'every-move-a-job', text: "Black has castled; clear the last piece between your king and rook so yours can follow." },

  /*
   * Line 1 · ply 10 · after: 1.d4 d5 2.Nf3 Nf6 3.Bf4 e6 4.e3 c5 5.c3 Nc6
   * Opponent just played: Nc6
   * Book move (never name it, its piece+destination, or its squares): Nbd2
   * Why the book plays it: Nbd2 supports the e4 break with a piece and keeps the c-pawn free to go to c3. A pawn on e4 without a knight behind it is just a weakness; with Nbd2 it is a threat.
   */
  "r1bqkb1r/pp3ppp/2n1pn2/2pp4/3P1B2/2P1PN2/PP3PPP/RN1QKB1R w KQkq -|Nbd2": { principle: 'center', text: "Prepare the London's central pawn break: it needs a piece behind it, not just a pawn." },

  /*
   * Line 2 · ply 10 · after: 1.d4 Nf6 2.Nf3 g6 3.Bf4 Bg7 4.e3 d6 5.h3 O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Be2
   * Why the book plays it: Be2 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers a6 and b5.
   */
  "rnbq1rk1/ppp1ppbp/3p1np1/8/3P1B2/4PN1P/PPP2PP1/RN1QKB1R w KQ -|Be2": { principle: 'every-move-a-job', text: "Black's king is tucked away; one piece still blocks your own king from following suit." },

  /*
   * Line 3 · ply 10 · after: 1.d4 d5 2.Bf4 Nf6 3.e3 e6 4.Nf3 Bd6 5.Bg3 O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): c3
   * Why the book plays it: c3 gives d4 a second defender and prepares the queen’s route to b3 or c2. In a system opening like this, small structural moves like c3 are what hold the whole setup together.
   */
  "rnbq1rk1/ppp2ppp/3bpn2/3p4/3P4/4PNB1/PPP2PPP/RN1QKB1R w KQ -|c3": { principle: 'structure', text: "Finish the London pawn triangle: a second guard for your center and a new route for your queen." },

  /*
   * Line 4 · ply 10 · after: 1.d4 Nf6 2.Bf4 g6 3.Nf3 Bg7 4.e3 O-O 5.Be2 d6
   * Opponent just played: d6
   * Book move (never name it, its piece+destination, or its squares): h3
   * Why the book plays it: h3 is prophylaxis: it takes g4 away from the opponent’s bishop and knight, and gives the king a flight square for later. It looks like a wasted tempo, which is what prophylaxis always looks like — the point is the plan it stops.
   */
  "rnbq1rk1/ppp1ppbp/3p1np1/8/3P1B2/4PN2/PPP1BPPP/RN1QK2R w KQ -|h3": { principle: 'every-move-a-job', text: "Black's last move freed their light bishop; deny it the square where it would hit your knight." },

  /*
   * Line 1 · ply 12 · after: 1.d4 d5 2.Nf3 Nf6 3.Bf4 e6 4.e3 c5 5.c3 Nc6 6.Nbd2 Bd6
   * Opponent just played: Bd6
   * Book move (never name it, its piece+destination, or its squares): Bg3
   * Why the book plays it: Bg3 keeps the bishop on the h2–b8 diagonal after ...Bd6 challenges it. Trading on d6 would hand Black the bishop pair and leave the dark squares around the king weak, so the bishop sidesteps instead.
   */
  "r1bqk2r/pp3ppp/2nbpn2/2pp4/3P1B2/2P1PN2/PP1N1PPP/R2QKB1R w KQkq -|Bg3": { principle: 'structure', text: "Black wants to trade off your best minor piece; keep it alive and still watching the same squares." },
}
