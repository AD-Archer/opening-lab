// Opening-specific drill clues: Caro-Kann Defense (user plays black).
// Rules and format: see src/data/clues/index.ts.
import type { CuratedClue } from './types'

export const caroKann: Record<string, CuratedClue> = {
  /*
   * Lines 1, 2, 3, 4 · ply 1 · after: 1.e4
   * Opponent just played: e4
   * Book move (never name it, its piece+destination, or its squares): c6
   * Why the book plays it: ...c6 prepares ...d5 with pawn support, which is the whole opening. The point is that d5 will be defended by a pawn rather than a piece, so no black piece is tied down to it.
   */
  "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -|c6": { principle: 'center', text: "Prepare a pawn strike at White's center without shutting in your light-squared bishop." },

  /*
   * Lines 1, 2, 3, 4 · ply 3 · after: 1.e4 c6 2.d4
   * Opponent just played: d4
   * Book move (never name it, its piece+destination, or its squares): d5
   * Why the book plays it: ...d5 hits e4 before White can build a big center, and it is safe because c6 defends it. Striking at the center while it is still small is the cheapest way to stop it becoming big.
   */
  "rnbqkbnr/pp1ppppp/2p5/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq -|d5": { principle: 'center', text: "White has two pawns in the middle; strike at one now, with your prepared pawn as backup." },

  /*
   * Lines 1, 4 · ply 5 · after: 1.e4 c6 2.d4 d5 3.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): dxe4
   * Why the book plays it: Trading on e4 removes White’s central pawn and opens the c8 bishop’s diagonal. The trade is safe because Black can meet Nxe4 with ...Bf5 and gain a tempo on the knight.
   */
  "rnbqkbnr/pp2pppp/2p5/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq -|dxe4": { principle: 'center', text: "Trade off the pawn White just defended; White's center shrinks to a single pawn." },

  /*
   * Line 2 · ply 5 · after: 1.e4 c6 2.d4 d5 3.e5
   * Opponent just played: e5
   * Book move (never name it, its piece+destination, or its squares): Bf5
   * Why the book plays it: Bf5 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the pawn on c2. It now covers c2, d3 and e4.
   */
  "rnbqkbnr/pp2pppp/2p5/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq -|Bf5": { principle: 'structure', text: "The center just locked; free your worst piece before your own pawns shut it in for good." },

  /*
   * Line 3 · ply 5 · after: 1.e4 c6 2.d4 d5 3.exd5
   * Opponent just played: exd5
   * Book move (never name it, its piece+destination, or its squares): cxd5
   * Why the book plays it: cxd5 recaptures on d5. That is the structural pay-off for the trade: a pawn arrives there, one file half-opens, and the squares the captured pawn used to cover change hands.
   */
  "rnbqkbnr/pp2pppp/2p5/3P4/3P4/8/PPP2PPP/RNBQKBNR b KQkq -|cxd5": { principle: 'structure', text: "Keep a pawn in the middle, and recapture the way that half-opens a file on your queenside." },

  /*
   * Line 1 · ply 7 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4
   * Opponent just played: Nxe4
   * Book move (never name it, its piece+destination, or its squares): Bf5
   * Other book moves here in other lines: Nd7
   * Why the book plays it: ...Bf5 develops the problem bishop outside the pawn chain before ...e6 closes the door. This single move is the difference between the Caro-Kann and the French: in the French this bishop never gets out.
   */
  "rnbqkbnr/pp2pppp/2p5/8/3PN3/8/PPP2PPP/R1BQKBNR b KQkq -|Bf5": { principle: 'every-move-a-job', text: "White's knight sits in the middle; develop your problem piece with a hit on it." },

  /*
   * Line 2 · ply 7 · after: 1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rn1qkbnr/pp2pppp/2p5/3pPb2/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq -|e6": { principle: 'structure', text: "Your problem piece is already out, so now shore up your center pawn and free the other bishop." },

  /*
   * Line 3 · ply 7 · after: 1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4
   * Opponent just played: c4
   * Book move (never name it, its piece+destination, or its squares): Nf6
   * Why the book plays it: Nf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "rnbqkbnr/pp2pppp/8/3p4/2PP4/8/PP3PPP/RNBQKBNR b KQkq -|Nf6": { principle: 'knights-before-bishops', text: "White's new pawn attacks your center pawn; defend it with a move that also develops." },

  /*
   * Line 4 · ply 7 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4
   * Opponent just played: Nxe4
   * Book move (never name it, its piece+destination, or its squares): Nd7
   * Other book moves here in other lines: Bf5
   * Why the book plays it: Nd7 develops a knight off the back rank. Knights are short-range pieces, so they need to start moving early; the exact square matters less than getting the piece into play before the center opens. It now covers e5.
   */
  "rnbqkbnr/pp2pppp/2p5/8/3PN3/8/PPP2PPP/R1BQKBNR b KQkq -|Nd7": { principle: 'structure', text: "Get ready to challenge White's central knight without letting your pawns get doubled." },

  /*
   * Line 1 · ply 9 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3
   * Opponent just played: Ng3
   * Book move (never name it, its piece+destination, or its squares): Bg6
   * Why the book plays it: ...Bg6 keeps the bishop on the h7–b1 diagonal while stepping out of the knight’s attack. The bishop is safe here but passive, which is why White plays h4–h5 to force the issue.
   */
  "rn1qkbnr/pp2pppp/2p5/5b2/3P4/6N1/PPP2PPP/R1BQKBNR b KQkq -|Bg6": { principle: 'every-move-a-job', text: "Your developed piece is attacked; keep it on the same diagonal, out of the knight's reach." },

  /*
   * Line 2 · ply 9 · after: 1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2
   * Opponent just played: Be2
   * Book move (never name it, its piece+destination, or its squares): c5
   * Why the book plays it: ...c5 is the standard strike against the advance: it hits d4, the base of White’s chain, before White can organize f4–f5. Attacking the base rather than the head is how a cramped position gets freed.
   */
  "rn1qkbnr/pp3ppp/2p1p3/3pPb2/3P4/5N2/PPP1BPPP/RNBQK2R b KQkq -|c5": { principle: 'structure', text: "Hit the base of White's pawn chain before White finishes developing." },

  /*
   * Line 3 · ply 9 · after: 1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3
   * Opponent just played: Nc3
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "rnbqkb1r/pp2pppp/5n2/3p4/2PP4/2N5/PP3PPP/R1BQKBNR b KQkq -|e6": { principle: 'structure', text: "White now hits your center pawn twice; add a pawn defender and open a path for a bishop." },

  /*
   * Line 4 · ply 9 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Bc4
   * Opponent just played: Bc4
   * Book move (never name it, its piece+destination, or its squares): Ngf6
   * Why the book plays it: Ngf6 puts the knight on f6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers d5, e4 and g4.
   */
  "r1bqkbnr/pp1npppp/2p5/8/2BPN3/8/PPP2PPP/R1BQK1NR b KQkq -|Ngf6": { principle: 'every-move-a-job', text: "Now contest White's central knight: if it trades itself off, a piece recaptures." },

  /*
   * Line 1 · ply 11 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Nd7
   * Why the book plays it: Nd7 develops a knight off the back rank. Knights are short-range pieces, so they need to start moving early; the exact square matters less than getting the piece into play before the center opens. It now covers e5.
   */
  "rn1qkbnr/pp2pppp/2p3b1/8/3P4/5NN1/PPP2PPP/R1BQKB1R b KQkq -|Nd7": { principle: 'every-move-a-job', text: "Stop White's knight from jumping into the center to hit your bishop, and keep developing." },

  /*
   * Line 2 · ply 11 · after: 1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3
   * Opponent just played: Be3
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: Nc6 puts the knight on c6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b4, d4 and e5.
   */
  "rn1qkbnr/pp3ppp/4p3/2ppPb2/3P4/4BN2/PPP1BPPP/RN1QK2R b KQkq -|Nc6": { principle: 'center', text: "Add pressure to the pawn your break is hitting, so White has to keep defending it." },

  /*
   * Line 3 · ply 11 · after: 1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 e6 6.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Be7
   * Why the book plays it: Be7 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It now covers a3 and b4.
   */
  "rnbqkb1r/pp3ppp/4pn2/3p4/2PP4/2N2N2/PP3PPP/R1BQKB1R b KQkq -|Be7": { principle: 'every-move-a-job', text: "Clear your king's path, using a modest post that no White pawn can kick with tempo." },

  /*
   * Line 4 · ply 11 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Bc4 Ngf6 6.Ng3
   * Opponent just played: Ng3
   * Book move (never name it, its piece+destination, or its squares): e6
   * Why the book plays it: e6 is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging. It now covers d5.
   */
  "r1bqkb1r/pp1npppp/2p2n2/8/2BP4/6N1/PPP2PPP/R1BQK1NR b KQkq -|e6": { principle: 'structure', text: "White's bishop aims at the weak spot next to your king; block that diagonal with a pawn." },

  /*
   * Line 1 · ply 13 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.Nf3 Nd7 7.h4
   * Opponent just played: h4
   * Book move (never name it, its piece+destination, or its squares): h6
   * Why the book plays it: h6 is prophylaxis: it takes g4 away from the opponent’s bishop and knight, and gives the king a flight square for later. It looks like a wasted tempo, which is what prophylaxis always looks like — the point is the plan it stops.
   */
  "r2qkbnr/pp1npppp/2p3b1/8/3P3P/5NN1/PPP2PP1/R1BQKB1R b KQkq -|h6": { principle: 'every-move-a-job', text: "White's rook pawn is coming to harass your bishop; prepare a retreat on the same diagonal." },

  /*
   * Line 2 · ply 13 · after: 1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3 Nc6 7.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): cxd4
   * Why the book plays it: cxd4 settles the central tension by taking on d4. Whoever captures first chooses the structure: one file half-opens and a pawn arrives on d4, so the trade is a decision about the rest of the game rather than a gain of material.
   */
  "r2qkbnr/pp3ppp/2n1p3/2ppPb2/3P4/4BN2/PPP1BPPP/RN1Q1RK1 b kq -|cxd4": { principle: 'structure', text: "Your side pawn is attacked; trade it now, since if White captures first it is hard to win back." },

  /*
   * Line 3 · ply 13 · after: 1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 e6 6.Nf3 Be7 7.cxd5
   * Opponent just played: cxd5
   * Book move (never name it, its piece+destination, or its squares): Nxd5
   * Why the book plays it: Nxd5 takes the pawn on d5 with a knight that had already moved. A capture is the standard justification for moving the same piece twice, because material changes hands immediately — and whichever piece recaptures decides the structure that follows. It now covers b4, c3 and e3.
   */
  "rnbqk2r/pp2bppp/4pn2/3P4/3P4/2N2N2/PP3PPP/R1BQKB1R b KQkq -|Nxd5": { principle: 'structure', text: "Recapture so only White ends up with an isolated center pawn, and blockade the square in front." },

  /*
   * Line 4 · ply 13 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Bc4 Ngf6 6.Ng3 e6 7.Nf3
   * Opponent just played: Nf3
   * Book move (never name it, its piece+destination, or its squares): Bd6
   * Why the book plays it: Bd6 develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not. It attacks the knight on g3. It now covers a3, b4 and e5.
   */
  "r1bqkb1r/pp1n1ppp/2p1pn2/8/2BP4/5NN1/PPP2PPP/R1BQK2R b KQkq -|Bd6": { principle: 'every-move-a-job', text: "Develop your last kingside piece actively, aiming it at the knight that left the center." },

  /*
   * Line 1 · ply 15 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.Nf3 Nd7 7.h4 h6 8.h5
   * Opponent just played: h5
   * Book move (never name it, its piece+destination, or its squares): Bh7
   * Why the book plays it: Bh7 moves the bishop again — a retreat, not development. It is justified when the bishop keeps a useful diagonal and dodges the pawn or piece attacking it, but it costs a tempo the other pieces do not get. It now covers c2, d3 and e4.
   */
  "r2qkbnr/pp1nppp1/2p3bp/7P/3P4/5NN1/PPP2PP1/R1BQKB1R b KQkq -|Bh7": { principle: 'every-move-a-job', text: "Your piece is attacked again; use the escape you prepared and stay on the same diagonal." },

  /*
   * Line 2 · ply 15 · after: 1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nf3 e6 5.Be2 c5 6.Be3 Nc6 7.O-O cxd4 8.Nxd4
   * Opponent just played: Nxd4
   * Book move (never name it, its piece+destination, or its squares): Nxd4
   * Why the book plays it: Nxd4 takes the knight on d4 with a knight that had already moved. A capture is the standard justification for moving the same piece twice, because material changes hands immediately — and whichever piece recaptures decides the structure that follows. It now covers b3, c2 and e2.
   */
  "r2qkbnr/pp3ppp/2n1p3/3pPb2/3N4/4B3/PPP1BPPP/RN1Q1RK1 b kq -|Nxd4": { principle: 'every-move-a-job', text: "White's centralized knight eyes your bishop; trading it off frees your cramped position." },

  /*
   * Line 3 · ply 15 · after: 1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 e6 6.Nf3 Be7 7.cxd5 Nxd5 8.Bd3
   * Opponent just played: Bd3
   * Book move (never name it, its piece+destination, or its squares): Nc6
   * Why the book plays it: Nc6 puts the knight on c6, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything. It now covers b4, d4 and e5.
   */
  "rnbqk2r/pp2bppp/4p3/3n4/3P4/2NB1N2/PP3PPP/R1BQK2R b KQkq -|Nc6": { principle: 'structure', text: "Develop with pressure on White's isolated center pawn; it is your main target here." },

  /*
   * Line 4 · ply 15 · after: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Bc4 Ngf6 6.Ng3 e6 7.Nf3 Bd6 8.O-O
   * Opponent just played: O-O
   * Book move (never name it, its piece+destination, or its squares): O-O
   * Why the book plays it: O-O tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.
   */
  "r1bqk2r/pp1n1ppp/2pbpn2/8/2BP4/5NN1/PPP2PPP/R1BQ1RK1 b kq -|O-O": { principle: 'connect-rooks', text: "White's king is tucked away; get yours out of the middle too and bring a rook toward the center." },
}
