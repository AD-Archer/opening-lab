// Opening-specific drill clues: English Opening (user plays white).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const englishOpening: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 0 · after: (start position)
   * Opponent just played: (nothing, first move)
   * Book move (never name it, its piece+destination, or its squares): c4
   * Why the book plays it: c4 controls d5 from the side, which takes the most natural central break away from Black before a pawn commits. d4 and e4 are still available, so White chooses the pawn structure later instead of now.
   */
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|c4": { principle: 'center', text: "Claim a central square with a flank pawn, keeping both central pawns home for now." },

  /*
   * Line 1 · ply 2 · after: 1.c4 e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): Nc3
   * Why the book plays it: Nc3 supports e4 and b5, the two pushes the English is built around. The knight goes first because it commits White to nothing and keeps the bishop’s diagonal open.
   */
  "rnbqkbnr/pppp1ppp/8/4p3/2P5/8/PP1PPPPP/RNBQKBNR w KQkq -|Nc3": { principle: 'knights-before-bishops', text: "Reversed Sicilian: add a second guard to the central square your flank pawn already watches." },

  /*
   * Line 2 · ply 2 · after: 1.c4 c5
   * Opponent just played: c5
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkbnr/pp1ppppp/8/2p5/2P5/8/PP1PPPPP/RNBQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Their flank pawn watches a central square on your side; cover it with a developing move." },

  /*
   * Line 3 · ply 2 · after: 1.c4 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Nc3
   * Why the book plays it: Nc3 supports e4 and b5, the two pushes the English is built around. The knight goes first because it commits White to nothing and keeps the bishop’s diagonal open.
   */
  "rnbqkb1r/pppppppp/5n2/8/2P5/8/PP1PPPPP/RNBQKBNR w KQkq -|Nc3": { principle: 'knights-before-bishops', text: "Their knight eyes both central light squares; contest them with a developing move." },

  /*
   * Line 4 · ply 2 · after: 1.c4 e6
   * Opponent just played: e6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkbnr/pppp1ppp/4p3/8/2P5/8/PP1PPPPP/RNBQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Black's last move freed a bishop that would hit a queenside knight; develop on the kingside first." },

  /*
   * Line 1 · ply 4 · after: 1.c4 e5 2.Nc3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkb1r/pppp1ppp/5n2/4p3/2P5/2N5/PP1PPPPP/R1BQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Their advanced center pawn has no defender yet; develop with a threat against it." },

  /*
   * Line 2 · ply 4 · after: 1.c4 c5 2.Nf3 Nc6
   * Opponent just played: Nc6
   * Book move (never name it, its piece+destination, or its squares): g3
   * Why the book plays it: g3 prepares the fianchetto. A bishop on g2 fights for the center from a distance — it hits d5, b7 and the whole queenside — and it cannot be dislodged by a pawn, which is why the English reaches for it almost every game.
   */
  "r1bqkbnr/pp1ppppp/2n5/2p5/2P5/5N2/PP1PPPPP/RNBQKB1R w KQkq -|g3": { principle: 'center', text: "Black's knight eyes the dark central squares; prepare to fight for the light ones from long range." },

  /*
   * Line 3 · ply 4 · after: 1.c4 Nf6 2.Nc3 g6
   * Opponent just played: g6
   * Book move (never name it, its piece+destination, or its squares): e4
   * Why the book plays it: e4 turns the English into a King’s Indian with colors reversed: a broad center supported by pieces. It is a commitment, and Black’s answer is always the same — ...d6 followed by ...e5.
   */
  "rnbqkb1r/pppppp1p/5np1/8/2P5/2N5/PP1PPPPP/R1BQKBNR w KQkq -|e4": { principle: 'center', text: "Black is going for a kingside fianchetto; grab the middle with a broad pawn center." },

  /*
   * Line 4 · ply 4 · after: 1.c4 e6 2.Nf3 d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): g3
   * Why the book plays it: g3 prepares the fianchetto. A bishop on g2 fights for the center from a distance — it hits d5, b7 and the whole queenside — and it cannot be dislodged by a pawn, which is why the English reaches for it almost every game.
   */
  "rnbqkbnr/ppp2ppp/4p3/3p4/2P5/5N2/PP1PPPPP/RNBQKB1R w KQkq -|g3": { principle: 'center', text: "Black's new center pawn stands on a light square; prepare a long diagonal that bears on it." },

  /*
   * Line 1 · ply 6 · after: 1.c4 e5 2.Nc3 Nf6 3.Nf3 Nc6
   * Opponent just played: Nc6
   * Book move (never name it, its piece+destination, or its squares): g3
   * Why the book plays it: g3 prepares the fianchetto, so the bishop can go to g2 and fight for the center from the long diagonal. A fianchettoed bishop cannot be attacked by pawns, which is why the pawn move is worth a tempo here.
   */
  "r1bqkb1r/pppp1ppp/2n2n2/4p3/2P5/2N2N2/PP1PPPPP/R1BQKB1R w KQkq -|g3": { principle: 'center', text: "All four knights are out; prepare a long-range post aimed at the light central square." },

  /*
   * Line 2 · ply 6 · after: 1.c4 c5 2.Nf3 Nc6 3.g3 g6
   * Opponent just played: g6
   * Book move (never name it, its piece+destination, or its squares): Bg2
   * Why the book plays it: Bg2 is the point of the setup: the long diagonal is worth more than any single central square because it cannot be blocked without weakening something. From g2 the bishop supports e4 and d5 simultaneously.
   */
  "r1bqkbnr/pp1ppp1p/2n3p1/2p5/2P5/5NP1/PP1PPP1P/RNBQKB1R w KQkq -|Bg2": { principle: 'center', text: "Black mirrored you; finish the job your last pawn move started on the long diagonal." },

  /*
   * Line 3 · ply 6 · after: 1.c4 Nf6 2.Nc3 g6 3.e4 d6
   * Opponent just played: d6
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 puts the knight on f3, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d4, e5 and g5.
   */
  "rnbqkb1r/ppp1pp1p/3p1np1/8/2P1P3/2N5/PP1P1PPP/R1BQKBNR w KQkq -|Nf3": { principle: 'knights-before-bishops', text: "Black is preparing to hit your center with a pawn; develop a piece that covers that square." },

  /*
   * Line 4 · ply 6 · after: 1.c4 e6 2.Nf3 d5 3.g3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): Bg2
   * Why the book plays it: Bg2 is the point of the setup: the long diagonal is worth more than any single central square because it cannot be blocked without weakening something. From g2 the bishop supports e4 and d5 simultaneously.
   */
  "rnbqkb1r/ppp2ppp/4pn2/3p4/2P5/5NP1/PP1PPP1P/RNBQKB1R w KQkq -|Bg2": { principle: 'center', text: "Complete the setup your last pawn move began; the long diagonal will bear on their center." },

  /*
   * Line 1 · ply 8 · after: 1.c4 e5 2.Nc3 Nf6 3.Nf3 Nc6 4.g3 d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): cxd5
   * Why the book plays it: Trading on d5 opens the long diagonal for the g2 bishop, which is the reason White provoked the tension in the first place. The pawn trade is not about material; it is about clearing the highway.
   */
  "r1bqkb1r/ppp2ppp/2n2n2/3pp3/2P5/2N2NP1/PP1PPP1P/R1BQKB1R w KQkq -|cxd5": { principle: 'center', text: "Their pawn hits yours; trade it so the recapturing piece lands where your knight and diagonal aim." },

  /*
   * Line 2 · ply 8 · after: 1.c4 c5 2.Nf3 Nc6 3.g3 g6 4.Bg2 Bg7
   * Opponent just played: Bg7
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 claims the center now that the pieces can support it — in the fianchetto lines the g2 bishop covers the squares around it, and in the e4 lines the knight on f3 does. The English waits for exactly this moment: the pawn structure is chosen after Black has committed his.
   */
  "r1bqk1nr/pp1pppbp/2n3p1/2p5/2P5/5NP1/PP1PPPBP/RNBQK2R w KQkq -|d4": { principle: 'center', text: "Both sides have finished the fianchetto; now challenge for the center with a pawn." },

  /*
   * Line 3 · ply 8 · after: 1.c4 Nf6 2.Nc3 g6 3.e4 d6 4.Nf3 Bg7
   * Opponent just played: Bg7
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 claims the center now that the pieces can support it — in the fianchetto lines the g2 bishop covers the squares around it, and in the e4 lines the knight on f3 does. The English waits for exactly this moment: the pawn structure is chosen after Black has committed his.
   */
  "rnbqk2r/ppp1ppbp/3p1np1/8/2P1P3/2N2N2/PP1P1PPP/R1BQKB1R w KQkq -|d4": { principle: 'center', text: "Your pieces now support it; complete the big pawn center before Black strikes at it." },

  /*
   * Line 4 · ply 8 · after: 1.c4 e6 2.Nf3 d5 3.g3 Nf6 4.Bg2 Be7
   * Opponent just played: Be7
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rnbqk2r/ppp1bppp/4pn2/3p4/2P5/5NP1/PP1PPPBP/RNBQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: "Your setup is ready; tuck the king away and free a rook before choosing a central push." },

  /*
   * Line 1 · ply 10 · after: 1.c4 e5 2.Nc3 Nf6 3.Nf3 Nc6 4.g3 d5 5.cxd5 Nxd5
   * Opponent just played: Nxd5
   * Book move (never name it, its piece+destination, or its squares): Bg2
   * Why the book plays it: Bg2 fianchettoes: the bishop controls the long diagonal from a distance, which fights for the center without occupying it. It is also the safest square on the board for a bishop, because no pawn can ever attack it there.
   */
  "r1bqkb1r/ppp2ppp/2n5/3np3/8/2N2NP1/PP1PPP1P/R1BQKB1R w KQkq -|Bg2": { principle: 'center', text: "Their knight stands on the long diagonal you prepared; line up a piece on it behind your own knight." },

  /*
   * Line 2 · ply 10 · after: 1.c4 c5 2.Nf3 Nc6 3.g3 g6 4.Bg2 Bg7 5.d4 cxd4
   * Opponent just played: cxd4
   * Book move (never name it, its piece+destination, or its squares): Nxd4
   * Why the book plays it: Recapturing on d4 with the knight centralises it and keeps the pawn structure intact. Recapturing with a pawn would have given Black an easy target on the half-open c-file.
   */
  "r1bqk1nr/pp1pppbp/2n3p1/8/2Pp4/5NP1/PP2PPBP/RNBQK2R w KQkq -|Nxd4": { principle: 'center', text: "Take back with the piece that lands centralized, not the one that becomes a target." },

  /*
   * Line 3 · ply 10 · after: 1.c4 Nf6 2.Nc3 g6 3.e4 d6 4.Nf3 Bg7 5.d4 O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Be2
   * Why the book plays it: Be2 develops the bishop to a modest but safe square: it is not exposed to pawns, it keeps the option of Bd3 or Bf3 later, and it does not commit the bishop before Black shows what the center will look like. In these King’s Indian–style positions the light-squared bishop often waits for black’s ...e5 before choosing a diagonal.
   */
  "rnbq1rk1/ppp1ppbp/3p1np1/8/2PPP3/2N2N2/PP3PPP/R1BQKB1R w KQ -|Be2": { principle: 'every-move-a-job', text: "Black's king is safe; clear your kingside without blocking your queen's guard of the center pawn." },

  /*
   * Line 4 · ply 10 · after: 1.c4 e6 2.Nf3 d5 3.g3 Nf6 4.Bg2 Be7 5.O-O O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 plants a pawn on d4, from where it covers c5 and e5 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "rnbq1rk1/ppp1bppp/4pn2/3p4/2P5/5NP1/PP1PPPBP/RNBQ1RK1 w - -|d4": { principle: 'center', text: "Both kings are safe; stake your claim in the middle with the pawn you held back." },

  /*
   * Line 1 · ply 12 · after: 1.c4 e5 2.Nc3 Nf6 3.Nf3 Nc6 4.g3 d5 5.cxd5 Nxd5 6.Bg2 Nb6
   * Opponent just played: Nb6
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "r1bqkb1r/ppp2ppp/1nn5/4p3/8/2N2NP1/PP1PPPBP/R1BQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: "Their knight has retreated; get your king out of the middle and your rooks into play." },

  /*
   * Line 2 · ply 12 · after: 1.c4 c5 2.Nf3 Nc6 3.g3 g6 4.Bg2 Bg7 5.d4 cxd4 6.Nxd4 Nxd4
   * Opponent just played: Nxd4
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "r1bqk1nr/pp1pppbp/6p1/8/2Pn4/6P1/PP2PPBP/RNBQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: "Their knight is guarded along the long diagonal, so taking it costs your queen; get your king safe." },

  /*
   * Line 3 · ply 12 · after: 1.c4 Nf6 2.Nc3 g6 3.e4 d6 4.Nf3 Bg7 5.d4 O-O 6.Be2 e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rnbq1rk1/ppp2pbp/3p1np1/4p3/2PPP3/2N2N2/PP2BPPP/R1BQK2R w KQ -|O-O": { principle: 'connect-rooks', text: "Black struck at your center; get your king to safety and a rook ready for the files that open." },

  /*
   * Line 4 · ply 12 · after: 1.c4 e6 2.Nf3 d5 3.g3 Nf6 4.Bg2 Be7 5.O-O O-O 6.d4 dxc4
   * Opponent just played: dxc4
   * Book move (never name it, its piece+destination, or its squares): Qc2
   * Why the book plays it: Qc2 repositions the queen. By this point the minor pieces are out, so the queen can go where it is needed: a file that will open, a diagonal that hits something, or a square that supports a break. It now covers e4, f5 and g6.
   */
  "rnbq1rk1/ppp1bppp/4pn2/8/2pP4/5NP1/PP2PPBP/RNBQ1RK1 w - -|Qc2": { principle: 'every-move-a-job', text: "Black grabbed your flank pawn; win it back with a move that also backs a future central push." },
}
