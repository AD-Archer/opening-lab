// Opening-specific drill clues: Ruy Lopez (user plays white).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const ruyLopez: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 0 · after: (start position)
   * Opponent just played: (nothing, first move)
   * Book move (never name it, its piece+destination, or its squares): e4
   * Why the book plays it: e4 plants a pawn on e4, from where it covers d5 and f5 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|e4": { principle: 'center', text: "Ruy Lopez first step: stake a claim to the middle and open a diagonal for your kingside bishop." },

  /*
   * Lines 1, 2, 3, 4 · ply 2 · after: 1.e4 e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Develop with a threat: the pawn Black just pushed has nothing guarding it yet." },

  /*
   * Lines 1, 2, 3, 4 · ply 4 · after: 1.e4 e5 2.Nf3 Nc6
   * Opponent just played: Nc6
   * Book move (never name it, its piece+destination, or its squares): Bb5
   * Why the book plays it: Bb5 pressures the knight that defends e5, so Black has to decide how e5 will be defended. The bishop is not threatening to win a pawn — it is asking a question whose answer determines Black’s whole setup.
   */
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -|Bb5": { principle: 'every-move-a-job', text: "Ruy Lopez idea: put pressure on the piece that guards Black's center pawn." },

  /*
   * Line 1 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6
   * Opponent just played: a6
   * Book move (never name it, its piece+destination, or its squares): Ba4
   * Why the book plays it: Retreating to a4 keeps the bishop on a diagonal from which it can drop back to b3, where it eyes f7 and stays out of reach of ...b5. Moving a piece twice is a concession, but ...a6 had to be answered somehow, and a4 keeps the option open.
   */
  "r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|Ba4": { principle: 'every-move-a-job', text: "Taking the knight now wins nothing; keep the pressure on it and the option for later." },

  /*
   * Line 2 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "r1bqkb1r/pppp1ppp/2n2n2/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: "Black hits your center pawn, but tuck the king away first: that pawn can be won back." },

  /*
   * Line 3 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 Bc5
   * Opponent just played: Bc5
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "r1bqk1nr/pppp1ppp/2n5/1Bb1p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: "Black's bishop eyes the pawn beside your king; get the king safe and a rook toward the center." },

  /*
   * Line 4 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 d6
   * Opponent just played: d6
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 is the sharp treatment: White grabs the center before Black has finished developing. The risk is that the center opens while White’s own king is still on e1.
   */
  "r1bqkbnr/ppp2ppp/2np4/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|d4": { principle: 'center', text: "Black's knight is now pinned to its king, so it guards the center poorly: challenge it." },

  /*
   * Line 1 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: Castling before the center opens is the Ruy Lopez in one move: White’s advantage is small and permanent, so there is no reason to leave the king in the middle while it is being built.
   */
  "r1bqkb1r/1ppp1ppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: "Black's knight hits your center pawn, but it can't be held for long; get your king safe first." },

  /*
   * Line 2 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.O-O Nxe4
   * Opponent just played: Nxe4
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 plants a pawn on d4, from where it covers c5 and e5 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "r1bqkb1r/pppp1ppp/2n5/1B2p3/4n3/5N2/PPPP1PPP/RNBQ1RK1 w kq -|d4": { principle: 'center', text: "Black grabbed a pawn with its king still in the middle; open the center to hit back." },

  /*
   * Line 3 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 Bc5 4.O-O Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): c3
   * Why the book plays it: c3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d4.
   */
  "r1bqk2r/pppp1ppp/2n2n2/1Bb1p3/4P3/5N2/PPPP1PPP/RNBQ1RK1 w kq -|c3": { principle: 'structure', text: "Build pawn support first, so your later central push also hits Black's active bishop." },

  /*
   * Line 4 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 d6 4.d4 Bd7
   * Opponent just played: Bd7
   * Book move (never name it, its piece+destination, or its squares): Nc3
   * Why the book plays it: Nc3 puts the knight on c3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b5, d5 and e4.
   */
  "r2qkbnr/pppb1ppp/2np4/1B2p3/3PP3/5N2/PPP2PPP/RNBQK2R w KQkq -|Nc3": { principle: 'knights-before-bishops', text: "Black just broke the pin; develop so your center pawn has a guard before a knight hits it." },

  /*
   * Line 1 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7
   * Opponent just played: Be7
   * Book move (never name it, its piece+destination, or its squares): Re1
   * Why the book plays it: Re1 defends e4 with a piece, which frees the bishop from that job and lets d4 be played without dropping the e-pawn. It also puts the rook on the file that will open first.
   */
  "r1bqk2r/1pppbppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQ1RK1 w kq -|Re1": { principle: 'every-move-a-job', text: "Give your center pawn a piece guard; that turns taking the knight into a real threat." },

  /*
   * Line 2 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.O-O Nxe4 5.d4 Nd6
   * Opponent just played: Nd6
   * Book move (never name it, its piece+destination, or its squares): Bxc6
   * Why the book plays it: Bxc6 takes the knight on c6 with a bishop that had already moved. The capture is what justifies the second move: a separate piece and a separate structure come off the board at the same moment. It now covers b5, b7 and d5.
   */
  "r1bqkb1r/pppp1ppp/2nn4/1B2p3/3P4/5N2/PPP2PPP/RNBQ1RK1 w kq -|Bxc6": { principle: 'structure', text: "Your attacked piece can damage Black's pawns on its way out, and then your pawn comes back." },

  /*
   * Line 3 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 Bc5 4.O-O Nf6 5.c3 O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 plants a pawn on d4, from where it covers c5 and e5 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "r1bq1rk1/pppp1ppp/2n2n2/1Bb1p3/4P3/2P2N2/PP1P1PPP/RNBQ1RK1 w - -|d4": { principle: 'center', text: "The support is in place: take more central space and make Black's bishop move again." },

  /*
   * Line 4 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 d6 4.d4 Bd7 5.Nc3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "r2qkb1r/pppb1ppp/2np1n2/1B2p3/3PP3/2N2N2/PPP2PPP/R1BQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: "Black is nearly developed; get your king out of the middle before the center opens." },

  /*
   * Line 1 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7 6.Re1 b5
   * Opponent just played: b5
   * Book move (never name it, its piece+destination, or its squares): Bb3
   * Why the book plays it: Bb3 is the standard retreat: the bishop keeps the a2–g8 diagonal and eyes f7, and ...b5 no longer attacks it. Two retreats look like wasted tempi, but the bishop is still on the one diagonal that matters, and a later ...Na5 has to be spent by Black to challenge it.
   */
  "r1bqk2r/2ppbppp/p1n2n2/1p2p3/B3P3/5N2/PPPP1PPP/RNBQR1K1 w kq -|Bb3": { principle: 'every-move-a-job', text: "A pawn attacks your piece; keep it aimed at the weak spot next to Black's king." },

  /*
   * Line 2 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.O-O Nxe4 5.d4 Nd6 6.Bxc6 dxc6
   * Opponent just played: dxc6
   * Book move (never name it, its piece+destination, or its squares): dxe5
   * Why the book plays it: Taking on e5 restores the material and leaves Black with doubled c-pawns after ...dxc6, while White keeps the extra central pawn. That structural edge — not a quick tactic — is what the Open Ruy is played for.
   */
  "r1bqkb1r/ppp2ppp/2pn4/4p3/3P4/5N2/PPP2PPP/RNBQ1RK1 w kq -|dxe5": { principle: 'structure', text: "Win back your pawn with a hit on Black's knight; the doubled pawns are your lasting edge." },

  /*
   * Line 3 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 Bc5 4.O-O Nf6 5.c3 O-O 6.d4 Bb6
   * Opponent just played: Bb6
   * Book move (never name it, its piece+destination, or its squares): Re1
   * Why the book plays it: Re1 puts the rook on the e-file, which connects the rooks and finishes development. Rooks belong on files that will open: on an open or half-open file a rook is worth far more than one still sitting in the corner. It now covers e4.
   */
  "r1bq1rk1/pppp1ppp/1bn2n2/1B2p3/3PP3/2P2N2/PP3PPP/RNBQ1RK1 w - -|Re1": { principle: 'every-move-a-job', text: "Black's knight eyes your unguarded center pawn; give it a piece's backing." },

  /*
   * Line 4 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 d6 4.d4 Bd7 5.Nc3 Nf6 6.O-O Be7
   * Opponent just played: Be7
   * Book move (never name it, its piece+destination, or its squares): Re1
   * Why the book plays it: Re1 puts the rook on the e-file, which connects the rooks and finishes development. Rooks belong on files that will open: on an open or half-open file a rook is worth far more than one still sitting in the corner. It now covers e4.
   */
  "r2qk2r/pppbbppp/2np1n2/1B2p3/3PP3/2N2N2/PPP2PPP/R1BQ1RK1 w kq -|Re1": { principle: 'every-move-a-job', text: "Add a second guard to your center pawn that also sits on the file facing Black's uncastled king." },

  /*
   * Line 1 · ply 14 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7 6.Re1 b5 7.Bb3 d6
   * Opponent just played: d6
   * Book move (never name it, its piece+destination, or its squares): c3
   * Why the book plays it: c3 prepares d4 as a supported break and takes d4 away from Black’s knight. Without c3, d4 would leave the e4 pawn hanging after ...exd4.
   */
  "r1bqk2r/2p1bppp/p1np1n2/1p2p3/4P3/1B3N2/PPPP1PPP/RNBQR1K1 w kq -|c3": { principle: 'structure', text: "Prepare a central push backed by a pawn, and keep a retreat ready for your bishop." },

  /*
   * Line 1 · ply 16 · after: 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7 6.Re1 b5 7.Bb3 d6 8.c3 O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): h3
   * Why the book plays it: h3 is prophylaxis: it takes g4 away from the opponent’s bishop and knight, and gives the king a flight square for later. It looks like a wasted tempo, which is what prophylaxis always looks like — the point is the plan it stops.
   */
  "r1bq1rk1/2p1bppp/p1np1n2/1p2p3/4P3/1BP2N2/PP1P1PPP/RNBQR1K1 w - -|h3": { principle: 'every-move-a-job', text: "Before pushing in the center, stop Black's bishop from pinning your knight to your queen." },
}
