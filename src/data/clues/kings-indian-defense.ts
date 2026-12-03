// Opening-specific drill clues: King's Indian Defense (user plays black).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const kingsIndianDefense: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 1 · after: 1.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -|Nf6": { principle: 'center', text: 'White wants a second pawn in the middle soon; make that push harder while you develop.' },

  /*
   * Lines 1, 2, 3, 4 · ply 3 · after: 1.d4 Nf6 2.c4
   * Opponent just played: c4
   * Book move (never name it, its piece+destination, or its squares): g6
   * Why the book plays it: ...g6 prepares the fianchetto before a single center pawn moves. The bishop on g7 is the piece that makes ...e5 possible, so it goes up before the center is defined.
   */
  "rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -|g6": { principle: 'center', text: 'King’s Indian plan: leave your center pawns home for now and prepare a long-range post.' },

  /*
   * Lines 1, 2, 4 · ply 5 · after: 1.d4 Nf6 2.c4 g6 3.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): Bg7
   * Why the book plays it: Bg7 puts the bishop on the long diagonal where it supports ...e5 and ...c5 from a distance. A fianchettoed bishop cannot be attacked by pawns, which is why it is the ideal piece for letting White build a big center.
   */
  "rnbqkb1r/pppppp1p/5np1/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq -|Bg7": { principle: 'center', text: 'Finish what your last pawn move started: aim at White’s center along the long diagonal.' },

  /*
   * Line 3 · ply 5 · after: 1.d4 Nf6 2.c4 g6 3.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Bg7
   * Why the book plays it: Bg7 puts the bishop on the long diagonal where it supports ...e5 and ...c5 from a distance. A fianchettoed bishop cannot be attacked by pawns, which is why it is the ideal piece for letting White build a big center.
   */
  "rnbqkb1r/pppppp1p/5np1/8/2PP4/5N2/PP2PPPP/RNBQKB1R b KQkq -|Bg7": { principle: 'center', text: 'Put the long diagonal to work; it will back every later strike at White’s center.' },

  /*
   * Lines 1, 2, 4 · ply 7 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4
   * Opponent just played: e4
   * Book move (never name it, its piece+destination, or its squares): d6
   * Why the book plays it: d6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers e5.
   */
  "rnbqk2r/ppppppbp/5np1/8/2PPP3/2N5/PP3PPP/R1BQKBNR b KQkq -|d6": { principle: 'center', text: 'White threatens to push a center pawn and kick your knight; stop that and prepare a strike.' },

  /*
   * Line 3 · ply 7 · after: 1.d4 Nf6 2.c4 g6 3.Nf3 Bg7 4.g3
   * Opponent just played: g3
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rnbqk2r/ppppppbp/5np1/8/2PP4/5NP1/PP2PP1P/RNBQKB1R b KQkq -|O-O": { principle: 'connect-rooks', text: 'Your fianchetto is built and nothing is fixed yet; get the king behind it now.' },

  /*
   * Line 1 · ply 9 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: Castling early is essential here: Black is about to open the center with ...e5, and the king must be off the e-file before that happens. In the King’s Indian the king is safe on g8 and the rook belongs on the f-file.
   */
  "rnbqk2r/ppp1ppbp/3p1np1/8/2PPP3/2N2N2/PP3PPP/R1BQKB1R b KQkq -|O-O": { principle: 'connect-rooks', text: 'Your center strike is coming soon; get the king out of the middle before lines open there.' },

  /*
   * Line 2 · ply 9 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f3
   * Opponent just played: f3
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: Castling early is essential here: Black is about to open the center with ...e5, and the king must be off the e-file before that happens. In the King’s Indian the king is safe on g8 and the rook belongs on the f-file.
   */
  "rnbqk2r/ppp1ppbp/3p1np1/8/2PPP3/2N2P2/PP4PP/R1BQKBNR b KQkq -|O-O": { principle: 'connect-rooks', text: 'White spent a move on a pawn, not a piece; get your king out of the middle before any break.' },

  /*
   * Line 3 · ply 9 · after: 1.d4 Nf6 2.c4 g6 3.Nf3 Bg7 4.g3 O-O 5.Bg2
   * Opponent just played: Bg2
   * Book move (never name it, its piece+destination, or its squares): d6
   * Why the book plays it: d6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers e5.
   */
  "rnbq1rk1/ppppppbp/5np1/8/2PP4/5NP1/PP2PPBP/RNBQK2R b KQ -|d6": { principle: 'center', text: 'With your king safe, prepare the central break by covering the square it will land on.' },

  /*
   * Line 4 · ply 9 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.h3
   * Opponent just played: h3
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: Castling early is essential here: Black is about to open the center with ...e5, and the king must be off the e-file before that happens. In the King’s Indian the king is safe on g8 and the rook belongs on the f-file.
   */
  "rnbqk2r/ppp1ppbp/3p1np1/8/2PPP3/2N4P/PP3PP1/R1BQKBNR b KQkq -|O-O": { principle: 'connect-rooks', text: 'Before you hit back at White’s center, the king must leave the middle where lines will open.' },

  /*
   * Line 1 · ply 11 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2
   * Opponent just played: Be2
   * Book move (never name it, its piece+destination, or its squares): e5
   * Why the book plays it: ...e5 strikes at the center as soon as the bishop on g7 is protected. This is the King’s Indian’s whole argument: the big white center is a target, and the moment of attack is chosen by Black.
   */
  "rnbq1rk1/ppp1ppbp/3p1np1/8/2PPP3/2N2N2/PP2BPPP/R1BQK2R b KQ -|e5": { principle: 'center', text: 'Everything is in place; make the central strike your small pawn step was played to support.' },

  /*
   * Line 2 · ply 11 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f3 O-O 6.Be3
   * Opponent just played: Be3
   * Book move (never name it, its piece+destination, or its squares): e5
   * Why the book plays it: ...e5 strikes at the center as soon as the bishop on g7 is protected. This is the King’s Indian’s whole argument: the big white center is a target, and the moment of attack is chosen by Black.
   */
  "rnbq1rk1/ppp1ppbp/3p1np1/8/2PPP3/2N1BP2/PP4PP/R2QKBNR b KQ -|e5": { principle: 'center', text: 'White’s pawn took its knight’s best square, so the center is thin; strike with your prepared break.' },

  /*
   * Line 3 · ply 11 · after: 1.d4 Nf6 2.c4 g6 3.Nf3 Bg7 4.g3 O-O 5.Bg2 d6 6.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Nbd7
   * Why the book plays it: Nbd7 develops a knight off the back rank. Knights are short-range pieces, so they need to start moving early; the exact square matters less than getting the piece into play before the center opens. It now covers e5.
   */
  "rnbq1rk1/ppp1ppbp/3p1np1/8/2PP4/5NP1/PP2PPBP/RNBQ1RK1 b - -|Nbd7": { principle: 'knights-before-bishops', text: 'Support the square your central break needs without blocking your queenside pawn.' },

  /*
   * Line 4 · ply 11 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.h3 O-O 6.Be3
   * Opponent just played: Be3
   * Book move (never name it, its piece+destination, or its squares): e5
   * Why the book plays it: ...e5 strikes at the center as soon as the bishop on g7 is protected. This is the King’s Indian’s whole argument: the big white center is a target, and the moment of attack is chosen by Black.
   */
  "rnbq1rk1/ppp1ppbp/3p1np1/8/2PPP3/2N1B2P/PP3PP1/R2QKBNR b KQ -|e5": { principle: 'center', text: 'White’s kingside knight is still at home, so the center is thin; hit it with the break you prepared.' },

  /*
   * Line 1 · ply 13 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2 e5 7.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: Nc6 puts the knight on c6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b4, d4 and e5.
   */
  "rnbq1rk1/ppp2pbp/3p1np1/4p3/2PPP3/2N2N2/PP2BPPP/R1BQ1RK1 b - -|Nc6": { principle: 'center', text: 'Add a piece to the fight for the pawn your center pawn attacks; make White hold, trade or advance.' },

  /*
   * Line 2 · ply 13 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f3 O-O 6.Be3 e5 7.d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): Nh5
   * Why the book plays it: ...Nh5 is the standard route in the Sämisch: the knight goes to h5 to support ...f5 and later lands on f4. It is not “developed” in the textbook sense, but it is doing the job the position needs.
   */
  "rnbq1rk1/ppp2pbp/3p1np1/3Pp3/2P1P3/2N1BP2/PP4PP/R2QKBNR b KQ -|Nh5": { principle: 'every-move-a-job', text: 'White closed the center, so your play is on the kingside; clear the way for your pawn break there.' },

  /*
   * Line 3 · ply 13 · after: 1.d4 Nf6 2.c4 g6 3.Nf3 Bg7 4.g3 O-O 5.Bg2 d6 6.O-O Nbd7 7.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): e5
   * Why the book plays it: e5 plants a pawn on e5, from where it covers d4 and f4 and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.
   */
  "r1bq1rk1/pppnppbp/3p1np1/8/2PP4/2N2NP1/PP2PPBP/R1BQ1RK1 b - -|e5": { principle: 'center', text: 'The support is in place; challenge White’s center before White’s other center pawn arrives.' },

  /*
   * Line 4 · ply 13 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.h3 O-O 6.Be3 e5 7.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: Nc6 puts the knight on c6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b4, d4 and e5.
   */
  "rnbq1rk1/ppp2pbp/3p1np1/4p3/2PPP3/2N1BN1P/PP3PP1/R2QKB1R b KQ -|Nc6": { principle: 'center', text: 'Add pressure to the pawn your center pawn already attacks, so White must resolve the tension.' },

  /*
   * Line 1 · ply 15 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.Nf3 O-O 6.Be2 e5 7.O-O Nc6 8.d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): Ne7
   * Why the book plays it: ...Ne7 clears the way for ...f5 and reroutes the knight toward the kingside. When White plays d5, the knights have to move — the pawn chain decides where they can go.
   */
  "r1bq1rk1/ppp2pbp/2np1np1/3Pp3/2P1P3/2N2N2/PP2BPPP/R1BQ1RK1 b - -|Ne7": { principle: 'every-move-a-job', text: 'The center is closed and a piece is attacked; retreat it toward the kingside, where your attack is.' },

  /*
   * Line 2 · ply 15 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f3 O-O 6.Be3 e5 7.d5 Nh5 8.Qd2
   * Opponent just played: Qd2
   * Book move (never name it, its piece+destination, or its squares): f5
   * Why the book plays it: f5 is a central pawn move from the side: from f5 the pawn takes e4 and g4 away from the opponent’s pieces. A pawn on c4/c5 or f4/f5 fights for the center without standing on it, which is why it is harder to attack than a pawn on d4 — and it prepares to hit the pawn in front of it.
   */
  "rnbq1rk1/ppp2pbp/3p2p1/3Pp2n/2P1P3/2N1BP2/PP1Q2PP/R3KBNR b KQ -|f5": { principle: 'center', text: 'Everything is ready for the King’s Indian break; hit White’s center from the side.' },

  /*
   * Line 3 · ply 15 · after: 1.d4 Nf6 2.c4 g6 3.Nf3 Bg7 4.g3 O-O 5.Bg2 d6 6.O-O Nbd7 7.Nc3 e5 8.e4
   * Opponent just played: e4
   * Book move (never name it, its piece+destination, or its squares): c6
   * Why the book plays it: c6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "r1bq1rk1/pppn1pbp/3p1np1/4p3/2PPP3/2N2NP1/PP3PBP/R1BQ1RK1 b - -|c6": { principle: 'center', text: 'White’s center is complete; take control of the square White would like to push into.' },

  /*
   * Line 4 · ply 15 · after: 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.h3 O-O 6.Be3 e5 7.Nf3 Nc6 8.d5
   * Opponent just played: d5
   * Book move (never name it, its piece+destination, or its squares): Ne7
   * Why the book plays it: ...Ne7 clears the way for ...f5 and reroutes the knight toward the kingside. When White plays d5, the knights have to move — the pawn chain decides where they can go.
   */
  "r1bq1rk1/ppp2pbp/2np1np1/3Pp3/2P1P3/2N1BN1P/PP3PP1/R2QKB1R b KQ -|Ne7": { principle: 'every-move-a-job', text: 'Center locked, piece attacked: pick the retreat that heads toward your kingside attack.' },
}
