// Opening-specific drill clues: French Defense (user plays black).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const frenchDefense: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 1 · after: 1.e4
   * Opponent just played: e4
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: ...e6 prepares ...d5 with a pawn and keeps the position closed, which is exactly what Black wants: a locked center means the play moves to the wings, where Black’s counterplay is ...c5.
   */
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -|e6": { principle: 'structure', text: 'French plan: prepare to meet White’s center pawn with a protected pawn and keep things closed.' },

  /*
   * Lines 1, 2, 3, 4 · ply 3 · after: 1.e4 e6 2.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): d5
   * Why the book plays it: ...d5 challenges e4 immediately. Accepting a slightly cramped position is the price of fixing White’s pawns on e5 and d4, which then become permanent targets.
   */
  "rnbqkbnr/pppp1ppp/4p3/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq -|d5": { principle: 'center', text: 'White built a two-pawn center; challenge it with a pawn your first move already protects.' },

  /*
   * Line 1 · ply 5 · after: 1.e4 e6 2.d4 d5 3.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq -|Nf6": { principle: 'center', text: 'White’s knight now guards the pawn you are hitting; develop by adding a second attacker on it.' },

  /*
   * Line 2 · ply 5 · after: 1.e4 e6 2.d4 d5 3.e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): c5
   * Why the book plays it: c5 is a central pawn move from the side: from c5 the pawn takes b4 and d4 away from the opponent’s pieces. A pawn on c4/c5 or f4/f5 fights for the center without standing on it, which is why it is harder to attack than a pawn on d4 — and it prepares to hit the pawn in front of it.
   */
  "rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq -|c5": { principle: 'structure', text: 'The center just locked; French plan: hit the base of White’s pawn chain from the side.' },

  /*
   * Line 3 · ply 5 · after: 1.e4 e6 2.d4 d5 3.Nd2
   * Opponent just played: Nd2
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPPN1PPP/R1BQKBNR b KQkq -|Nf6": { principle: 'center', text: 'Pile on the pawn you already attack, so White must advance it, trade it, or defend it again.' },

  /*
   * Line 4 · ply 5 · after: 1.e4 e6 2.d4 d5 3.exd5
   * Opponent just played: exd5
   * Book move (never name it, its piece+destination, or its squares): exd5
   * Why the book plays it: exd5 recaptures on d5. That is the structural pay-off for the trade: a pawn arrives there, one file half-opens, and the squares the captured pawn used to cover change hands.
   */
  "rnbqkbnr/ppp2ppp/4p3/3P4/3P4/8/PPP2PPP/RNBQKBNR b KQkq -|exd5": { principle: 'structure', text: 'Restore material in the way that frees the bishop the French usually keeps locked in.' },

  /*
   * Line 1 · ply 7 · after: 1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): Nfd7
   * Why the book plays it: Retreating the knight to d7 clears f6 for the other knight and prepares ...c5 and ...f6 against e5. In a closed position the knight’s route matters more than its square.
   */
  "rnbqkb1r/ppp2ppp/4pn2/3pP3/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq -|Nfd7": { principle: 'structure', text: 'A pawn hits you; pick the retreat that helps both of your pawn breaks against the chain.' },

  /*
   * Line 2 · ply 7 · after: 1.e4 e6 2.d4 d5 3.e5 c5 4.c3
   * Opponent just played: c3
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: Nc6 puts the knight on c6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b4, d4 and e5.
   */
  "rnbqkbnr/pp3ppp/4p3/2ppP3/3P4/2P5/PP3PPP/RNBQKBNR b KQkq -|Nc6": { principle: 'center', text: 'White just propped up the base of the chain with a pawn; develop a second attacker on it.' },

  /*
   * Line 3 · ply 7 · after: 1.e4 e6 2.d4 d5 3.Nd2 Nf6 4.e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): Nfd7
   * Why the book plays it: Retreating the knight to d7 clears f6 for the other knight and prepares ...c5 and ...f6 against e5. In a closed position the knight’s route matters more than its square.
   */
  "rnbqkb1r/ppp2ppp/4pn2/3pP3/3P4/8/PPPN1PPP/R1BQKBNR b KQkq -|Nfd7": { principle: 'structure', text: 'Kicked by the pawn: retreat on a route that frees both pawn breaks against White’s chain.' },

  /*
   * Line 4 · ply 7 · after: 1.e4 e6 2.d4 d5 3.exd5 exd5 4.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/ppp2ppp/8/3p4/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq -|Nf6": { principle: 'center', text: 'Symmetrical structure: develop toward the center and add a guard to your lone central pawn.' },

  /*
   * Line 1 · ply 9 · after: 1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.e5 Nfd7 5.f4
   * Opponent just played: f4
   * Book move (never name it, its piece+destination, or its squares): c5
   * Why the book plays it: ...c5 is the French counterattack: it hits the base of White’s chain on d4 rather than the head on e5. Attack the base and the whole chain loses its support.
   */
  "rnbqkb1r/pppn1ppp/4p3/3pP3/3P1P2/2N5/PPP3PP/R1BQKBNR b KQkq -|c5": { principle: 'structure', text: 'White’s kingside pawn now backs up the chain; strike its base before the pawns start rolling.' },

  /*
   * Line 2 · ply 9 · after: 1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Qb6
   * Why the book plays it: ...Qb6 adds a second attacker to d4 and eyes b2, which is the standard French queenside build-up. The queen comes out early because it has a concrete target, which is the only justification for breaking the general rule.
   */
  "r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R b KQkq -|Qb6": { principle: 'center', text: 'Line up behind your side pawn against the chain’s base, from a spot that also hits a queenside pawn.' },

  /*
   * Line 3 · ply 9 · after: 1.e4 e6 2.d4 d5 3.Nd2 Nf6 4.e5 Nfd7 5.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): c5
   * Why the book plays it: ...c5 is the French counterattack: it hits the base of White’s chain on d4 rather than the head on e5. Attack the base and the whole chain loses its support.
   */
  "rnbqkb1r/pppn1ppp/4p3/3pP3/3P4/3B4/PPPN1PPP/R1BQK1NR b KQkq -|c5": { principle: 'structure', text: 'White’s bishop eyes your kingside, but your counterplay is on the base of the pawn chain.' },

  /*
   * Line 4 · ply 9 · after: 1.e4 e6 2.d4 d5 3.exd5 exd5 4.Nf3 Nf6 5.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): Bd6
   * Why the book plays it: Bd6 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the pawn on h2. It now covers a3, b4 and e5.
   */
  "rnbqkb1r/ppp2ppp/5n2/3p4/3P4/3B1N2/PPP2PPP/RNBQK2R b KQkq -|Bd6": { principle: 'every-move-a-job', text: 'White’s bishop eyes your king’s corner pawn; aim one of yours at White’s corner the same way.' },

  /*
   * Line 1 · ply 11 · after: 1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.e5 Nfd7 5.f4 c5 6.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: ...Nc6 adds a second attacker to d4, alongside the c5 pawn, and develops at the same time. Piling up on the base of White’s chain is the whole French plan: eventually the defenders run out.
   */
  "rnbqkb1r/pp1n1ppp/4p3/2ppP3/3P1P2/2N2N2/PPP3PP/R1BQKB1R b KQkq -|Nc6": { principle: 'center', text: 'White just added a defender to the base of the chain; answer by developing another attacker.' },

  /*
   * Line 2 · ply 11 · after: 1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.a3
   * Opponent just played: a3
   * Book move (never name it, its piece+destination, or its squares): Nh6
   * Why the book plays it: Nh6 puts the knight on the rim, normally the worst place for it — but this is a route, not a destination. In closed positions the knight’s path matters more than its square, because the pawns decide where it can land. It now covers g4.
   */
  "r1b1kbnr/pp3ppp/1qn1p3/2ppP3/3P4/P1P2N2/1P3PPP/RNBQKB1R b KQkq -|Nh6": { principle: 'every-move-a-job', text: 'White plans queenside space; an undeveloped kingside piece can take a detour toward the base.' },

  /*
   * Line 3 · ply 11 · after: 1.e4 e6 2.d4 d5 3.Nd2 Nf6 4.e5 Nfd7 5.Bd3 c5 6.c3
   * Opponent just played: c3
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: ...Nc6 adds a second attacker to d4, alongside the c5 pawn, and develops at the same time. Piling up on the base of White’s chain is the whole French plan: eventually the defenders run out.
   */
  "rnbqkb1r/pp1n1ppp/4p3/2ppP3/3P4/2PB4/PP1N1PPP/R1BQK1NR b KQkq -|Nc6": { principle: 'center', text: 'The base now has pawn support; bring a piece out that attacks it a second time.' },

  /*
   * Line 4 · ply 11 · after: 1.e4 e6 2.d4 d5 3.exd5 exd5 4.Nf3 Nf6 5.Bd3 Bd6 6.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "rnbqk2r/ppp2ppp/3b1n2/3p4/3P4/3B1N2/PPP2PPP/RNBQ1RK1 b kq -|O-O": { principle: 'connect-rooks', text: 'White’s king is already safe; get yours away from the open center and bring a rook into play.' },

  /*
   * Line 1 · ply 13 · after: 1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.e5 Nfd7 5.f4 c5 6.Nf3 Nc6 7.Be3
   * Opponent just played: Be3
   * Book move (never name it, its piece+destination, or its squares): cxd4
   * Why the book plays it: cxd4 settles the central tension by taking on d4. Whoever captures first chooses the structure: one file half-opens and a pawn arrives on d4, so the trade is a decision about the rest of the game rather than a gain of material.
   */
  "r1bqkb1r/pp1n1ppp/2n1p3/2ppP3/3P1P2/2N1BN2/PPP3PP/R2QKB1R b KQkq -|cxd4": { principle: 'structure', text: 'The base now has three defenders to your two attackers; release the tension on your terms.' },

  /*
   * Line 2 · ply 13 · after: 1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.a3 Nh6 7.b4
   * Opponent just played: b4
   * Book move (never name it, its piece+destination, or its squares): cxd4
   * Why the book plays it: cxd4 settles the central tension by taking on d4. Whoever captures first chooses the structure: one file half-opens and a pawn arrives on d4, so the trade is a decision about the rest of the game rather than a gain of material.
   */
  "r1b1kb1r/pp3ppp/1qn1p2n/2ppP3/1P1P4/P1P2N2/5PPP/RNBQKB1R b KQkq -|cxd4": { principle: 'structure', text: 'White’s pawn now hits your side pawn; settle the central tension yourself before you lose it.' },

  /*
   * Line 3 · ply 13 · after: 1.e4 e6 2.d4 d5 3.Nd2 Nf6 4.e5 Nfd7 5.Bd3 c5 6.c3 Nc6 7.Ne2
   * Opponent just played: Ne2
   * Book move (never name it, its piece+destination, or its squares): cxd4
   * Why the book plays it: cxd4 settles the central tension by taking on d4. Whoever captures first chooses the structure: one file half-opens and a pawn arrives on d4, so the trade is a decision about the rest of the game rather than a gain of material.
   */
  "r1bqkb1r/pp1n1ppp/2n1p3/2ppP3/3P4/2PB4/PP1NNPPP/R1BQK2R b KQkq -|cxd4": { principle: 'structure', text: 'White added a second guard to the base; trade in the center so the chain loses its pawn support.' },

  /*
   * Line 4 · ply 13 · after: 1.e4 e6 2.d4 d5 3.exd5 exd5 4.Nf3 Nf6 5.Bd3 Bd6 6.O-O O-O 7.Re1
   * Opponent just played: Re1
   * Book move (never name it, its piece+destination, or its squares): Bg4
   * Why the book plays it: Bg4 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the knight on f3. It now covers f3 and h3.
   */
  "rnbq1rk1/ppp2ppp/3b1n2/3p4/3P4/3B1N2/PPP2PPP/RNBQR1K1 b - -|Bg4": { principle: 'every-move-a-job', text: 'The French problem piece is free here; use it to pressure the knight that guards White’s center.' },

  /*
   * Line 1 · ply 15 · after: 1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.e5 Nfd7 5.f4 c5 6.Nf3 Nc6 7.Be3 cxd4 8.Nxd4
   * Opponent just played: Nxd4
   * Book move (never name it, its piece+destination, or its squares): Bc5
   * Why the book plays it: ...Bc5 aims at the king and supports ...f6 or ...Bg5 later. Bishops belong on the long diagonal in these structures, and this one is the piece that makes ...f6 playable.
   */
  "r1bqkb1r/pp1n1ppp/2n1p3/3pP3/3N1P2/2N1B3/PPP3PP/R2QKB1R b KQkq -|Bc5": { principle: 'every-move-a-job', text: 'Develop with a second attacker on White’s central knight, on a diagonal aimed at White’s kingside.' },

  /*
   * Line 2 · ply 15 · after: 1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.a3 Nh6 7.b4 cxd4 8.cxd4
   * Opponent just played: cxd4
   * Book move (never name it, its piece+destination, or its squares): Nf5
   * Why the book plays it: Nf5 moves the same knight again. A second move by one piece is a tempo the rest of the army does not get, so it needs a concrete reason — an outpost that cannot be attacked, a defended center, or a threat. It attacks the pawn on d4. It now covers d4, e3 and g3.
   */
  "r1b1kb1r/pp3ppp/1qn1p2n/3pP3/1P1P4/P4N2/5PPP/RNBQKB1R b KQkq -|Nf5": { principle: 'center', text: 'The base has lost its pawn support; finish the detour and hit it a third time.' },

  /*
   * Line 3 · ply 15 · after: 1.e4 e6 2.d4 d5 3.Nd2 Nf6 4.e5 Nfd7 5.Bd3 c5 6.c3 Nc6 7.Ne2 cxd4 8.cxd4
   * Opponent just played: cxd4
   * Book move (never name it, its piece+destination, or its squares): f6
   * Why the book plays it: f6 is a pawn break: from f6 it puts an enemy pawn under attack and offers the trade. A break is how a blocked position gets resolved, and whoever takes first chooses which file opens — so it is a structural decision, not just a push.
   */
  "r1bqkb1r/pp1n1ppp/2n1p3/3pP3/3P4/3B4/PP1NNPPP/R1BQK2R b KQkq -|f6": { principle: 'structure', text: 'With the center traded, switch targets and chip at the head of White’s chain from the kingside.' },

  /*
   * Line 4 · ply 15 · after: 1.e4 e6 2.d4 d5 3.exd5 exd5 4.Nf3 Nf6 5.Bd3 Bd6 6.O-O O-O 7.Re1 Bg4 8.Nbd2
   * Opponent just played: Nbd2
   * Book move (never name it, its piece+destination, or its squares): Nbd7
   * Why the book plays it: Nbd7 develops a knight off the back rank. Knights are short-range pieces, so they need to start moving early; the exact square matters less than getting the piece into play before the center opens. It now covers e5.
   */
  "rn1q1rk1/ppp2ppp/3b1n2/3p4/3P2b1/3B1N2/PPPN1PPP/R1BQR1K1 b - -|Nbd7": { principle: 'every-move-a-job', text: 'White’s rook, pawn and knight all aim at one central square; develop a guard for it.' },
}
