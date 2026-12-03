// Chess theory, as opposed to description.
//
// `openings.ts` says what an opening looks like. This module says *why* the
// moves are played: the general principles that explain almost every opening
// move, the strategic argument each opening makes, the errors club players
// actually commit in it, and a reason for every single ply in the library.
//
// Three layers, in the order `getMoveTheory` consults them:
//
//   1. CURATED — hand-written reasons for the most instructive moves of each
//      opening, guarded by the SAN so a library edit can never attach an old
//      explanation to a different move.
//   2. RULES — a classifier that reads the actual move (piece, from, to,
//      capture, castling, whether that same piece has already moved) off the
//      replayed line and returns the principle that governs it. This is what
//      guarantees every ply in every line gets an accurate explanation instead
//      of an invented one.
//   3. SAN fallback — if the line is not in the library at all, classify from
//      the notation alone (castling, capture, piece letter).
//
// Every claim here is either general chess principle or a fact about a game
// that was checked against a real score. No invented games, no invented lines.

import { Chess } from 'chess.js'
import { OPENINGS } from './openings'

/* ------------------------------------------------------------- principles */

export type PrincipleId =
  | 'center'
  | 'knights-before-bishops'
  | 'one-piece-once'
  | 'king-safety'
  | 'no-pawn-grabbing'
  | 'connect-rooks'
  | 'every-move-a-job'
  | 'structure'

export interface Principle {
  id: PrincipleId
  /** short label, shown in a chip */
  name: string
  /** one line, the rule of thumb */
  summary: string
  /** 2-3 sentences: what the rule means and where it stops being true */
  detail: string
}

/**
 * The vocabulary. Eight ideas explain the vast majority of opening moves; a
 * player who can name which one a move is serving can work out the next move
 * without memorising anything.
 */
export const PRINCIPLES: Principle[] = [
  {
    id: 'center',
    name: 'Control the center',
    summary: 'Pawns and pieces that cover d4, e4, d5 and e5 give the rest of your army more squares to use.',
    detail:
      'A piece in the center reaches both wings; a piece on the rim reaches one. You can occupy the center with pawns, or control it from a distance with pieces and fianchettoed bishops — both are legitimate, but you cannot ignore it. A pawn on e4 is stronger than a pawn on a4 because it takes d5 and f5 away from the opponent and opens a diagonal for your own bishop.',
  },
  {
    id: 'knights-before-bishops',
    name: 'Knights before bishops',
    summary: 'Develop knights first: their best square is obvious, while a bishop often has two good diagonals to choose from.',
    detail:
      'A knight on f3 or c3 is almost always right, so playing it early commits you to very little. A bishop can go to b5, c4, e2 or g2 depending on how the pawns end up, so developing it early can mean moving it twice. Knights also need more moves to reach the far side of the board, so they should start the journey sooner.',
  },
  {
    id: 'one-piece-once',
    name: "Don't move the same piece twice",
    summary: 'In the opening a tempo is worth more than a square: every repeat move is a move you did not spend developing.',
    detail:
      'The side that finishes developing first usually gets to open the position on favorable terms. Moving a piece a second time before your other pieces are out hands the initiative to the opponent, so the second move needs a concrete justification: a forced gain of material, an outpost that cannot be attacked, or a threat that must be answered.',
  },
  {
    id: 'king-safety',
    name: 'Castle early',
    summary: 'Get the king off the open files and behind a pawn before the center opens.',
    detail:
      'A king in the center is a target: every pawn trade and every open file points at it. Castling is the only move that develops a piece and shelters the king at the same time, which is why it is worth doing before the position clarifies rather than after. The exceptions are real but narrow — opposite-side castling races, or positions where the center is permanently locked.',
  },
  {
    id: 'no-pawn-grabbing',
    name: "Don't grab pawns in the opening",
    summary: 'An extra pawn that costs three tempi is usually a liability, not a profit.',
    detail:
      'In the opening, time converts into squares, and squares convert into attacks. Grabbing a pawn with the queen or with a wandering knight usually means the opponent develops with tempo against that piece. Take material only when you can hold it comfortably or when the resulting structure — not the pawn count — is the real prize.',
  },
  {
    id: 'connect-rooks',
    name: 'Connect your rooks',
    summary: 'Development is not finished until the rooks see each other and stand on files that will open.',
    detail:
      'Rooks are the last pieces to join the game and the first to be wasted if they are left in the corners. Getting the queen off the back rank and the rooks onto e1/d1 or c1/c8 is what turns a solid position into an active one. A rook on an open or half-open file is worth more than a rook on a closed one, even before anything is attacked.',
  },
  {
    id: 'every-move-a-job',
    name: 'Every move does a job',
    summary: 'A move should develop, defend, attack something, or prevent a specific idea — ideally two of those.',
    detail:
      'The fastest way to spot a bad opening move is to ask what changed. If nothing is defended better, attacked, or prevented, the move is a waiting move, and waiting moves are a luxury you can only afford once your pieces are placed. Prophylaxis counts as a job: stopping the opponent’s plan before it starts is a real use of a tempo.',
  },
  {
    id: 'structure',
    name: 'Pawn structure is permanent',
    summary: 'Pieces can be rerouted; pawns cannot. Every pawn move decides where the rest of the game will be fought.',
    detail:
      'Pawns never go backwards, so each push creates a permanent weakness and a permanent target. That is why pawn trades in the opening matter more than piece trades: they decide which files open and which squares become holes. Before pushing a pawn, ask which square it stops defending and whether anything can use that square later.',
  },
]

export const PRINCIPLE_BY_ID: Record<PrincipleId, Principle> = PRINCIPLES.reduce(
  (acc, p) => {
    acc[p.id] = p
    return acc
  },
  {} as Record<PrincipleId, Principle>,
)

export function getPrinciple(id: string): Principle | null {
  return (PRINCIPLE_BY_ID as Record<string, Principle>)[id] ?? null
}

/* --------------------------------------------------------- opening theory */

export interface ModelGame {
  white: string
  black: string
  year: number
  event: string
  result: string
  /** one sentence: what to watch for in this game */
  watch: string
}

export interface OpeningTheory {
  /** the strategic argument: why these moves belong together */
  premise: string
  /** what you give up, what you get — honest */
  tradeoffs: string[]
  /** the specific errors club players make here */
  typicalMistakes: string[]
  /** a real game that played this opening, with what to watch */
  modelGame: ModelGame
  /** what to aim for by move 10–12 */
  milestones: string[]
}

/**
 * Per-opening theory. The `premise` is deliberately an argument, not a
 * description: it should still make sense if you cannot see the board.
 */
export const OPENING_THEORY: Record<string, OpeningTheory> = {
  'italian-game': {
    premise:
      'The Italian argues that White can put every piece on a natural square, keep the king safe, and still be the one who decides when the center opens. Bc4 aims at f7 — the one square in Black’s camp defended only by the king — so Black has to spend moves watching it while White finishes c3 and d4. Nothing is forced; the point is that White gets a full, harmonious setup before the tension is resolved.',
    tradeoffs: [
      'You spend two tempi on c3 and d3, so the position stays quiet longer than a gambit player would like.',
      'You allow Black a comfortable, symmetrical development — the win has to be earned in the middlegame, not the opening.',
      'The c4 bishop is a target the moment Black gets ...d5 in, and the b-pawn is there only if you switch to the Evans Gambit.',
    ],
    typicalMistakes: [
      'Pushing d4 before castling: if the center opens with your king on e1, the pressure on f7 means nothing.',
      'Playing Bxf7+ to “win a pawn”. It is not a pawn win — it trades a bishop for a knight and hands Black the bishop pair.',
      'Moving the c4 bishop a second time to chase a pawn, which leaves d3 and e4 permanently weak.',
    ],
    modelGame: {
      white: 'Fabiano Caruana',
      black: 'Magnus Carlsen',
      year: 2020,
      event: 'Chessable Masters Final (online)',
      result: '0–1',
      watch:
        'A Giuoco Pianissimo: watch how long White waits before d4, and that it only comes after O-O and Re1, with Black answering ...exd4 and ...d5.',
    },
    milestones: [
      'Bishop on c4 and knight on f3 before the d-pawn moves.',
      'Castled, with the rook already on e1 supporting e4.',
      'c3 played so that d4 is a pawn-supported break, not a pawn offer.',
      'A knight ready to recapture on d4 (Nf3 or Nbd2), and the bishop still on the a2–g8 diagonal.',
    ],
  },

  'scotch-game': {
    premise:
      'The Scotch trades first and develops second: 3.d4 forces ...exd4 and 4.Nxd4 puts a knight in the center before Black has a plan. The argument is that open lines and easy development are worth more to White than the symmetric e4/e5 tension, and that the d4 knight ties Black down to defending it. It is the Italian without the patience.',
    tradeoffs: [
      'You release the central tension on move three, so Black gets free development too.',
      'The knight on d4 becomes a target for ...Bc5, ...Qf6, ...Nc6 and ...c5 — you have to keep defending it or move it with a plan.',
      'The resulting structures are often symmetrical, which makes it harder to squeeze a win than from the Italian.',
    ],
    typicalMistakes: [
      'Leaving the d4 knight where every black piece can hit it: Be3 and c3 are the moves that give it a home.',
      'Trading on c6 without counting the structure — ...bxc6 hands Black the bishop pair and a half-open b-file.',
      'Pushing e5 without support. The advance only works once the knight and bishop are placed to back it up.',
    ],
    modelGame: {
      white: 'Magnus Carlsen',
      black: 'Levon Aronian',
      year: 2011,
      event: 'Tata Steel, Wijk aan Zee',
      result: '½–½',
      watch:
        'The Mieses Variation, move for move: White takes on c6, plays e5 to kick the f6 knight, and Black answers with ...Qe7 and ...Nd5. Watch how White’s space is balanced against Black’s half-open b-file and better-placed knights.',
    },
    milestones: [
      'd4 played on move three and the pawn taken back with the knight, not the queen.',
      'The d4 knight either defended (c3, Be3, Qd2) or traded on your terms.',
      'Be3 in, pointing at c5 and preparing the standard c3/Qd2 setup.',
      'Castled, with the d-file and the e-file rooks placed according to which file opens.',
    ],
  },

  'vienna-game': {
    premise:
      'The Vienna plays Nc3 before the bishop so that f4 is still available. The argument is optionality: one move order that can become a King’s Gambit-style attack with the extra safety of a knight on c3, or transpose into a quiet Italian with g3 and Bg2 if Black defends accurately. You are buying a choice, and holding it until Black commits.',
    tradeoffs: [
      'Nc3 blocks the c-pawn, so White cannot build the c3/d4 center the Italian gets for free.',
      'f4 loosens the king’s position: the e1–h4 diagonal becomes a real liability if the center opens quickly.',
      'If Black equalises with ...d5 and ...Nxe4, the e5 pawn becomes the target and the knight on e4 is the strong piece.',
    ],
    typicalMistakes: [
      'Taking on e5 and then defending f4 with g3, which gives Black ...h5/...g5 hooks and opens the diagonal to your king.',
      'Playing d4 while the king is still on e1 — in the f4 lines that diagonal punishes any delay in castling.',
      'Believing f4 is a free attacker. After ...d5 and ...Nxe4 Black has the center and you have a loose pawn.',
    ],
    modelGame: {
      white: 'Hugo Spangenberg',
      black: 'Anatoly Karpov',
      year: 1994,
      event: 'Buenos Aires (rapid match)',
      result: '0–1',
      watch:
        'Karpov answers the Vienna Gambit with ...d5 and ...Nxe4, then plays ...c5 and ...c4 to fix White’s queenside while White is still uncastled. Note that White’s extra e5 pawn never becomes an attacker.',
    },
    milestones: [
      'Nc3 and f4 both played with e4 still defended.',
      'Castled, with the rook ready to lift to f1 once the f-file opens.',
      'Nf3 in, so d4 can be played while Black is still uncastled.',
      'In the quiet version: g3, Bg2, d3 and O-O — a slow Italian with a knight already on c3.',
    ],
  },

  'london-system': {
    premise:
      'The London argues that a fixed, well-understood setup beats better but forgotten theory. White puts the dark-squared bishop outside the pawn chain on f4, keeps d4 and e3 as a solid base, and only then chooses between the e4 break and a queenside expansion. The plan is decided on move three rather than move fifteen, which is exactly what a club player needs.',
    tradeoffs: [
      'You give Black a free hand in the center: with no early c4 or e4, ...c5 and ...Bd6 arrive comfortably.',
      'The f4 bishop can be traded by ...Bd6, and the recapture on g3 costs a tempo.',
      'It is hard to generate winning chances against a well-prepared opponent — the London is a floor, not a ceiling.',
    ],
    typicalMistakes: [
      'Playing e3 before Bf4, which shuts the bishop inside the pawn chain and turns the London into a bad French.',
      'Trading the f4 bishop for a knight without being asked, which leaves the dark squares weak and the position flat.',
      'Pushing e4 with no support: without Nbd2 and a rook behind it, e4 just weakens d4.',
    ],
    modelGame: {
      white: 'Magnus Carlsen',
      black: 'Ding Liren',
      year: 2020,
      event: 'Carlsen Chess Tour Final (online)',
      result: '½–½',
      watch:
        'Black answers the London setup with ...c5 and later ...e5, and White’s dark-squared bishop ends up traded on f6. Watch how quickly the d4 pawn, not the bishop, becomes the piece both sides are playing about.',
    },
    milestones: [
      'Bf4 played before e3 — the whole point of the move order.',
      'Knights on f3 and d2, so e4 is defended by a piece as well as a pawn.',
      'Castled, with h3 in the ...g6 lines so ...Bg4 is met rather than feared.',
      'c3 in, giving d4 a second defender and the queen the b3/c2 squares.',
    ],
  },

  'queens-gambit': {
    premise:
      'The Queen’s Gambit offers the c-pawn not to win it back cheaply, but to force Black to decide about the center: hold d5 with ...e6 or ...c6 and accept a cramped game, or take on c4 and give White a free hand in the middle. Either answer leaves White with the e4 break and pressure down the c-file — the pawn is bait, the file is the point.',
    tradeoffs: [
      'The c4 pawn can be held with ...b5 ideas, and the extra queenside space can become a target rather than a weakness.',
      'The position is slow: Black has few weaknesses, so a breakthrough often has to wait for the endgame.',
      'The g5 bishop is the first piece Black tries to trade; once it comes off, the pressure on d5 eases and Black’s game becomes comfortable.',
    ],
    typicalMistakes: [
      'Recapturing on c4 with the queen, where it blocks the c-file and becomes a target for ...Nd7 and ...b5.',
      'Trading the g5 bishop without being asked, which hands Black the bishop pair and relieves the pressure on d5.',
      'Pushing e4 before castling: in the Exchange Variation e4 opens the e-file while your king is still in the middle.',
    ],
    modelGame: {
      white: 'Vladimir Kramnik',
      black: 'Garry Kasparov',
      year: 2001,
      event: 'Botvinnik Memorial, Moscow',
      result: '½–½',
      watch:
        'A Tartakower-style QGD: watch how White’s Bg5 is exchanged for the f6 knight, and how Black answers the pressure on d5 with ...b6, ...Bb7 and ...Re8.',
    },
    milestones: [
      'Both center pawns contested, and the c4 tension resolved in your favor.',
      'Nc3 in, so e4 is supported by a piece and d5 is attacked twice.',
      'Castled, with a rook coming to c1 and the queen to c2.',
      'The pinning bishop traded for the knight on your terms, not Black’s.',
    ],
  },

  'english-opening': {
    premise:
      'The English argues that the center can be controlled from the wings. c4 takes d5 away before a single pawn commits, and Bg2 puts a bishop on the long diagonal where it bears on d5, b7 and the whole queenside. White keeps both d4 and e4 in reserve, so the pawn structure is chosen after Black has shown his hand — that delay is the whole idea.',
    tradeoffs: [
      'You concede exact central occupation for a while, so Black can sometimes grab space with ...d5 or ...e5 and equalise comfortably.',
      'The g2 bishop is passive until the center clarifies and can be blocked by a ...d4/...e5 pawn chain.',
      'A lot of English theory is transpositional: many lines are Queen’s Gambit or King’s Indian positions in disguise.',
    ],
    typicalMistakes: [
      'Playing e4 too early, before the g2 bishop has anything to bite on, which simply weakens d4.',
      'Trading on d5 and letting the bishop stay blocked — the trade only pays if the g2 bishop ends up on an open diagonal.',
      'Fianchettoing on autopilot against ...e5, where ...e4 and ...Nh5 can blunt the bishop and gain space.',
    ],
    modelGame: {
      white: 'Magnus Carlsen',
      black: 'Levon Aronian',
      year: 2014,
      event: 'Zurich Chess Challenge',
      result: '½–½',
      watch:
        'White fianchettoes and Black does not. Watch how the trade on d5 gives the g2 bishop the long diagonal, and how Black answers ...Nb6 and ...Be7 rather than grabbing space.',
    },
    milestones: [
      'c4 played and the bishop fianchettoed on g2, with Nc3 guarding e4.',
      'Castled, with the rook committed to the file you intend to open.',
      'd4 played only once a knight can recapture, so the structure is one you know.',
      'The long diagonal unblocked, so Bg2 actually hits b7.',
    ],
  },

  'ruy-lopez': {
    premise:
      'The Ruy Lopez argues that a small, permanent question is worth more than a big temporary threat: Bb5 pressures the knight that defends e5, so Black has to answer a question about how e5 is defended, and that answer shapes the rest of the game. White then plays Re1 and c3, keeps the e-pawn supported, and retains the initiative without ever forcing anything.',
    tradeoffs: [
      'Very slow: the advantage is a positional squeeze, not an attack, and it can evaporate into a draw.',
      'The b5 bishop can be chased by ...a6 and ...b5, costing White two tempi and giving Black queenside space.',
      'Black gets a queenside majority and counterplay with ...c5 and ...Na5 while White works on the kingside.',
    ],
    typicalMistakes: [
      'Grabbing the e5 pawn: after Bxc6 dxc6 Nxe5, ...Qd4 forks the knight and the e4 pawn and Black is fine.',
      'Playing d4 before Re1 and c3, so Black gets ...exd4 and ...Bg4 with tempo against your queen.',
      'Retreating the bishop to c4 instead of b3, where it no longer eyes f7 and can be hit by ...d5 ideas.',
    ],
    modelGame: {
      white: 'Viswanathan Anand',
      black: 'Magnus Carlsen',
      year: 2010,
      event: 'Grand Slam Final, Bilbao',
      result: '½–½',
      watch:
        'The Closed Ruy: watch White play Re1 and c3 and only then d4, and Black’s standard answer — ...Nb8–...Nbd7, ...Bb7 and ...Re8.',
    },
    milestones: [
      'Bb5 played before Black has both ...Nf6 and ...d6 in.',
      'Castled, with the bishop safely on a4 or b3.',
      'Re1 and c3 both played, so e4 is defended and d4 is prepared by two pieces.',
      'h3 in before the middlegame, so ...Bg4 never comes with tempo on the rook.',
    ],
  },

  'caro-kann': {
    premise:
      'The Caro-Kann argues that a pawn on d5 defended by c6 gives Black everything the French gives without the bad bishop. ...c6 first makes ...d5 a pawn-supported strike, and ...Bf5 develops the one piece that is normally a problem in e6/d5 structures. Black accepts a slightly passive position in exchange for a structure with no weaknesses in it.',
    tradeoffs: [
      'You spend two moves on ...c6 and ...d5, so White gets a free hand in the center and often a space advantage.',
      'The queen’s knight has no good square before ...Nd7, and the f5 bishop can be hit by Bd3 and h4–h5 ideas.',
      'Winning chances are limited: many lines head for equal endgames, which is a good result with Black but not a plan for a win.',
    ],
    typicalMistakes: [
      'Playing ...e6 before the light-squared bishop is out, which leaves it staring at its own pawns for the rest of the game.',
      'Trading on e4 and then leaving the white knight on e4 unchallenged — ...Nd7 and ...Ngf6 have to follow.',
      'Meeting the advance with ...c5 too late, after White has Be3, Nf3 and castling already in place.',
    ],
    modelGame: {
      white: 'Vladimir Kramnik',
      black: 'Evgeny Bareev',
      year: 2003,
      event: 'Corus, Wijk aan Zee',
      result: '1–0',
      watch:
        'The Classical Caro-Kann: ...Bf5 and ...Bg6 get the bishop out, White plays h4–h5 for space, and the bishop trade on d3 leaves Black solid but passive.',
    },
    milestones: [
      '...c6 and ...d5 played, with d5 defended by a pawn rather than a piece.',
      '...Bf5 out, and the bishop put somewhere useful (g6, or traded on d3) before ...e6.',
      'Knights on f6 and d7, so ...c5 hits d4 with support.',
      'Castled short, with the e-file and c-file trades already counted.',
    ],
  },

  'french-defense': {
    premise:
      'The French argues that a locked center is a fair trade for a clear plan. ...e6 and ...d5 accept a cramped position and a bad bishop, but they also fix White’s pawns on e5 and d4 and hand Black a permanent target: the base of the chain on d4. Black’s counterplay is not improvised — it is ...c5, ...Qb6 and ...Nc6, aimed at exactly one square.',
    tradeoffs: [
      'You accept a passive position and the worst bishop on the board, boxed in behind ...e6.',
      'While you work on the queenside, White often gets a free hand with f4–f5 on the kingside.',
      'The c5/d4 tension usually resolves into a space disadvantage for Black in the endgame.',
    ],
    typicalMistakes: [
      'Playing ...f6 before castling, which opens the e-file and the a7–g1 diagonal against your own king.',
      'Leaving the light-squared bishop at home — ...b6 with ...Bb7, or ...Bd7 with ...b5, is not optional in the French.',
      'Playing ...c5 without ...Nc6 and ...Qb6 behind it, so White simply takes and keeps the extra space.',
    ],
    modelGame: {
      white: 'Vladimir Kramnik',
      black: 'Alexei Shirov',
      year: 2003,
      event: 'Amber Blindfold, Monte Carlo',
      result: '1–0',
      watch:
        'The Classical French with opposite-side castling: White plays f4–f5 on the kingside while Black’s ...c5 and ...b5 come on the other wing.',
    },
    milestones: [
      '...e6 and ...d5 played, with White’s pawn committed to e5.',
      '...c5 in, hitting d4 before White gets f4–f5 going.',
      '...Nc6 and ...Qb6 on the queenside, both pointing at d4.',
      'Castled short, and ...f6 played only once e5 is properly over-defended.',
    ],
  },

  'sicilian-najdorf': {
    premise:
      'The Najdorf argues that Black should not fight for equality in the center at all. Trading the c-pawn for White’s d-pawn leaves Black with a half-open c-file and a structural edge that survives into the endgame, while ...a6 takes b5 from White’s pieces and prepares ...e5 at the right moment. In exchange Black accepts a space deficit — and, in the English Attack, opposite-side castling.',
    tradeoffs: [
      'White gets a big center and a lead in development; the space concession is deliberate, not accidental.',
      'You have to know the theory: the English Attack and the Bg5 lines are sharp and unforgiving.',
      'In opposite-side castling races, Black’s queenside attack can be a single tempo too slow.',
    ],
    typicalMistakes: [
      'Playing ...e5 before the knight on f6 and the bishop on e7 are ready, which leaves d5 and d6 weak.',
      'Going queenside pawn-hunting with ...b5 while White’s attack is already rolling — the race is decided by tempi, not pawns.',
      'Delaying ...Be7/...Be6 in favor of more pawn moves: in the Najdorf you develop before the center opens.',
    ],
    modelGame: {
      white: 'Garry Kasparov',
      black: 'Vassily Ivanchuk',
      year: 1998,
      event: 'Chess Classics Giants, Frankfurt',
      result: '1–0',
      watch:
        'Kasparov’s English Attack: f3, Qd2, g4 and O-O-O against ...Be6, ...b5 and ...Nb6 — a straight race between White’s g-pawn and Black’s b-pawn.',
    },
    milestones: [
      '...c5 and ...cxd4 played, giving Black the half-open c-file.',
      '...a6 in, so Nb5 is answered and b5 is available for the expansion.',
      '...e5 played only with ...Be7/...Be6 and ...Nbd7 ready behind it.',
      'Castled, with the plan chosen: ...b5 and the c-file, or the ...e5 blockade with ...Be6.',
    ],
  },

  'scandinavian-defense': {
    premise:
      'The Scandinavian argues that Black can solve the opening problem in one move: ...d5 hits e4 immediately and ...Qxd5 restores material with a compact, uncomplicated position. The queen is exposed and loses tempi, but those tempi buy Black a structure he understands better than the opponent does — which is the entire point of a low-theory repertoire.',
    tradeoffs: [
      'The queen comes out on move two and is hit by Nc3, d4 and Bd2, so you lose time you never get back.',
      'Black ends up with less space and few winning chances against accurate play.',
      'The queen can become a target later, so the ...Qa5 and ...Qd6 retreats have to be known cold.',
    ],
    typicalMistakes: [
      'Leaving the queen on d5 too long — ...Qa5 or ...Qd6 has to happen before Nc3 and d4 arrive with tempo.',
      'Forgetting ...c6 and ...e6, which give the queen a retreat and solidify the d5 outpost.',
      'Trying to punish White instead of developing: the tempi White spends on the queen only matter if Black drifts.',
    ],
    modelGame: {
      white: 'Fabiano Caruana',
      black: 'Magnus Carlsen',
      year: 2015,
      event: 'Norway Chess Blitz, Stavanger',
      result: '½–½',
      watch:
        'Watch Black retreat the queen to a5 and then finish with ...c6, ...Nf6 and ...Bg4 while White spends the tempi building d4 and Bc4.',
    },
    milestones: [
      'The queen safe on a5 or d6, out of range of Nc3, d4 and Bd2 tempi.',
      '...c6 and ...e6 in, giving the queen a retreat and covering d5.',
      'Development finished: ...Nf6, ...Bf5 or ...Bg4, ...Nbd7, and castled short.',
      'The c6/d5/e6 triangle intact, with no pawn weaknesses to attack.',
    ],
  },

  'kings-indian-defense': {
    premise:
      'The King’s Indian argues that White’s big center is a liability, not an asset. Black fianchettoes so that ...e5 and ...c5 hit the pawn chain with a piece behind them, concedes space on the queenside, and buys time for the real plan: ...f5, ...f4 and an attack on the king. Both sides know exactly what they are doing, which is why the opening is a race.',
    tradeoffs: [
      'You give White a free hand on the queenside; if your attack is one tempo slow, c5 and b4 crash through.',
      'The g7 bishop is a spectator until the center opens, and ...e5 has to wait for the right moment.',
      'Extremely theoretical: the difference between ...e5 now and ...e5 a move later decides games.',
    ],
    typicalMistakes: [
      'Playing ...e5 before ...Bg7 is protected and ...Nf6 is developed, so dxe5 simply wins a pawn.',
      'Defending the queenside with pieces instead of pushing ...f5 — the King’s Indian cannot be played passively.',
      'Forgetting the reroute after White plays d5: the knights have to go to e7/d7 to make ...f5 work.',
    ],
    modelGame: {
      white: 'Vladimir Kramnik',
      black: 'Magnus Carlsen',
      year: 2010,
      event: 'Amber Rapid, Nice',
      result: '½–½',
      watch:
        'The Classical King’s Indian with the center closed by d5: the game splits into White’s b4 and c5 on the queenside against Black’s ...Ne7 and ...f5. Neither side ever takes on d4 — the whole game is fought on the wings.',
    },
    milestones: [
      '...g6 and ...Bg7 first, before any center pawn moves.',
      '...d6 and ...O-O, with the rook already earmarked for the f-file.',
      '...e5 played with the bishop protected and ...Nc6/...Nbd7 ready.',
      'After White’s d5: ...Ne7 and ...f5, then ...f4 with ...g5/...h5 behind it.',
    ],
  },

  'nimzo-indian': {
    premise:
      'The Nimzo-Indian argues that White’s big center can be fought with pieces rather than pawns. ...Bb4 pins the knight that guards e4, so White has to spend a move on e3 or a2–a3, and Black gets ...d5 and ...c5 in with a comfortable game. In return for conceding the bishop pair, Black gets the better squares and a long-term target: the doubled c-pawns.',
    tradeoffs: [
      'White gets the bishop pair and often a space advantage; Black’s compensation is structural, not immediate.',
      'The b4 bishop can be kicked by a3, and if Black is careless it ends up traded for nothing.',
      'Two different structures have to be learned — the doubled c-pawns after Bxc3, and the ...d5/...c5 tension — and they play nothing alike.',
    ],
    typicalMistakes: [
      'Trading on c3 without a reason, then finding the bishop pair aimed at your king.',
      'Grabbing the c4 pawn and trying to hold it — the point of the opening is pressure, not material.',
      'Doubling White’s pawns and then not attacking them: the c-pawns are only a weakness if something hits them.',
    ],
    modelGame: {
      white: 'Mikhail Botvinnik',
      black: 'José Raúl Capablanca',
      year: 1938,
      event: 'AVRO Tournament, Netherlands',
      result: '1–0',
      watch:
        'The Rubinstein line: 4.e3 and 5.a3 force ...Bxc3, so White accepts doubled c-pawns in exchange for the bishop pair, then builds the e4–e5 roller. The famous finish begins with 30.Ba3, which drags Black’s queen away from blockading the e-pawn.',
    },
    milestones: [
      '...Bb4 in before White has played a3, with ...d5 following.',
      'Castled short and the b4 bishop still doing a job (or traded at the right moment).',
      '...c5 played to fix d4 as a target, with ...Nc6 and ...b6/...Bb7 behind it.',
      'Rooks and the dark-squared bishop aimed at the doubled c-pawns.',
    ],
  },

  'slav-defense': {
    premise:
      'The Slav argues that d5 can be defended by a pawn without shutting in the bishop. ...c6 holds the center, ...Bf5 develops the problem piece before ...e6, and Black reaches a structure that is solid but not passive. The later ...dxc4 and ...b5 plan buys queenside space at the cost of a tempo, which is why Black waits until White has spent a move on a4.',
    tradeoffs: [
      'The ...c6 move develops nothing, so White gets a free hand in the center while Black spends a tempo on the structure.',
      'The ...dxc4/...b5 plan gives up the center, and the c4 pawn is hard to hold.',
      'Black is solid but cramped on the kingside, with little counterplay if White avoids the trades.',
    ],
    typicalMistakes: [
      'Playing ...e6 before ...Bf5, which turns the Slav into a bad French.',
      'Taking on c4 too early, so White recaptures with the bishop for free and it lands on the a2–g8 diagonal.',
      'Trading on d5 with the c-pawn and then not using the open c-file — that file is the compensation.',
    ],
    modelGame: {
      white: 'Levon Aronian',
      black: 'Magnus Carlsen',
      year: 2014,
      event: '41st Chess Olympiad, Tromsø',
      result: '½–½',
      watch:
        'Black meets a4 with ...Na6 and ...Nb4 to hold the c4 pawn. Watch White push a4–a5 and Black answer ...b6, which opens the a-file and gives the rooks something to fight over.',
    },
    milestones: [
      '...c6 and ...d5 in, with d5 defended by a pawn.',
      '...Bf5 played before ...e6 closes the diagonal.',
      '...Nf6 and ...Nbd7 (or ...e6 first), and the king castled short.',
      '...dxc4 followed by ...b5 only after White has spent a move on a4, with the c-file rook ready.',
    ],
  },
}

/* ------------------------------------------------------- per-move theory */

export interface MoveTheory {
  reason: string
  principle?: PrincipleId
  /** the main line's move at this ply, when the move asked about is a branch */
  alternative?: string
}

interface CuratedMove {
  ply: number
  /** guard: the curated text only applies if the library still plays this SAN */
  san: string
  reason: string
  principle: PrincipleId
}

/**
 * Hand-written reasons for the moves that carry the most theory. Guarded by
 * SAN on purpose: if a line is edited, the wrong explanation can never attach
 * itself to the new move — the rule engine takes over instead.
 */
const CURATED: Record<string, CuratedMove[]> = {
  'italian-game': [
    {
      ply: 0,
      san: 'e4',
      reason:
        'e4 is a claim on the center that costs nothing to defend: d3 and Nf3 both support it later. It also opens both the f1 bishop and the d1 queen, which is why 1.e4 is a developing move as well as a central one.',
      principle: 'center',
    },
    {
      ply: 2,
      san: 'Nf3',
      reason:
        'Nf3 develops toward the center and attacks e5 at the same time, so Black has to answer it. The knight goes first because its best square is never in doubt; the bishop has two or three candidate diagonals.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 4,
      san: 'Bc4',
      reason:
        'Bc4 is the whole idea of the Italian: f7 is defended only by the king, so a bishop on the a2–g8 diagonal is a permanent small threat, and the same bishop covers d5. The pressure is not a threat to win anything — it is a claim on Black’s attention that White can build on for the next twenty moves.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 6,
      san: 'c3',
      reason:
        'c3 prepares d4 as a pawn-supported break, which is the whole point of the Giuoco Pianissimo move order. Played now, c3 also takes b4 and d4 away from Black’s knight and bishop, so d4 can follow without the center being challenged first.',
      principle: 'center',
    },
    {
      ply: 6,
      san: 'b4',
      reason:
        'b4 is the Evans Gambit: a pawn for two tempi and the c3/d4 center. It is a real gambit, not a trap — White gives up a pawn to play d4 and Qb3 with the bishop already on c4, and gets the pawn back only if Black defends badly.',
      principle: 'no-pawn-grabbing',
    },
    {
      ply: 7,
      san: 'Bxb4',
      reason:
        'Taking the pawn is the critical test of the Evans Gambit, not a greedy reflex: Black accepts a pawn for allowing c3 and d4 with tempo. The rule about not grabbing pawns is being deliberately broken, and the bishop has to retreat to a5 or e7 afterwards.',
      principle: 'no-pawn-grabbing',
    },
    {
      ply: 8,
      san: 'c3',
      reason:
        'c3 supports d4 so the center comes with a pawn behind it, and in the Evans Gambit it also hits the bishop on b4 — the same move both builds the center and wins the tempo the gambit paid for.',
      principle: 'center',
    },
    {
      ply: 8,
      san: 'd3',
      reason:
        'd3 is the quiet Italian: it defends e4, keeps the center closed until the king is safe, and meets ...d5 with exd5. The cost is that the c1 bishop has less room, which is why Bf4/Be3 comes later.',
      principle: 'king-safety',
    },
    {
      ply: 10,
      san: 'O-O',
      reason:
        'Castling now, before d4, is the point of the whole move order: the center opens on White’s terms, with the king already tucked away and the rook ready to join the game on e1.',
      principle: 'king-safety',
    },
    {
      ply: 10,
      san: 'Re1',
      reason:
        'Re1 backs the e4 pawn with a piece so it can eventually move or be traded, and it puts the rook on the file that opens first. It is also the move that makes d4 safe, because e4 no longer hangs when the d-pawn advances.',
      principle: 'connect-rooks',
    },
  ],

  'scotch-game': [
    {
      ply: 4,
      san: 'd4',
      reason:
        'd4 challenges e5 immediately, which is the entire Scotch. White is trading the tension away on move three to get an open position while his pieces are better placed than Black’s — the exchange is the plan, not a means to it.',
      principle: 'center',
    },
    {
      ply: 6,
      san: 'Nxd4',
      reason:
        'Recapturing with the knight puts a strong piece on d4 and clears the d-file for the queen. Taking with the queen would keep the file but make the queen a target, and the knight on d4 is exactly the piece Black now has to spend moves attacking.',
      principle: 'center',
    },
    {
      ply: 8,
      san: 'Be3',
      reason:
        'Be3 challenges the bishop on c5 and prepares c3 and Qd2, the standard Scotch setup that supports the d4 knight. It also keeps the c1 bishop outside the pawn chain instead of burying it behind e4.',
      principle: 'every-move-a-job',
    },
    {
      ply: 8,
      san: 'Nxc6',
      reason:
        'Trading on c6 is a structural decision: White gives up the strong d4 knight to give Black doubled c-pawns. It only pays if the resulting e5 push and the bishop pair are worth more than the knight, which is the Mieses Variation bet.',
      principle: 'structure',
    },
    {
      ply: 9,
      san: 'bxc6',
      reason:
        'Recapturing toward the center keeps the extra pawn on the b-file and opens the b-file for the rook, at the cost of doubled c-pawns. Recapturing with the queen would have avoided the doubling but put the queen in front of the rooks.',
      principle: 'structure',
    },
    {
      ply: 10,
      san: 'e5',
      reason:
        'e5 gains space and kicks the f6 knight, which is the compensation White took on c6. It is only good while the pawn can be defended — the moment it becomes a target, the Scottish structure turns against White.',
      principle: 'every-move-a-job',
    },
    {
      ply: 10,
      san: 'c3',
      reason:
        'c3 supports the d4 knight and takes d4 away from Black’s pieces, so the knight cannot be driven off by ...Nc6 or ...Qf6 with tempo.',
      principle: 'center',
    },
    {
      ply: 8,
      san: 'Nc3',
      reason:
        'Nc3 develops the second knight and covers d5 and b5, which is what lets White meet ...Bb4 without losing the center. It completes the minor-piece development before the position opens.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 12,
      san: 'Nc2',
      reason:
        'Nc2 retreats the knight to a square where it still covers e3 and d4 but is no longer a target. Retreating a developed piece is a concession, made here because the knight had run out of good squares in the center.',
      principle: 'one-piece-once',
    },
  ],

  'vienna-game': [
    {
      ply: 2,
      san: 'Nc3',
      reason:
        'Nc3 is played first specifically so f4 stays available: the knight defends e4, which is what makes the coming pawn advance legal. Playing Bc4 first would commit the bishop before White has decided between the gambit and the quiet setup.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 4,
      san: 'f4',
      reason:
        'f4 is the Vienna Gambit: it takes e5 away from Black and opens the f-file for the rook. It also loosens the e1–h4 diagonal, which is the price — the king has to castle before the center opens.',
      principle: 'center',
    },
    {
      ply: 4,
      san: 'g3',
      reason:
        'g3 is the quiet Vienna: the bishop goes to g2 where it controls the long diagonal and supports e4 from a distance. It is the Italian structure with a knight already on c3, which is why it needs almost no theory.',
      principle: 'center',
    },
    {
      ply: 6,
      san: 'fxe5',
      reason:
        'Taking on e5 keeps the extra pawn and plants it on e5, where it cramps Black’s development. The catch is that Black recaptures on e4 with a knight, so White’s big pawn becomes the target and Black’s knight becomes the strong piece.',
      principle: 'structure',
    },
    {
      ply: 6,
      san: 'Bg2',
      reason:
        'Bg2 puts the bishop on the long diagonal, where it defends e4, watches b7, and cannot be attacked by a pawn. Fianchettoing is the cheapest way to fight for the center without occupying it.',
      principle: 'center',
    },
    {
      ply: 8,
      san: 'Nf3',
      reason:
        'Nf3 develops the last minor piece and puts pressure on e5 — defending White’s pawn there in the lines where the gambit keeps it, and attacking Black’s pawn in the lines where White traded it off. Either way it is the move that makes d4 possible, so the center can open while Black is still uncastled.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 10,
      san: 'd4',
      reason:
        'd4 opens the center while Black’s king is still on e8. That is the point of the gambit lines: White accepts a loosened kingside in exchange for the right to open the position at the moment of his choosing.',
      principle: 'center',
    },
    {
      ply: 10,
      san: 'Nf3',
      reason:
        'In the quiet version Nf3 completes the Italian-like setup: knight on f3, bishop on g2, d3 to come, and castling before anything is pushed. It is a deliberate choice not to attack.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 10,
      san: 'Ng5',
      reason:
        'Ng5 aims the knight at f7, which is the weakest point in Black’s camp. In this Allgaier-style position the knight is not really developed — it is a missile, and the game becomes a race between White’s pieces and Black’s defense.',
      principle: 'every-move-a-job',
    },
  ],

  'london-system': [
    {
      ply: 0,
      san: 'd4',
      reason:
        'd4 takes e5 and c5 away from Black and opens the c1 bishop’s diagonal. In the London the pawn is also the anchor for the whole setup: e3 and c3 are played to defend it, not to expand.',
      principle: 'center',
    },
    {
      ply: 2,
      san: 'Nf3',
      reason:
        'Nf3 develops and stops a quick ...e5 kick at the bishop before it has even arrived on f4. Order matters in a system opening: the knight goes first so the setup cannot be disturbed by a pawn move.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 2,
      san: 'Bf4',
      reason:
        'Bf4 is the London bishop, and it has to come before e3 or it is shut inside the pawn chain. From f4 it eyes c7 and covers e5, which is the diagonal that gives the setup its point.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 4,
      san: 'Bf4',
      reason:
        'Bf4 outside the chain is the entire London idea: a bishop that is not blocked by its own pawns is worth more than a bishop on a “better” square behind them. The e3 pawn will close the diagonal, so the bishop leaves first.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 6,
      san: 'e3',
      reason:
        'e3 supports d4 and opens the f1 bishop’s diagonal, which is the only way the bishop gets out once the center is fixed. The cost is a passive light-squared bishop, so it has to be traded or activated later.',
      principle: 'center',
    },
    {
      ply: 10,
      san: 'Nbd2',
      reason:
        'Nbd2 supports the e4 break with a piece and keeps the c-pawn free to go to c3. A pawn on e4 without a knight behind it is just a weakness; with Nbd2 it is a threat.',
      principle: 'center',
    },
    {
      ply: 8,
      san: 'h3',
      reason:
        'h3 is prophylaxis: it takes g4 away from Black’s bishop and knight, so the f4 bishop cannot be pinned or traded by ...Bg4. It is a wasted-looking move that stops a real plan, which is what prophylaxis always looks like.',
      principle: 'every-move-a-job',
    },
    {
      ply: 12,
      san: 'Bg3',
      reason:
        'Bg3 keeps the bishop on the h2–b8 diagonal after ...Bd6 challenges it. Trading on d6 would hand Black the bishop pair and leave the dark squares around the king weak, so the bishop sidesteps instead.',
      principle: 'structure',
    },
    {
      ply: 10,
      san: 'c3',
      reason:
        'c3 gives d4 a second defender and prepares the queen’s route to b3 or c2. In a system opening like this, small structural moves like c3 are what hold the whole setup together.',
      principle: 'structure',
    },
  ],

  'queens-gambit': [
    {
      ply: 2,
      san: 'c4',
      reason:
        'c4 offers a pawn to challenge d5. It is not really a sacrifice: if Black takes, White recaptures with the bishop and gets the center for free; if Black declines, the tension on d5 stays and White keeps the initiative.',
      principle: 'center',
    },
    {
      ply: 4,
      san: 'Nc3',
      reason:
        'Nc3 defends the c-pawn and supports the e4 break, which is the move the whole opening is building toward. It develops and prepares a central pawn advance at the same time.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 6,
      san: 'Bg5',
      reason:
        'Bg5 pins the f6 knight and increases the pressure on d5, which is doing two jobs with one move. The bishop should only be traded for that knight when the trade improves the structure — otherwise it is the best piece on the board.',
      principle: 'every-move-a-job',
    },
    {
      ply: 6,
      san: 'cxd5',
      reason:
        'Trading on d5 fixes the structure: White gets a half-open c-file and a fixed target on d5 in exchange for releasing the tension. In the Exchange Variation that fixed target is the whole plan.',
      principle: 'structure',
    },
    {
      ply: 7,
      san: 'dxc4',
      reason:
        'Taking on c4 wins a pawn but concedes the center and lets White recapture with the bishop. The pawn is not the point — it costs White a tempo to regain it, and that tempo is Black’s compensation.',
      principle: 'no-pawn-grabbing',
    },
    {
      ply: 7,
      san: 'exd5',
      reason:
        'Recapturing on d5 keeps a pawn in the center and gives Black a symmetrical structure. Symmetry is comfortable to defend but offers few winning chances, which is the trade Black is making in the Exchange Variation.',
      principle: 'structure',
    },
    {
      ply: 8,
      san: 'a4',
      reason:
        'a4 stops ...b5 before Black can play it, which is the move that would hold the c4 pawn and free the bishop. Preventing a resource is cheaper than answering it.',
      principle: 'every-move-a-job',
    },
    {
      ply: 12,
      san: 'Bxc4',
      reason:
        'Recapturing with the bishop puts it on the a2–g8 diagonal, where it eyes f7 and supports e4 later. Recapturing with the queen would block the c-file and put the strongest piece where the rooks want to go.',
      principle: 'knights-before-bishops',
    },
  ],

  'english-opening': [
    {
      ply: 0,
      san: 'c4',
      reason:
        'c4 controls d5 from the side, which takes the most natural central break away from Black before a pawn commits. d4 and e4 are still available, so White chooses the pawn structure later instead of now.',
      principle: 'center',
    },
    {
      ply: 2,
      san: 'Nc3',
      reason:
        'Nc3 supports e4 and b5, the two pushes the English is built around. The knight goes first because it commits White to nothing and keeps the bishop’s diagonal open.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 4,
      san: 'g3',
      reason:
        'g3 prepares the fianchetto. A bishop on g2 fights for the center from a distance — it hits d5, b7 and the whole queenside — and it cannot be dislodged by a pawn, which is why the English reaches for it almost every game.',
      principle: 'center',
    },
    {
      ply: 6,
      san: 'Bg2',
      reason:
        'Bg2 is the point of the setup: the long diagonal is worth more than any single central square because it cannot be blocked without weakening something. From g2 the bishop supports e4 and d5 simultaneously.',
      principle: 'center',
    },
    {
      ply: 8,
      san: 'cxd5',
      reason:
        'Trading on d5 opens the long diagonal for the g2 bishop, which is the reason White provoked the tension in the first place. The pawn trade is not about material; it is about clearing the highway.',
      principle: 'structure',
    },
    {
      ply: 8,
      san: 'd4',
      reason:
        'd4 claims the center now that the pieces can support it — in the fianchetto lines the g2 bishop covers the squares around it, and in the e4 lines the knight on f3 does. The English waits for exactly this moment: the pawn structure is chosen after Black has committed his.',
      principle: 'center',
    },
    {
      ply: 4,
      san: 'e4',
      reason:
        'e4 turns the English into a King’s Indian with colors reversed: a broad center supported by pieces. It is a commitment, and Black’s answer is always the same — ...d6 followed by ...e5.',
      principle: 'center',
    },
    {
      ply: 10,
      san: 'Nxd4',
      reason:
        'Recapturing on d4 with the knight centralises it and keeps the pawn structure intact. Recapturing with a pawn would have given Black an easy target on the half-open c-file.',
      principle: 'structure',
    },
    {
      ply: 10,
      san: 'Be2',
      reason:
        'Be2 develops the bishop to a modest but safe square: it is not exposed to pawns, it keeps the option of Bd3 or Bf3 later, and it does not commit the bishop before Black shows what the center will look like. In these King’s Indian–style positions the light-squared bishop often waits for black’s ...e5 before choosing a diagonal.',
      principle: 'knights-before-bishops',
    },
  ],

  'ruy-lopez': [
    {
      ply: 4,
      san: 'Bb5',
      reason:
        'Bb5 pressures the knight that defends e5, so Black has to decide how e5 will be defended. The bishop is not threatening to win a pawn — it is asking a question whose answer determines Black’s whole setup.',
      principle: 'every-move-a-job',
    },
    {
      ply: 6,
      san: 'Ba4',
      reason:
        'Retreating to a4 keeps the bishop on a diagonal from which it can drop back to b3, where it eyes f7 and stays out of reach of ...b5. Moving a piece twice is a concession, but ...a6 had to be answered somehow, and a4 keeps the option open.',
      principle: 'one-piece-once',
    },
    {
      ply: 8,
      san: 'O-O',
      reason:
        'Castling before the center opens is the Ruy Lopez in one move: White’s advantage is small and permanent, so there is no reason to leave the king in the middle while it is being built.',
      principle: 'king-safety',
    },
    {
      ply: 10,
      san: 'Re1',
      reason:
        'Re1 defends e4 with a piece, which frees the bishop from that job and lets d4 be played without dropping the e-pawn. It also puts the rook on the file that will open first.',
      principle: 'connect-rooks',
    },
    {
      ply: 12,
      san: 'Bb3',
      reason:
        'Bb3 is the standard retreat: the bishop keeps the a2–g8 diagonal and eyes f7, and ...b5 no longer attacks it. Two retreats look like wasted tempi, but the bishop is still on the one diagonal that matters, and a later ...Na5 has to be spent by Black to challenge it.',
      principle: 'one-piece-once',
    },
    {
      ply: 14,
      san: 'c3',
      reason:
        'c3 prepares d4 as a supported break and takes d4 away from Black’s knight. Without c3, d4 would leave the e4 pawn hanging after ...exd4.',
      principle: 'center',
    },
    {
      ply: 7,
      san: 'Nxe4',
      reason:
        'Taking on e4 is the Open Ruy: Black accepts an isolated pawn and open lines to get rid of White’s center. The knight will be driven back with d4, so the pawn is a temporary guest, not a gain.',
      principle: 'no-pawn-grabbing',
    },
    {
      ply: 12,
      san: 'dxe5',
      reason:
        'Taking on e5 restores the material and leaves Black with doubled c-pawns after ...dxc6, while White keeps the extra central pawn. That structural edge — not a quick tactic — is what the Open Ruy is played for.',
      principle: 'structure',
    },
    {
      ply: 6,
      san: 'd4',
      reason:
        'd4 is the sharp treatment: White grabs the center before Black has finished developing. The risk is that the center opens while White’s own king is still on e1.',
      principle: 'center',
    },
  ],

  'caro-kann': [
    {
      ply: 1,
      san: 'c6',
      reason:
        '...c6 prepares ...d5 with pawn support, which is the whole opening. The point is that d5 will be defended by a pawn rather than a piece, so no black piece is tied down to it.',
      principle: 'center',
    },
    {
      ply: 3,
      san: 'd5',
      reason:
        '...d5 hits e4 before White can build a big center, and it is safe because c6 defends it. Striking at the center while it is still small is the cheapest way to stop it becoming big.',
      principle: 'center',
    },
    {
      ply: 5,
      san: 'dxe4',
      reason:
        'Trading on e4 removes White’s central pawn and opens the c8 bishop’s diagonal. The trade is safe because Black can meet Nxe4 with ...Bf5 and gain a tempo on the knight.',
      principle: 'structure',
    },
    {
      ply: 7,
      san: 'Bf5',
      reason:
        '...Bf5 develops the problem bishop outside the pawn chain before ...e6 closes the door. This single move is the difference between the Caro-Kann and the French: in the French this bishop never gets out.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 8,
      san: 'Ng3',
      reason:
        'Retreating the knight to g3 does not lose a tempo so much as win one: it attacks the f5 bishop and forces it to g6, where it is a target for h4–h5 later.',
      principle: 'one-piece-once',
    },
    {
      ply: 9,
      san: 'Bg6',
      reason:
        '...Bg6 keeps the bishop on the h7–b1 diagonal while stepping out of the knight’s attack. The bishop is safe here but passive, which is why White plays h4–h5 to force the issue.',
      principle: 'one-piece-once',
    },
    {
      ply: 4,
      san: 'e5',
      reason:
        'The advance variation closes the center and gains space, but it also gives Black a fixed target on d4. White’s plan is f4–f5 on the kingside, Black’s is ...c5 against the base of the chain.',
      principle: 'center',
    },
    {
      ply: 9,
      san: 'c5',
      reason:
        '...c5 is the standard strike against the advance: it hits d4, the base of White’s chain, before White can organize f4–f5. Attacking the base rather than the head is how a cramped position gets freed.',
      principle: 'center',
    },
    {
      ply: 12,
      san: 'h4',
      reason:
        'h4 gains space and prepares h5 to hit the g6 bishop, which has no good retreat. Space on the wing is only worth something if it attacks a piece — here it does.',
      principle: 'every-move-a-job',
    },
  ],

  'french-defense': [
    {
      ply: 1,
      san: 'e6',
      reason:
        '...e6 prepares ...d5 with a pawn and keeps the position closed, which is exactly what Black wants: a locked center means the play moves to the wings, where Black’s counterplay is ...c5.',
      principle: 'center',
    },
    {
      ply: 3,
      san: 'd5',
      reason:
        '...d5 challenges e4 immediately. Accepting a slightly cramped position is the price of fixing White’s pawns on e5 and d4, which then become permanent targets.',
      principle: 'center',
    },
    {
      ply: 9,
      san: 'c5',
      reason:
        '...c5 is the French counterattack: it hits the base of White’s chain on d4 rather than the head on e5. Attack the base and the whole chain loses its support.',
      principle: 'center',
    },
    {
      ply: 9,
      san: 'Qb6',
      reason:
        '...Qb6 adds a second attacker to d4 and eyes b2, which is the standard French queenside build-up. The queen comes out early because it has a concrete target, which is the only justification for breaking the general rule.',
      principle: 'every-move-a-job',
    },
    {
      ply: 11,
      san: 'Nc6',
      reason:
        '...Nc6 adds a second attacker to d4, alongside the c5 pawn, and develops at the same time. Piling up on the base of White’s chain is the whole French plan: eventually the defenders run out.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 6,
      san: 'e5',
      reason:
        'e5 gains space and fixes the pawn chain, which determines where both sides will play for the rest of the game. It is a commitment: the pawn on e5 can never retreat, so Black gets a target on d4 forever.',
      principle: 'structure',
    },
    {
      ply: 7,
      san: 'Nfd7',
      reason:
        'Retreating the knight to d7 clears f6 for the other knight and prepares ...c5 and ...f6 against e5. In a closed position the knight’s route matters more than its square.',
      principle: 'one-piece-once',
    },
    {
      ply: 15,
      san: 'Bc5',
      reason:
        '...Bc5 aims at the king and supports ...f6 or ...Bg5 later. Bishops belong on the long diagonal in these structures, and this one is the piece that makes ...f6 playable.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 4,
      san: 'exd5',
      reason:
        'Trading on d5 is the Exchange Variation: it relieves the cramp and gives Black an isolated pawn, at the cost of releasing the tension that made White’s space useful.',
      principle: 'structure',
    },
  ],

  'sicilian-najdorf': [
    {
      ply: 1,
      san: 'c5',
      reason:
        '...c5 swaps a wing pawn for a center pawn, which is a good deal: Black gets a half-open c-file and a structural edge that lasts into the endgame, while White’s extra center pawn becomes a target rather than an asset.',
      principle: 'structure',
    },
    {
      ply: 5,
      san: 'cxd4',
      reason:
        'Taking on d4 fixes the trade while White’s knight has to recapture. The resulting structure — Black’s half-open c-file against White’s extra e-pawn — is the argument the whole Sicilian makes.',
      principle: 'structure',
    },
    {
      ply: 9,
      san: 'a6',
      reason:
        '...a6 is the Najdorf move: it takes b5 away from White’s knight and bishop and prepares ...e5 without allowing Nb5. Small prophylactic moves like this are what let Black spend the next ten moves on the queenside.',
      principle: 'every-move-a-job',
    },
    {
      ply: 11,
      san: 'e5',
      reason:
        '...e5 hits the knight on d4 and claims the key central square. It works here because ...a6 has already stopped Nb5, so the knight has to retreat rather than find a better square.',
      principle: 'center',
    },
    {
      ply: 12,
      san: 'Nb3',
      reason:
        'The knight retreats because ...e5 took its square and ...a6 took b5. Retreating a piece that has been kicked is not a loss of tempo — it is the cost of Black’s plan, and White has to find a new route for it.',
      principle: 'one-piece-once',
    },
    {
      ply: 13,
      san: 'Be6',
      reason:
        '...Be6 develops and covers d5, the square White’s pieces most want to use. In the Najdorf the light-squared bishop is often the best piece, because it is the one that can reach both wings.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 14,
      san: 'f3',
      reason:
        'f3 is the English Attack: it supports e4, prepares g4, and prepares Qd2 and O-O-O. White is committing to opposite-side castling and a kingside pawn storm, which is a race rather than a plan.',
      principle: 'king-safety',
    },
    {
      ply: 10,
      san: 'Bg5',
      reason:
        'Bg5 pins the f6 knight and pressures d8/d5, which is the sharpest way to slow Black’s ...e5. The bishop is committed to a fight for the dark squares, so it must not be traded off cheaply.',
      principle: 'every-move-a-job',
    },
    {
      ply: 12,
      san: 'f4',
      reason:
        'f4 grabs kingside space and prepares e5 or f5 to open lines against Black’s king. It also weakens e3, which is the price of every pawn storm.',
      principle: 'king-safety',
    },
    {
      ply: 13,
      san: 'b5',
      reason:
        '...b5 starts the queenside expansion that justifies the whole Najdorf setup: the b-pawn gains space, hits the c4 bishop, and opens the b-file behind it. In opposite-side castling races, the fastest pawn wins.',
      principle: 'every-move-a-job',
    },
  ],

  'scandinavian-defense': [
    {
      ply: 1,
      san: 'd5',
      reason:
        '...d5 challenges e4 on move one, before White can defend it with a piece. The trade is the point: Black gets a compact position and a known structure in exchange for a slightly exposed queen.',
      principle: 'center',
    },
    {
      ply: 3,
      san: 'Qxd5',
      reason:
        'Recapturing with the queen restores material and keeps the structure compact, but it breaks the usual rule about early queens for a reason: the position is simple enough that the lost tempi are affordable.',
      principle: 'no-pawn-grabbing',
    },
    {
      ply: 5,
      san: 'Qa5',
      reason:
        '...Qa5 puts the queen on the a5–e1 diagonal where it eyes e1 and stays out of range of Nc3 and d4 tempi. A queen that has to move should move to a square where it is doing something.',
      principle: 'every-move-a-job',
    },
    {
      ply: 5,
      san: 'Qd6',
      reason:
        '...Qd6 keeps the queen central and defends the d5/e6 complex, which is safer than it looks once ...c6 and ...e6 are in. The risk is that Nc3 and Nb5 ideas gain tempo, so the retreat has to be chosen carefully.',
      principle: 'every-move-a-job',
    },
    {
      ply: 9,
      san: 'c6',
      reason:
        '...c6 builds a solid triangle with d5 and e6 and gives the queen a retreat on c7. Structure first, activity later is the Scandinavian’s whole approach.',
      principle: 'structure',
    },
    {
      ply: 10,
      san: 'Bc4',
      reason:
        'Bc4 develops on the diagonal that points at f7 and supports the e4/d5 tension. For White, the extra tempi gained against the queen are only worth something if they turn into development.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 11,
      san: 'Bf5',
      reason:
        '...Bf5 develops the problem bishop outside the pawn chain, before ...e6 can shut it in. Even in a low-theory opening, that one move order is worth remembering.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 4,
      san: 'd4',
      reason:
        'd4 claims the center and opens the c1 bishop. Against the early queen it often comes with tempo, and that tempo is the whole compensation White gets for facing the sortie.',
      principle: 'center',
    },
    {
      ply: 6,
      san: 'Nf3',
      reason:
        'Nf3 develops and prepares d4, which will come with tempo on the queen. Against an early queen the plan is always the same: develop with threats and make the queen move again.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 3,
      san: 'Nf6',
      reason:
        'Meeting the pawn with a knight keeps the structure intact and develops at the same time. It gives White a free hand on d4, which is the trade Black makes for a piece in the center rather than a queen there.',
      principle: 'knights-before-bishops',
    },
  ],

  'kings-indian-defense': [
    {
      ply: 3,
      san: 'g6',
      reason:
        '...g6 prepares the fianchetto before a single center pawn moves. The bishop on g7 is the piece that makes ...e5 possible, so it goes up before the center is defined.',
      principle: 'center',
    },
    {
      ply: 5,
      san: 'Bg7',
      reason:
        'Bg7 puts the bishop on the long diagonal where it supports ...e5 and ...c5 from a distance. A fianchettoed bishop cannot be attacked by pawns, which is why it is the ideal piece for letting White build a big center.',
      principle: 'center',
    },
    {
      ply: 11,
      san: 'e5',
      reason:
        '...e5 strikes at the center as soon as the bishop on g7 is protected. This is the King’s Indian’s whole argument: the big white center is a target, and the moment of attack is chosen by Black.',
      principle: 'center',
    },
    {
      ply: 9,
      san: 'O-O',
      reason:
        'Castling early is essential here: Black is about to open the center with ...e5, and the king must be off the e-file before that happens. In the King’s Indian the king is safe on g8 and the rook belongs on the f-file.',
      principle: 'king-safety',
    },
    {
      ply: 14,
      san: 'd5',
      reason:
        'd5 closes the center and gains space, which shifts the game to the wings. It also gives Black a clear plan: ...Ne7 and ...f5, with the attack on the kingside.',
      principle: 'structure',
    },
    {
      ply: 15,
      san: 'Ne7',
      reason:
        '...Ne7 clears the way for ...f5 and reroutes the knight toward the kingside. When White plays d5, the knights have to move — the pawn chain decides where they can go.',
      principle: 'one-piece-once',
    },
    {
      ply: 13,
      san: 'Nh5',
      reason:
        '...Nh5 is the standard route in the Sämisch: the knight goes to h5 to support ...f5 and later lands on f4. It is not “developed” in the textbook sense, but it is doing the job the position needs.',
      principle: 'every-move-a-job',
    },
    {
      ply: 8,
      san: 'f3',
      reason:
        'f3 supports e4 and prepares Be3 and Qd2, which is the Sämisch setup. It also takes g4 away from Black’s pieces, which matters once ...f5 and ...f4 start.',
      principle: 'center',
    },
    {
      ply: 6,
      san: 'e4',
      reason:
        'e4 builds the big center that the King’s Indian invites. White gets space; the question is whether the center can be held once Black plays ...e5 and ...f5.',
      principle: 'center',
    },
  ],

  'nimzo-indian': [
    {
      ply: 3,
      san: 'e6',
      reason:
        '...e6 keeps every option open and clears the way for ...Bb4. It also prepares ...d5, which is the move that will challenge White’s center once the bishop has done its work.',
      principle: 'every-move-a-job',
    },
    {
      ply: 5,
      san: 'Bb4',
      reason:
        '...Bb4 pins the knight that guards e4, so White has to spend a move on e3 or a3 before the center is finished. This bishop is not just a pin — it is a fight for the e4 square, and e4 decides the opening.',
      principle: 'every-move-a-job',
    },
    {
      ply: 9,
      san: 'd5',
      reason:
        '...d5 challenges the center now that the knight on c3 is pinned and cannot comfortably support e4. The order is the point: the pin comes first, the pawn strike second.',
      principle: 'center',
    },
    {
      ply: 11,
      san: 'c5',
      reason:
        '...c5 puts pressure on d4 so White spends the middlegame defending instead of attacking. In the Nimzo the dark-squared bishop and the c-pawn are the two pieces that do the work.',
      principle: 'center',
    },
    {
      ply: 6,
      san: 'e3',
      reason:
        'e3 is the modest answer to the pin: it supports d4 and opens the f1 bishop’s diagonal without weakening the queenside. The alternative, a3, spends a tempo but gains the bishop pair.',
      principle: 'center',
    },
    {
      ply: 6,
      san: 'Qc2',
      reason:
        'Qc2 is the classical answer to the pin: the queen defends the c3 knight, so ...Bxc3 can be met with Qxc3 without doubling the pawns, and it prepares e4 — the move that punishes a bishop that has wandered to b4.',
      principle: 'every-move-a-job',
    },
    {
      ply: 6,
      san: 'Nf3',
      reason:
        'Nf3 develops toward the center and prepares to meet ...Bxc3 with bxc3, keeping the pawn mass intact. Knights before bishops again: the knight’s square is obvious, the bishop’s is not.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 7,
      san: 'b6',
      reason:
        '...b6 prepares ...Bb7, where the bishop controls the long diagonal and the e4 square. In the Nimzo the light-squared bishop is the piece that has to find a job, because the dark-squared one already has one.',
      principle: 'center',
    },
    {
      ply: 7,
      san: 'O-O',
      reason:
        'Castling before the center resolves is the standard Nimzo decision: Black’s king is safer on g8 than in the middle, and the rook can go to c8 or e8 depending on which file opens.',
      principle: 'king-safety',
    },
  ],

  'slav-defense': [
    {
      ply: 3,
      san: 'c6',
      reason:
        '...c6 defends d5 with a pawn and keeps the c8 bishop’s diagonal open, which is the Slav trick. The French defends d5 with ...e6 and pays for it with a bishop that never gets out.',
      principle: 'structure',
    },
    {
      ply: 7,
      san: 'dxc4',
      reason:
        'Taking on c4 wins a pawn and lures White’s bishop to c4, where it can be hit later by ...b5. The pawn is not the prize — the tempo White spends regaining it is.',
      principle: 'no-pawn-grabbing',
    },
    {
      ply: 9,
      san: 'Bf5',
      reason:
        '...Bf5 gets the bishop outside the chain before ...e6 closes it in. This is the move that makes the Slav a better French: the problem piece is solved before the door shuts.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 11,
      san: 'e6',
      reason:
        '...e6 completes the c6/d5/e6 triangle and supports d5. It is played now, not earlier, because the light-squared bishop is already out (or already traded) — that move order is the whole difference between the Slav and the French.',
      principle: 'structure',
    },
    {
      ply: 8,
      san: 'a4',
      reason:
        'a4 stops ...b5 before it can be played, which is the move that would hold the c4 pawn and free Black’s position. Preventing the freeing move is cheaper than answering it.',
      principle: 'every-move-a-job',
    },
    {
      ply: 12,
      san: 'Bxc4',
      reason:
        'Recapturing on c4 puts the bishop on the a2–g8 diagonal, where it eyes f7 and supports e4 later. The bishop has taken two moves to get there, but it is now on the right diagonal.',
      principle: 'one-piece-once',
    },
    {
      ply: 4,
      san: 'cxd5',
      reason:
        'Trading on d5 is the Exchange Slav: it gives White a symmetrical structure and a half-open c-file. Symmetry is safe but drawish, which is why many players prefer the tension.',
      principle: 'structure',
    },
    {
      ply: 4,
      san: 'Nc3',
      reason:
        'Nc3 supports e4 and defends the c4 pawn, so White gets both central pushes without spending a tempo on a3. Developing toward the center and defending a wing pawn at once is the standard Slav trade.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 9,
      san: 'Nbd7',
      reason:
        '...Nbd7 supports ...e5 and ...c5 and keeps the c8 bishop’s diagonal clear. The knight goes to d7 rather than c6 because c6 is where the pawn already is.',
      principle: 'knights-before-bishops',
    },
    {
      ply: 13,
      san: 'Bb4',
      reason:
        '...Bb4 pins the c3 knight and fights for e4, which is the square that decides most Slav middlegames. Pinning before trading is the standard way to make a bishop count.',
      principle: 'every-move-a-job',
    },
  ],
}

/* ---------------------------------------------------------- move replays */

const CENTRAL = new Set(['d4', 'e4', 'd5', 'e5'])
const SEMI_CENTRAL = new Set(['c4', 'f4', 'c5', 'f5'])
const FILES = 'abcdefgh'

interface MoveFacts {
  san: string
  color: 'w' | 'b'
  piece: string
  from: string
  to: string
  captured?: string
  castle: boolean
  /** true when this exact piece has already moved in this line */
  repeat: boolean
  /** true when the piece moves backwards (toward its own side) */
  retreat: boolean
  /** a pawn move that now attacks an enemy pawn (a break, offering the trade) */
  pawnBreak: boolean
  /** a pawn move whose destination is defended by another friendly pawn */
  pawnSupported: boolean
  /** a pawn move that attacks an enemy piece from its new square */
  attacksPiece: boolean
  /** squares in the opponent's half the moved piece now attacks */
  attacks: string[]
  /** enemy pieces the moved piece now attacks, as "bishop on b5" */
  hits: string[]
  /** this capture lands on the square the opponent just moved to */
  recapture: boolean
  ply: number
}

const PIECE_NAME: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}

/** "a, b and c" — used inside reason strings. */
const joinList = (items: string[]): string => {
  if (items.length === 0) return ''
  if (items.length === 1) return items[0]
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

const normalise = (san: string) =>
  san
    .replace(/[+#!?]+$/g, '')
    .replace(/0/g, 'O')
    .trim()

/** `e4` -> { file: 4, rank: 3 } using 0-based file and rank */
const parseSquare = (sq: string) => ({
  file: FILES.indexOf(sq[0]),
  rank: Number(sq[1]) - 1,
})

/** squares a pawn on `sq` attacks, given the color that owns it */
const pawnTargets = (sq: string, color: 'w' | 'b') => {
  const { file, rank } = parseSquare(sq)
  const step = color === 'w' ? 1 : -1
  const out: string[] = []
  for (const df of [-1, 1]) {
    const f = file + df
    const r = rank + step
    if (f >= 0 && f <= 7 && r >= 0 && r <= 7) out.push(`${FILES[f]}${r + 1}`)
  }
  return out
}

/**
 * Replay every library line once and index the moves by `<openingId>:<ply>`.
 * `repeat` is tracked with piece identity (square -> id), so "the same knight
 * moved twice" means exactly that, not "two different knights were developed".
 */
let moveIndex: Map<string, MoveFacts[]> | null = null

const buildIndex = () => {
  const index = new Map<string, MoveFacts[]>()
  if (moveIndex) return moveIndex
  for (const opening of OPENINGS) {
    for (const line of opening.lines) {
      const chess = new Chess()
      const ids = new Map<string, number>()
      const counts = new Map<number, number>()
      let lastTo: string | null = null
      let lastWasCapture = false
      let nextId = 1
      const sans = line.trim().split(/\s+/).filter(Boolean)
      sans.forEach((san, ply) => {
        let move
        try {
          move = chess.move(san)
        } catch {
          return
        }
        if (!move) return
        const id = ids.get(move.from) ?? nextId++
        ids.delete(move.from)
        ids.set(move.to, id)
        const seen = counts.get(id) ?? 0
        counts.set(id, seen + 1)
        const { file: fromFile, rank: fromRank } = parseSquare(move.from)
        const { file: toFile, rank: toRank } = parseSquare(move.to)

        // Board facts that the classifier needs: is this pawn move a break
        // (landing beside an enemy pawn), is the pawn supported by a friendly
        // pawn, and does the piece now attack anything.
        const enemy = move.color === 'w' ? 'b' : 'w'
        // A recapture means the opponent's *capture* happened on this very
        // square on the previous ply. Merely moving onto the square the
        // opponent just left (…c4, dxc4) is a pawn offer being accepted, not a
        // recapture, and it deserves different theory.
        const recapture = Boolean(move.captured) && lastTo === move.to && lastWasCapture
        lastTo = move.to
        lastWasCapture = Boolean(move.captured)

        let pawnBreak = false
        let pawnSupported = false
        if (move.piece === 'p') {
          // A break is a pawn move that puts an enemy pawn under attack — the
          // offer to trade that resolves a blocked structure.
          for (const target of pawnTargets(move.to, move.color)) {
            const hit = chess.get(target as never)
            if (hit && hit.color === enemy && hit.type === 'p') pawnBreak = true
          }
          const backRank = move.color === 'w' ? toRank - 1 : toRank + 1
          for (const df of [-1, 1]) {
            const f = toFile + df
            if (f < 0 || f > 7 || backRank < 0 || backRank > 7) continue
            const behind = chess.get(`${FILES[f]}${backRank + 1}` as never)
            if (behind && behind.color === move.color && behind.type === 'p') pawnSupported = true
          }
        }
        // What the moved piece attacks from its new square. Asking
        // `attackers(square)` for every square is exact, unlike reading
        // `attackers(to)`, which also counts defenders of the mover's square.
        const attacks: string[] = []
        const hits: string[] = []
        for (let f = 0; f < 8; f++) {
          for (let r = 0; r < 8; r++) {
            const sq = `${FILES[f]}${r + 1}`
            if (!chess.attackers(sq as never, move.color).includes(move.to)) continue
            const occupant = chess.get(sq as never)
            if (occupant && occupant.color === enemy) {
              hits.push(`the ${PIECE_NAME[occupant.type] ?? 'piece'} on ${sq}`)
            }
            const inEnemyHalf = move.color === 'w' ? r >= 4 : r <= 3
            if (inEnemyHalf || CENTRAL.has(sq)) attacks.push(sq)
          }
        }
        const attacksPiece = hits.length > 0

        const facts: MoveFacts = {
          san: move.san,
          color: move.color,
          piece: move.piece,
          from: move.from,
          to: move.to,
          captured: move.captured,
          castle: move.isKingsideCastle() || move.isQueensideCastle(),
          repeat: seen > 0,
          retreat: move.color === 'w' ? toRank < fromRank : toRank > fromRank,
          pawnBreak,
          pawnSupported,
          attacksPiece,
          attacks,
          hits,
          recapture,
          ply,
        }
        void fromFile
        const key = `${opening.id}:${ply}`
        const list = index.get(key)
        if (list) list.push(facts)
        else index.set(key, [facts])
      })
    }
  }
  moveIndex = index
  return index
}

/** The main line's move at a ply, used to flag branch-only moves. */
const mainSanAt = (openingId: string, ply: number): string | undefined => {
  const opening = OPENINGS.find((o) => o.id === openingId)
  const line = opening?.lines[0]
  if (!line) return undefined
  return line.trim().split(/\s+/).filter(Boolean)[ply]
}

const curatedFor = (openingId: string, ply: number, san?: string) => {
  const list = CURATED[openingId]
  if (!list) return null
  const wanted = san ? normalise(san) : undefined
  return (
    list.find((c) => c.ply === ply && (!wanted || normalise(c.san) === wanted)) ?? null
  )
}

const factsFor = (openingId: string, ply: number, san?: string): MoveFacts | null => {
  const list = buildIndex().get(`${openingId}:${ply}`)
  if (!list || list.length === 0) return null
  if (!san) return list[0]
  const wanted = normalise(san)
  return list.find((f) => normalise(f.san) === wanted) ?? null
}

/* --------------------------------------------------------------- the rules */

interface Explained {
  reason: string
  principle: PrincipleId
}

const pieceName = (p: string) => PIECE_NAME[p] ?? 'piece'

/**
 * Turn one move into theory. Every branch here is a claim about the move that
 * was actually played — the piece, the square, the capture — so the explanation
 * is true of that move even when it is a branch only one line reaches.
 */
const explain = (f: MoveFacts): Explained => {
  const { san, to, piece, color, captured } = f
  const ownPawnTargets = piece === 'p' ? pawnTargets(to, color) : []
  const covered = f.attacks.length ? ` It now covers ${joinList(f.attacks.slice(0, 3))}.` : ''
  const threat = f.hits.length
    ? ` It attacks ${joinList([...new Set(f.hits)].slice(0, 2))}.`
    : ''

  if (f.castle) {
    return {
      principle: 'king-safety',
      reason: `${san} tucks the king behind a pawn and brings a rook toward the center in the same move. It is the only move that develops a piece and shelters the king at once, which is why it is worth playing before the center opens rather than after.`,
    }
  }

  if (piece === 'p') {
    const centralTo = CENTRAL.has(to)
    const semiTo = SEMI_CENTRAL.has(to)

    if (captured) {
      if (f.recapture && captured === 'p') {
        return {
          principle: 'structure',
          reason: `${san} recaptures on ${to}. That is the structural pay-off for the trade: a pawn arrives there, one file half-opens, and the squares the captured pawn used to cover change hands.`,
        }
      }
      if (f.recapture) {
        return {
          principle: 'structure',
          reason: `${san} recaptures the ${pieceName(captured)} on ${to}, so the exchange is settled immediately rather than leaving a pawn hanging. The structure is what it is now — the question is whether the new pawn on ${to} can be defended.`,
        }
      }
      if (captured !== 'p') {
        return {
          principle: 'structure',
          reason: `${san} takes a ${pieceName(captured)} on ${to} with a pawn, which changes the material balance and the pawn skeleton at once. The pawn is now somewhere it may not be able to stay, so the second half of the calculation is whether it can be defended.`,
        }
      }
      if (centralTo) {
        return {
          principle: 'center',
          reason: `${san} settles the central tension by taking on ${to}. Whoever captures first chooses the structure: one file half-opens and a pawn arrives on ${to}, so the trade is a decision about the rest of the game rather than a gain of material.`,
        }
      }
      return {
        principle: 'structure',
        reason: `${san} takes on ${to}. The pawn is not the prize — the point is which file opens, which pawn ends up doubled, and which squares in front of the new pawn are no longer defended.`,
      }
    }

    if (centralTo) {
      return {
        principle: 'center',
        reason: `${san} plants a pawn on ${to}, from where it covers ${joinList(ownPawnTargets)} and takes those squares away from the opponent’s pieces. A central pawn is the cheapest space on the board: worth keeping while something can defend it, worth trading the moment nothing can.`,
      }
    }

    if (semiTo) {
      return {
        principle: 'center',
        reason: `${san} is a central pawn move from the side: from ${to} the pawn takes ${joinList(ownPawnTargets)} away from the opponent’s pieces. A pawn on c4/c5 or f4/f5 fights for the center without standing on it, which is why it is harder to attack than a pawn on d4 — and it prepares to hit the pawn in front of it.`,
      }
    }

    if (f.repeat) {
      return {
        principle: 'one-piece-once',
        reason: `${san} advances the same pawn a second time. A pawn that moves twice has to buy something concrete — a new square taken, a weakness fixed, or a break prepared — because the square it left behind is weakened for the rest of the game.${covered}`,
      }
    }

    if (f.pawnBreak) {
      return {
        principle: 'structure',
        reason: `${san} is a pawn break: from ${to} it puts an enemy pawn under attack and offers the trade. A break is how a blocked position gets resolved, and whoever takes first chooses which file opens — so it is a structural decision, not just a push.`,
      }
    }

    if (f.attacksPiece) {
      return {
        principle: 'every-move-a-job',
        reason: `${san} gains a square and attacks a piece from ${to}.${threat} A pawn is the cheapest attacker on the board: the piece has to move, and the pawn has already got the square for free.`,
      }
    }

    if (to === 'g3' || to === 'g6') {
      return {
        principle: 'center',
        reason: `${san} prepares the fianchetto, so the bishop can go to ${to[0] === 'g' && to[1] === '3' ? 'g2' : 'g7'} and fight for the center from the long diagonal. A fianchettoed bishop cannot be attacked by pawns, which is why the pawn move is worth a tempo here.${covered}`,
      }
    }

    if (to === 'b3' || to === 'b6') {
      return {
        principle: 'center',
        reason: `${san} takes c4/c3 away from the opponent’s pieces and prepares a queenside fianchetto. Wing pawn moves are cheap, but they are permanent — the square they leave behind is weakened for good.${covered}`,
      }
    }

    // Rook-pawn moves to the third rank are prophylaxis: they remove g4/g5 (or
    // b4/b5) from the opponent's bishop and knight rather than gaining space.
    const prophylaxis = ['a3', 'h3', 'a6', 'h6'].includes(to)
    if (prophylaxis) {
      return {
        principle: 'every-move-a-job',
        reason: `${san} is prophylaxis: it takes ${to[0] === 'a' ? 'b4' : 'g4'} away from the opponent’s bishop and knight, and gives the king a flight square for later. It looks like a wasted tempo, which is what prophylaxis always looks like — the point is the plan it stops.${covered}`,
      }
    }

    if (to[0] === 'a' || to[0] === 'h') {
      return {
        principle: 'every-move-a-job',
        reason: `${san} is a rook-pawn move: it fixes the wing structure and takes a square from the opponent’s minor pieces, at the cost of the square it left behind. It normally earns its tempo by preparing a further push or a rook lift.${covered}`,
      }
    }

    // Third/seventh-rank pawn moves are supporting moves, not space-grabbers.
    if (['d3', 'e3', 'd6', 'e6', 'c3', 'c6', 'f3', 'f6'].includes(to)) {
      return {
        principle: 'center',
        reason: `${san} is a supporting pawn move: it stays on the third rank, defends the pawn in front of it (or the central square beside it) and keeps the position compact. These small moves are what let a bigger central push happen later without the pawns hanging.${covered}`,
      }
    }

    if (f.pawnSupported) {
      return {
        principle: 'center',
        reason: `${san} gains space on the ${to[0]}-file with a pawn another pawn defends. That is the cheapest kind of space to keep — pieces cannot undermine it, only pawns can — but it also gives the opponent a hook to attack, so the push usually comes with a plan for the next pawn.${covered}`,
      }
    }

    return {
      principle: 'every-move-a-job',
      reason: `${san} is a pawn move to ${to}. Pawn moves develop nothing, so this one has to be doing a job — taking a square, preparing a break, or making room for a piece — because it cannot be undone.${covered}`,
    }
  }

  if (piece === 'n') {
    const backRank = f.from[1] === '1' || f.from[1] === '8'
    if (f.repeat && captured) {
      return {
        principle: 'structure',
        reason: `${san} takes the ${pieceName(captured)} on ${to} with a knight that had already moved. A capture is the standard justification for moving the same piece twice, because material changes hands immediately — and whichever piece recaptures decides the structure that follows.${covered}`,
      }
    }
    if (f.repeat) {
      if (f.retreat) {
        return {
          principle: 'one-piece-once',
          reason: `${san} sends the same knight backwards to regroup it. That is a genuine concession — the knight was already developed and now has to find a new job — but it is often the only way to put it somewhere the pawn structure cannot reach.${covered}`,
        }
      }
      return {
        principle: 'one-piece-once',
        reason: `${san} moves the same knight again. A second move by one piece is a tempo the rest of the army does not get, so it needs a concrete reason — an outpost that cannot be attacked, a defended center, or a threat.${threat}${covered}`,
      }
    }
    if (to[0] === 'a' || to[0] === 'h') {
      return {
        principle: 'every-move-a-job',
        reason: `${san} puts the knight on the rim, normally the worst place for it — but this is a route, not a destination. In closed positions the knight’s path matters more than its square, because the pawns decide where it can land.${covered}`,
      }
    }
    const bestSquare = ['f3', 'c3', 'f6', 'c6'].includes(to)
    if (bestSquare) {
      return {
        principle: 'knights-before-bishops',
        reason: `${san} puts the knight on ${to}, one of the two squares a knight belongs on: it covers the center and can be rerouted to another good square later without having cost anything.${covered}`,
      }
    }
    if (backRank) {
      return {
        principle: 'knights-before-bishops',
        reason: `${san} develops a knight off the back rank. Knights are short-range pieces, so they need to start moving early; the exact square matters less than getting the piece into play before the center opens.${covered}`,
      }
    }
    return {
      principle: 'knights-before-bishops',
      reason: `${san} brings the knight further toward the center. Knights are short-range pieces, so they need to start their journey early — a knight on the first rank is worth far less than the same knight two squares further in.${covered}`,
    }
  }

  if (piece === 'b') {
    if (f.repeat && captured) {
      return {
        principle: 'structure',
        reason: `${san} takes the ${pieceName(captured)} on ${to} with a bishop that had already moved. The capture is what justifies the second move: a separate piece and a separate structure come off the board at the same moment.${covered}`,
      }
    }
    if (captured === 'b') {
      return {
        principle: 'every-move-a-job',
        reason: `${san} trades bishops on ${to}. The cramped side usually welcomes a bishop trade and the side with more space avoids it — so the exchange is a strategic choice about who the position suits, not just a capture.`,
      }
    }
    if (captured) {
      return {
        principle: 'structure',
        reason: `${san} takes a ${pieceName(captured)} on ${to}. A bishop capture is judged by what it leaves behind: a doubled pawn, a knight that has to find a new square, or a file for the rook.${covered}`,
      }
    }
    const fianchettoSquare = ['g2', 'b2', 'g7', 'b7'].includes(to)
    if (fianchettoSquare) {
      return {
        principle: 'center',
        reason: `${san} fianchettoes: the bishop controls the long diagonal from a distance, which fights for the center without occupying it. It is also the safest square on the board for a bishop, because no pawn can ever attack it there.${covered}`,
      }
    }
    if (f.repeat || f.retreat) {
      return {
        principle: 'one-piece-once',
        reason: `${san} moves the bishop again — a retreat, not development. It is justified when the bishop keeps a useful diagonal and dodges the pawn or piece attacking it, but it costs a tempo the other pieces do not get.${covered}`,
      }
    }
    if (f.from[1] === '1' || f.from[1] === '8') {
      return {
        principle: 'knights-before-bishops',
        reason: `${san} develops a bishop off the back rank onto a diagonal that matters. Bishops want open lines, so the destination decides whether the move is worth the tempo — a bishop on a long diagonal is, a bishop behind its own pawns is not.${threat}${covered}`,
      }
    }
    return {
      principle: 'every-move-a-job',
      reason: `${san} improves the bishop’s diagonal. A bishop that is not on a line that matters is a spectator, so the square it moves to has to matter more than the tempo it costs.${covered}`,
    }
  }

  if (piece === 'r') {
    const file = to[0]
    const connected = ['d1', 'e1', 'c1', 'd8', 'e8', 'c8'].includes(to)
    return {
      principle: 'connect-rooks',
      reason: `${san} puts the rook on the ${file}-file${connected ? ', which connects the rooks and finishes development' : ''}. Rooks belong on files that will open: on an open or half-open file a rook is worth far more than one still sitting in the corner.${covered}`,
    }
  }

  if (piece === 'q') {
    if (captured === 'p') {
      return {
        principle: 'no-pawn-grabbing',
        reason: `${san} takes the pawn on ${to} with the queen. That breaks the usual rule about grabbing pawns on purpose: it only works when the position is simple enough that the tempi lost to attacks on the queen do not matter.`,
      }
    }
    if (captured) {
      return {
        principle: 'structure',
        reason: `${san} recaptures on ${to} with the queen, which is usually the natural follow-up to a trade there — the queen arrives on a file or diagonal rather than being developed for its own sake. The question is whether it is exposed to tempo-gaining attacks afterwards.`,
      }
    }
    if (f.ply < 12) {
      return {
        principle: 'every-move-a-job',
        reason: `${san} brings the queen out early. That is reasonable only when it has a concrete job — attacking a pawn, defending a weak point, or preparing to castle long — because otherwise the queen becomes the target and every attack on it develops the opponent for free.${covered}`,
      }
    }
    return {
      principle: 'every-move-a-job',
      reason: `${san} repositions the queen. By this point the minor pieces are out, so the queen can go where it is needed: a file that will open, a diagonal that hits something, or a square that supports a break.${covered}`,
    }
  }

  if (piece === 'k') {
    return {
      principle: 'king-safety',
      reason: `${san} moves the king, which is a tempo spent on the one piece that should not be moving in the opening. It is justified only by a concrete threat, or by walking into a position where the king is safer than it was.`,
    }
  }

  return {
    principle: 'every-move-a-job',
    reason: `${san} improves the position of a piece. The test for any such move is the same: what does it attack, what does it defend, and what does it stop?`,
  }
}

/** Last resort: classify from the notation when the position is unknown. */
const explainSan = (san: string): Explained | null => {
  const clean = normalise(san)
  if (!clean) return null
  if (clean === 'O-O' || clean === 'O-O-O') {
    return {
      principle: 'king-safety',
      reason: `${clean} shelters the king and activates a rook in one move, which is why castling early is almost never wrong.`,
    }
  }
  const first = clean[0]
  if (first === 'N') {
    return {
      principle: 'knights-before-bishops',
      reason: `${clean} develops a knight toward the center. Knights need several moves to become useful, so they start before the bishops do.`,
    }
  }
  if (first === 'B') {
    return {
      principle: 'every-move-a-job',
      reason: `${clean} places a bishop on a diagonal. A bishop is only as good as the line it stands on, so the destination matters more than the tempo.`,
    }
  }
  if (first === 'R') {
    return {
      principle: 'connect-rooks',
      reason: `${clean} activates a rook on a file. Rooks are the last pieces to enter the game and the first to be wasted in a corner.`,
    }
  }
  if (first === 'Q') {
    return {
      principle: 'every-move-a-job',
      reason: `${clean} moves the queen. An early queen move needs a concrete target, because every attack on the queen is a free developing move for the opponent.`,
    }
  }
  if (first === 'K') {
    return {
      principle: 'king-safety',
      reason: `${clean} moves the king — a tempo spent on the piece that should be safest, so it needs a concrete reason.`,
    }
  }
  if (/[a-h]/.test(first)) {
    return {
      principle: clean.includes('x') ? 'structure' : 'center',
      reason: clean.includes('x')
        ? `${clean} captures, which settles a tension and fixes the pawn structure for the rest of the game.`
        : `${clean} is a pawn move, so it is a permanent claim on a square: pawns cannot go back.`,
    }
  }
  return null
}

/**
 * The reason for one move.
 *
 * Resolution order: curated text for this exact opening/ply/SAN → the rule
 * engine reading the real move off the replayed line → notation-only fallback.
 * Returns null only when the opening or ply is outside the library.
 */
export function getMoveTheory(
  openingId: string,
  plyIndex: number,
  san?: string,
): MoveTheory | null {
  if (!openingId || !Number.isInteger(plyIndex) || plyIndex < 0) return null
  if (!OPENINGS.some((o) => o.id === openingId)) return null
  const main = mainSanAt(openingId, plyIndex)
  const alternative =
    main && san && normalise(san) !== normalise(main) ? main : undefined

  const curated = curatedFor(openingId, plyIndex, san)
  if (curated) {
    return { reason: curated.reason, principle: curated.principle, alternative }
  }

  const facts = factsFor(openingId, plyIndex, san)
  if (facts) {
    const explained = explain(facts)
    return { reason: explained.reason, principle: explained.principle, alternative }
  }

  const fallback = san ? explainSan(san) : null
  if (fallback) {
    return { reason: fallback.reason, principle: fallback.principle, alternative }
  }

  // The ply exists but with a move the index has never seen: still say
  // something true rather than nothing.
  if (main) {
    return {
      reason:
        'That move is outside this repertoire, so there is no book reason for it. The general test is the same one the book moves pass: what does it develop, defend, attack, or prevent?',
      principle: 'every-move-a-job',
    }
  }
  return null
}

const sansOf = (line: string) => line.trim().split(/\s+/).filter(Boolean)

/**
 * Flat `<openingId>:<plyIndex>` → reason map covering every ply of every line in
 * the library. Where lines diverge at the same ply the entry describes the main
 * line's move, which is the one the drill shows by default.
 *
 * This is built once at module load from the same rule engine as
 * `getMoveTheory`; that function remains the real API because it can answer for
 * a *specific* branch move at a ply (pass `san`).
 */
export const MOVE_THEORY: Record<string, string> = (() => {
  const out: Record<string, string> = {}
  for (const opening of OPENINGS) {
    const lineSans = opening.lines.map(sansOf)
    const deepest = lineSans.reduce((n, sans) => Math.max(n, sans.length), 0)
    for (let ply = 0; ply < deepest; ply++) {
      // main line first, then the first line long enough to have this ply
      const san =
        lineSans[0]?.[ply] ?? lineSans.find((sans) => sans.length > ply)?.[ply] ?? undefined
      const theory = getMoveTheory(opening.id, ply, san)
      if (theory?.reason) out[`${opening.id}:${ply}`] = theory.reason
    }
  }
  return out
})()

/** Number of plies across the library that have at least one known move. */
export function libraryPlyCount(): number {
  return buildIndex().size
}
