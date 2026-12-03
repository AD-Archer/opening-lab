// Opening-specific drill clues: Vienna Game (user plays white).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const viennaGame: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 0 · after: (start position)
   * Opponent just played: (nothing, first move)
   * Book move (never name it, its piece+destination, or its squares): e4
   * Why the book plays it: e4 plants a pawn on e4, from where it covers d5 and f5 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|e4": { principle: 'center', text: "Claim central space with a pawn that also opens a diagonal for your light-squared bishop." },

  /*
   * Lines 1, 2, 3, 4 · ply 2 · after: 1.e4 e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): Nc3
   * Why the book plays it: Nc3 is played first specifically so f4 stays available: the knight defends e4, which is what makes the coming pawn advance legal. Playing Bc4 first would commit the bishop before White has decided between the gambit and the quiet setup.
   */
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -|Nc3": { principle: 'knights-before-bishops', text: "Vienna idea: guard your center pawn without blocking the kingside pawn you may push next." },

  /*
   * Lines 1, 3 · ply 4 · after: 1.e4 e5 2.Nc3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): f4
   * Other book moves here in other lines: g3
   * Why the book plays it: f4 is the Vienna Gambit: it takes e5 away from Black and opens the f-file for the rook. It also loosens the e1–h4 diagonal, which is the price — the king has to castle before the center opens.
   */
  "rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq -|f4": { principle: 'center', text: "Gambit plan: hit Black's center pawn from the side and open a file for your kingside rook." },

  /*
   * Line 2 · ply 4 · after: 1.e4 e5 2.Nc3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): g3
   * Other book moves here in other lines: f4
   * Why the book plays it: g3 is the quiet Vienna: the bishop goes to g2 where it controls the long diagonal and supports e4 from a distance. It is the Italian structure with a knight already on c3, which is why it needs almost no theory.
   */
  "rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq -|g3": { principle: 'center', text: "Quiet Vienna: open a long diagonal so a bishop can back up your center pawn from a distance." },

  /*
   * Line 4 · ply 4 · after: 1.e4 e5 2.Nc3 Nc6
   * Opponent just played: Nc6
   * Book move (never name it, its piece+destination, or its squares): f4
   * Why the book plays it: f4 is the Vienna Gambit: it takes e5 away from Black and opens the f-file for the rook. It also loosens the e1–h4 diagonal, which is the price — the king has to castle before the center opens.
   */
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq -|f4": { principle: 'center', text: "Black's knight leaves your center alone, so strike at their center pawn and open a rook file." },

  /*
   * Line 1 · ply 6 · after: 1.e4 e5 2.Nc3 Nf6 3.f4 d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): fxe5
   * Other book moves here in other lines: exd5
   * Why the book plays it: Taking on e5 keeps the extra pawn and plants it on e5, where it cramps Black’s development. The catch is that Black recaptures on e4 with a knight, so White’s big pawn becomes the target and Black’s knight becomes the strong piece.
   */
  "rnbqkb1r/ppp2ppp/5n2/3pp3/4PP2/2N5/PPPP2PP/R1BQKBNR w KQkq -|fxe5": { principle: 'structure', text: "Black hit back in the center; capture so your pawn lands where it attacks their knight." },

  /*
   * Line 2 · ply 6 · after: 1.e4 e5 2.Nc3 Nf6 3.g3 Bc5
   * Opponent just played: Bc5
   * Book move (never name it, its piece+destination, or its squares): Bg2
   * Why the book plays it: Bg2 puts the bishop on the long diagonal, where it defends e4, watches b7, and cannot be attacked by a pawn. Fianchettoing is the cheapest way to fight for the center without occupying it.
   */
  "rnbqk2r/pppp1ppp/5n2/2b1p3/4P3/2N3P1/PPPP1P1P/R1BQKBNR w KQkq -|Bg2": { principle: 'center', text: "Finish what your last pawn move started, so your center pawn gets long-range backup." },

  /*
   * Line 3 · ply 6 · after: 1.e4 e5 2.Nc3 Nf6 3.f4 d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): exd5
   * Other book moves here in other lines: fxe5
   * Why the book plays it: exd5 settles the central tension by taking on d5. Whoever captures first chooses the structure: one file half-opens and a pawn arrives on d5, so the trade is a decision about the rest of the game rather than a gain of material.
   */
  "rnbqkb1r/ppp2ppp/5n2/3pp3/4PP2/2N5/PPPP2PP/R1BQKBNR w KQkq -|exd5": { principle: 'structure', text: "Black's pawn just challenged yours; remove it rather than let Black choose how the center opens." },

  /*
   * Line 4 · ply 6 · after: 1.e4 e5 2.Nc3 Nc6 3.f4 exf4
   * Opponent just played: exf4
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "r1bqkbnr/pppp1ppp/2n5/8/4Pp2/2N5/PPPP2PP/R1BQKBNR w KQkq -|Nf3": { principle: 'every-move-a-job', text: "Black took the pawn; develop so their queen cannot check down the diagonal to your king." },

  /*
   * Line 1 · ply 8 · after: 1.e4 e5 2.Nc3 Nf6 3.f4 d5 4.fxe5 Nxe4
   * Opponent just played: Nxe4
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 develops the last minor piece and puts pressure on e5 — defending White’s pawn there in the lines where the gambit keeps it, and attacking Black’s pawn in the lines where White traded it off. Either way it is the move that makes d4 possible, so the center can open while Black is still uncastled.
   */
  "rnbqkb1r/ppp2ppp/8/3pP3/4n3/2N5/PPPP2PP/R1BQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Develop so your advanced pawn is guarded and the queen check toward your king is ruled out." },

  /*
   * Line 2 · ply 8 · after: 1.e4 e5 2.Nc3 Nf6 3.g3 Bc5 4.Bg2 d6
   * Opponent just played: d6
   * Book move (never name it, its piece+destination, or its squares): d3
   * Why the book plays it: d3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers e4.
   */
  "rnbqk2r/ppp2ppp/3p1n2/2b1p3/4P3/2N3P1/PPPP1PBP/R1BQK1NR w KQkq -|d3": { principle: 'structure', text: "Quiet Vienna, Italian style: back your center pawn with another pawn and free your other bishop." },

  /*
   * Line 3 · ply 8 · after: 1.e4 e5 2.Nc3 Nf6 3.f4 d5 4.exd5 Nxd5
   * Opponent just played: Nxd5
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 develops the last minor piece and puts pressure on e5 — defending White’s pawn there in the lines where the gambit keeps it, and attacking Black’s pawn in the lines where White traded it off. Either way it is the move that makes d4 possible, so the center can open while Black is still uncastled.
   */
  "rnbqkb1r/ppp2ppp/8/3np3/5P2/2N5/PPPP2PP/R1BQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Black's center pawn has no defender; add pressure on it and cover the queen's checking diagonal." },

  /*
   * Line 4 · ply 8 · after: 1.e4 e5 2.Nc3 Nc6 3.f4 exf4 4.Nf3 g5
   * Opponent just played: g5
   * Book move (never name it, its piece+destination, or its squares): h4
   * Why the book plays it: h4 is a pawn break: from h4 it puts an enemy pawn under attack and offers the trade. A break is how a blocked position gets resolved, and whoever takes first chooses which file opens — so it is a structural decision, not just a push.
   */
  "r1bqkbnr/pppp1p1p/2n5/6p1/4Pp2/2N2N2/PPPP2PP/R1BQKB1R w KQkq -|h4": { principle: 'structure', text: "Black's extra pawn is held by the one behind it; undermine that support before it gets backup." },

  /*
   * Line 1 · ply 10 · after: 1.e4 e5 2.Nc3 Nf6 3.f4 d5 4.fxe5 Nxe4 5.Nf3 Be7
   * Opponent just played: Be7
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 opens the center while Black’s king is still on e8. That is the point of the gambit lines: White accepts a loosened kingside in exchange for the right to open the position at the moment of his choosing.
   */
  "rnbqk2r/ppp1bppp/8/3pP3/4n3/2N2N2/PPPP2PP/R1BQKB1R w KQkq -|d4": { principle: 'center', text: "Pair your advanced pawn with a second central pawn, opening lines while Black's king is still home." },

  /*
   * Line 2 · ply 10 · after: 1.e4 e5 2.Nc3 Nf6 3.g3 Bc5 4.Bg2 d6 5.d3 Nc6
   * Opponent just played: Nc6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: In the quiet version Nf3 completes the Italian-like setup: knight on f3, bishop on g2, d3 to come, and castling before anything is pushed. It is a deliberate choice not to attack.
   */
  "r1bqk2r/ppp2ppp/2np1n2/2b1p3/4P3/2NP2P1/PPP2PBP/R1BQK1NR w KQkq -|Nf3": { principle: 'every-move-a-job', text: "One piece still keeps your king from tucking in; develop it where it presses Black's center pawn." },

  /*
   * Line 3 · ply 10 · after: 1.e4 e5 2.Nc3 Nf6 3.f4 d5 4.exd5 Nxd5 5.Nf3 Nxc3
   * Opponent just played: Nxc3
   * Book move (never name it, its piece+destination, or its squares): bxc3
   * Why the book plays it: bxc3 recaptures the knight on c3, so the exchange is settled immediately rather than leaving a pawn hanging. The structure is what it is now — the question is whether the new pawn on c3 can be defended.
   */
  "rnbqkb1r/ppp2ppp/8/4p3/5P2/2n2N2/PPPP2PP/R1BQKB1R w KQkq -|bxc3": { principle: 'structure', text: "Recapture toward the center and keep the pawn in front of your queen free to advance." },

  /*
   * Line 4 · ply 10 · after: 1.e4 e5 2.Nc3 Nc6 3.f4 exf4 4.Nf3 g5 5.h4 g4
   * Opponent just played: g4
   * Book move (never name it, its piece+destination, or its squares): Ng5
   * Why the book plays it: Ng5 aims the knight at f7, which is the weakest point in Black’s camp. In this Allgaier-style position the knight is not really developed — it is a missile, and the game becomes a race between White’s pieces and Black’s defense.
   */
  "r1bqkbnr/pppp1p1p/2n5/8/4PppP/2N2N2/PPPP2P1/R1BQKB1R w KQkq -|Ng5": { principle: 'every-move-a-job', text: "A piece is under attack; instead of retreating, aim it at the weak square next to Black's king." },
}
