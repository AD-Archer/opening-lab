// Opening-specific drill clues: Scotch Game (user plays white).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const scotchGame: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 0 · after: (start position)
   * Opponent just played: (nothing, first move)
   * Book move (never name it, its piece+destination, or its squares): e4
   * Why the book plays it: e4 plants a pawn on e4, from where it covers d5 and f5 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|e4": { principle: 'center', text: "Claim the middle with a pawn that also opens lines for your queen and the bishop beside your king." },

  /*
   * Lines 1, 2, 3, 4 · ply 2 · after: 1.e4 e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -|Nf3": { principle: 'every-move-a-job', text: 'Develop toward the center and attack Black\'s pawn, which nothing defends yet.' },

  /*
   * Lines 1, 2, 3, 4 · ply 4 · after: 1.e4 e5 2.Nf3 Nc6
   * Opponent just played: Nc6
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 challenges e5 immediately, which is the entire Scotch. White is trading the tension away on move three to get an open position while his pieces are better placed than Black’s — the exchange is the plan, not a means to it.
   */
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -|d4": { principle: 'center', text: 'Scotch idea: challenge Black\'s center pawn right away and force the position open.' },

  /*
   * Lines 1, 2, 3, 4 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4
   * Opponent just played: exd4
   * Book move (never name it, its piece+destination, or its squares): Nxd4
   * Why the book plays it: Recapturing with the knight puts a strong piece on d4 and clears the d-file for the queen. Taking with the queen would keep the file but make the queen a target, and the knight on d4 is exactly the piece Black now has to spend moves attacking.
   */
  "r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq -|Nxd4": { principle: 'every-move-a-job', text: 'Win the pawn back, but count first: Black\'s knight already guards the square you retake on.' },

  /*
   * Line 1 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Bc5
   * Opponent just played: Bc5
   * Book move (never name it, its piece+destination, or its squares): Be3
   * Why the book plays it: Be3 challenges the bishop on c5 and prepares c3 and Qd2, the standard Scotch setup that supports the d4 knight. It also keeps the c1 bishop outside the pawn chain instead of burying it behind e4.
   */
  "r1bqk1nr/pppp1ppp/2n5/2b5/3NP3/8/PPP2PPP/RNBQKB1R w KQkq -|Be3": { principle: 'every-move-a-job', text: 'Black\'s bishop targets your central knight; defend it while developing and facing that bishop.' },

  /*
   * Line 2 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Nxc6
   * Other book moves here in other lines: Nc3
   * Why the book plays it: Trading on c6 is a structural decision: White gives up the strong d4 knight to give Black doubled c-pawns. It only pays if the resulting e5 push and the bishop pair are worth more than the knight, which is the Mieses Variation bet.
   */
  "r1bqkb1r/pppp1ppp/2n2n2/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq -|Nxc6": { principle: 'structure', text: 'Mieses idea: trade into a structure where Black\'s pawns end up doubled on one file.' },

  /*
   * Lines 3, 4 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Nc3
   * Other book moves here in other lines: Nxc6
   * Why the book plays it: Nc3 develops the second knight and covers d5 and b5, which is what lets White meet ...Bb4 without losing the center. It completes the minor-piece development before the position opens.
   */
  "r1bqkb1r/pppp1ppp/2n2n2/8/3NP3/8/PPP2PPP/RNBQKB1R w KQkq -|Nc3": { principle: 'knights-before-bishops', text: 'Black\'s knight attacks your center pawn; defend it by bringing out a fresh piece.' },

  /*
   * Line 1 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Bc5 5.Be3 Qf6
   * Opponent just played: Qf6
   * Book move (never name it, its piece+destination, or its squares): c3
   * Why the book plays it: c3 supports the d4 knight and takes d4 away from Black’s pieces, so the knight cannot be driven off by ...Nc6 or ...Qf6 with tempo.
   */
  "r1b1k1nr/pppp1ppp/2n2q2/2b5/3NP3/4B3/PPP2PPP/RN1QKB1R w KQkq -|c3": { principle: 'every-move-a-job', text: 'Three black pieces now hit your central knight; give it a defender that cannot be chased off.' },

  /*
   * Line 2 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 5.Nxc6 bxc6
   * Opponent just played: bxc6
   * Book move (never name it, its piece+destination, or its squares): e5
   * Why the book plays it: e5 gains space and kicks the f6 knight, which is the compensation White took on c6. It is only good while the pawn can be defended — the moment it becomes a target, the Scottish structure turns against White.
   */
  "r1bqkb1r/p1pp1ppp/2p2n2/8/4P3/8/PPP2PPP/RNBQKB1R w KQkq -|e5": { principle: 'center', text: 'Black\'s pawns are doubled; now gain space with tempo by chasing the knight from its post.' },

  /*
   * Line 3 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 5.Nc3 Bb4
   * Opponent just played: Bb4
   * Book move (never name it, its piece+destination, or its squares): Nxc6
   * Other book moves here in other lines: Bd3
   * Why the book plays it: Nxc6 takes the knight on c6 with a knight that had already moved. A capture is the standard justification for moving the same piece twice, because material changes hands immediately — and whichever piece recaptures decides the structure that follows. It now covers a5, a7 and b8.
   */
  "r1bqk2r/pppp1ppp/2n2n2/8/1b1NP3/2N5/PPP2PPP/R1BQKB1R w KQkq -|Nxc6": { principle: 'structure', text: 'Black\'s bishop pins your knight; first change the structure by giving Black doubled pawns.' },

  /*
   * Line 4 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 5.Nc3 Bb4
   * Opponent just played: Bb4
   * Book move (never name it, its piece+destination, or its squares): Bd3
   * Other book moves here in other lines: Nxc6
   * Why the book plays it: Bd3 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers a6, b5 and e4.
   */
  "r1bqk2r/pppp1ppp/2n2n2/8/1b1NP3/2N5/PPP2PPP/R1BQKB1R w KQkq -|Bd3": { principle: 'every-move-a-job', text: 'The pin leaves your center pawn short of a real defender; protect it with a developing move.' },

  /*
   * Line 1 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Bc5 5.Be3 Qf6 6.c3 Nge7
   * Opponent just played: Nge7
   * Book move (never name it, its piece+destination, or its squares): Nc2
   * Why the book plays it: Nc2 retreats the knight to a square where it still covers e3 and d4 but is no longer a target. Retreating a developed piece is a concession, made here because the knight had run out of good squares in the center.
   */
  "r1b1k2r/ppppnppp/2n2q2/2b5/3NP3/2P1B3/PP3PPP/RN1QKB1R w KQkq -|Nc2": { principle: 'every-move-a-job', text: 'Your knight keeps drawing fire; give it a calmer post that also watches your bishop.' },

  /*
   * Line 2 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 5.Nxc6 bxc6 6.e5 Qe7
   * Opponent just played: Qe7
   * Book move (never name it, its piece+destination, or its squares): Qe2
   * Why the book plays it: Qe2 repositions the queen. By this point the minor pieces are out, so the queen can go where it is needed: a file that will open, a diagonal that hits something, or a square that supports a break. It now covers a6, b5 and e4.
   */
  "r1b1kb1r/p1ppqppp/2p2n2/4P3/8/8/PPP2PPP/RNBQKB1R w KQkq -|Qe2": { principle: 'every-move-a-job', text: 'Black\'s queen pins your advanced pawn to your king; break the pin and defend the pawn at once.' },

  /*
   * Line 3 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 5.Nc3 Bb4 6.Nxc6 bxc6
   * Opponent just played: bxc6
   * Book move (never name it, its piece+destination, or its squares): Bd3
   * Why the book plays it: Bd3 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers a6, b5 and e4.
   */
  "r1bqk2r/p1pp1ppp/2p2n2/8/1b2P3/2N5/PPP2PPP/R1BQKB1R w KQkq -|Bd3": { principle: 'every-move-a-job', text: 'Your center pawn is still attacked and its knight guard is pinned; cover it while developing.' },

  /*
   * Line 4 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 5.Nc3 Bb4 6.Bd3 d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): exd5
   * Why the book plays it: exd5 settles the central tension by taking on d5. Whoever captures first chooses the structure: one file half-opens and a pawn arrives on d5, so the trade is a decision about the rest of the game rather than a gain of material.
   */
  "r1bqk2r/ppp2ppp/2n2n2/3p4/1b1NP3/2NB4/PPP2PPP/R1BQK2R w KQkq -|exd5": { principle: 'structure', text: "Your center pawn is attacked twice and the pinned knight can't help; trade it off at once." },
}
