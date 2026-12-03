// Opening-specific drill clues: Italian Game (user plays white).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const italianGame: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 0 · after: (start position)
   * Opponent just played: (nothing, first move)
   * Book move (never name it, its piece+destination, or its squares): e4
   * Why the book plays it: e4 is a claim on the center that costs nothing to defend: d3 and Nf3 both support it later. It also opens both the f1 bishop and the d1 queen, which is why 1.e4 is a developing move as well as a central one.
   */
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -|e4": { principle: 'center', text: 'Start with a central pawn that frees the bishop the Italian will aim at Black\'s weak spot.' },

  /*
   * Lines 1, 2, 3, 4 · ply 2 · after: 1.e4 e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): Nf3
   * Why the book plays it: Nf3 develops toward the center and attacks e5 at the same time, so Black has to answer it. The knight goes first because its best square is never in doubt; the bishop has two or three candidate diagonals.
   */
  "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -|Nf3": { principle: 'every-move-a-job', text: 'Develop with a threat: Black\'s new center pawn has no defender yet.' },

  /*
   * Lines 1, 2, 3, 4 · ply 4 · after: 1.e4 e5 2.Nf3 Nc6
   * Opponent just played: Nc6
   * Book move (never name it, its piece+destination, or its squares): Bc4
   * Why the book plays it: Bc4 is the whole idea of the Italian: f7 is defended only by the king, so a bishop on the a2–g8 diagonal is a permanent small threat, and the same bishop covers d5. The pressure is not a threat to win anything — it is a claim on Black’s attention that White can build on for the next twenty moves.
   */
  "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -|Bc4": { principle: 'every-move-a-job', text: 'The Italian idea: aim at the square beside Black\'s king that only the king itself defends.' },

  /*
   * Line 1 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5
   * Opponent just played: Bc5
   * Book move (never name it, its piece+destination, or its squares): c3
   * Other book moves here in other lines: b4, d3
   * Why the book plays it: c3 prepares d4 as a pawn-supported break, which is the whole point of the Giuoco Pianissimo move order. Played now, c3 also takes b4 and d4 away from Black’s knight and bishop, so d4 can follow without the center being challenged first.
   */
  "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|c3": { principle: 'center', text: 'Italian plan: prepare a central pawn push that arrives with a second pawn behind it.' },

  /*
   * Line 2 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): d3
   * Why the book plays it: d3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers e4.
   */
  "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|d3": { principle: 'structure', text: 'Black\'s knight is hitting your center pawn; choose the calm, solid way to keep it.' },

  /*
   * Line 3 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5
   * Opponent just played: Bc5
   * Book move (never name it, its piece+destination, or its squares): b4
   * Other book moves here in other lines: c3, d3
   * Why the book plays it: b4 is the Evans Gambit: a pawn for two tempi and the c3/d4 center. It is a real gambit, not a trap — White gives up a pawn to play d4 and Qb3 with the bishop already on c4, and gets the pawn back only if Black defends badly.
   */
  "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|b4": { principle: 'every-move-a-job', text: 'Gambit thinking: a wing pawn is worth giving if it buys time against Black\'s bishop.' },

  /*
   * Line 4 · ply 6 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5
   * Opponent just played: Bc5
   * Book move (never name it, its piece+destination, or its squares): d3
   * Other book moves here in other lines: c3, b4
   * Why the book plays it: d3 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers e4.
   */
  "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -|d3": { principle: 'structure', text: 'Slow Italian: give your center pawn a pawn defender and open a path for your other bishop.' },

  /*
   * Line 1 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): d3
   * Why the book plays it: d3 is the quiet Italian: it defends e4, keeps the center closed until the king is safe, and meets ...d5 with exd5. The cost is that the c1 bishop has less room, which is why Bf4/Be3 comes later.
   */
  "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R w KQkq -|d3": { principle: 'every-move-a-job', text: 'Black\'s knight attacks your center pawn; support it and save the big central push for later.' },

  /*
   * Line 2 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 Be7
   * Opponent just played: Be7
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "r1bqk2r/ppppbppp/2n2n2/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: 'Your king still sits in the middle and a rook in the corner; improve both in one go.' },

  /*
   * Line 3 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4
   * Opponent just played: Bxb4
   * Book move (never name it, its piece+destination, or its squares): c3
   * Why the book plays it: c3 supports d4 so the center comes with a pawn behind it, and in the Evans Gambit it also hits the bishop on b4 — the same move both builds the center and wins the tempo the gambit paid for.
   */
  "r1bqk1nr/pppp1ppp/2n5/4p3/1bB1P3/5N2/P1PP1PPP/RNBQK2R w KQkq -|c3": { principle: 'every-move-a-job', text: 'Collect the gambit\'s payment: gain time on the greedy bishop while preparing the center.' },

  /*
   * Line 4 · ply 8 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6
   * Opponent just played: Nf6
   * Book move (never name it, its piece+destination, or its squares): c3
   * Why the book plays it: c3 supports d4 so the center comes with a pawn behind it, and in the Evans Gambit it also hits the bishop on b4 — the same move both builds the center and wins the tempo the gambit paid for.
   */
  "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq -|c3": { principle: 'center', text: 'Black\'s knight eyes a central outpost on your side; take it away and prepare a supported push.' },

  /*
   * Lines 1, 4 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d3 d6
   * Opponent just played: d6
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: Castling now, before d4, is the point of the whole move order: the center opens on White’s terms, with the king already tucked away and the rook ready to join the game on e1.
   */
  "r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R w KQkq -|O-O": { principle: 'connect-rooks', text: 'Before you open the center, move your king to safety and bring a rook toward the middle.' },

  /*
   * Line 2 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 Be7 5.O-O O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Re1
   * Why the book plays it: Re1 backs the e4 pawn with a piece so it can eventually move or be traded, and it puts the rook on the file that opens first. It is also the move that makes d4 safe, because e4 no longer hangs when the d-pawn advances.
   */
  "r1bq1rk1/ppppbppp/2n2n2/4p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 w - -|Re1": { principle: 'connect-rooks', text: 'Back your center pawn with a heavy piece, so the later central push won\'t leave it hanging.' },

  /*
   * Line 3 · ply 10 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Ba5
   * Opponent just played: Ba5
   * Book move (never name it, its piece+destination, or its squares): d4
   * Why the book plays it: d4 plants a pawn on d4, from where it covers c5 and e5 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "r1bqk1nr/pppp1ppp/2n5/b3p3/2B1P3/2P2N2/P2P1PPP/RNBQK2R w KQkq -|d4": { principle: 'center', text: 'The bishop has stepped aside; strike in the middle now, while you are ahead in time.' },

  /*
   * Line 4 · ply 12 · after: 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6 5.c3 d6 6.O-O O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Re1
   * Why the book plays it: Re1 puts the rook on the e-file, which connects the rooks and finishes development. Rooks belong on files that will open: on an open or half-open file a rook is worth far more than one still sitting in the corner. It now covers e4.
   */
  "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - -|Re1": { principle: 'connect-rooks', text: 'Last setup move before the break: add a heavy-piece defender to your center pawn.' },
}
