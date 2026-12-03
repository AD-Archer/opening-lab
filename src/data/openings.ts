// The opening library: 14 openings, 7 as White and 7 as Black.
//
// Authoring convention (the contract lives in src/lib/types.ts and
// src/lib/tree.ts):
//
//   • `lines` are complete SAN move sequences from the initial position, always
//     starting with White's move — even for Black openings. The book has to
//     contain the opponent's moves too, because that is what you actually face.
//   • `side` is the side the *user* plays, not the side that moves first.
//   • SAN must be byte-identical to what chess.js emits: `O-O` with a capital
//     letter O, never `0-0`; no `!?`/`!!`; no check or mate marks. Lines are
//     deliberately stopped before any position where chess.js would append
//     `+` or `#`, so the SAN stays clean and stable.
//   • 4 lines per opening, 11–17 plies each: long enough to reach a real plan,
//     short enough to drill in one sitting. Lines branch on what opponents
//     actually play against you.
//   • `notes` keys are `<openingId>:<plyIndex>`, plyIndex 0-based inside a line
//     (White's very first move is 0). The note describes that move in the main
//     line of its opening.
//
// scripts/verify-openings.mjs replays every line with chess.js before it can
// ship — run `npm run openings:verify` after editing this file.

import type { Opening } from '../lib/types'

export const OPENINGS: Opening[] = [
  {
    id: 'italian-game',
    name: 'Italian Game',
    eco: 'C50',
    side: 'white',
    family: "King's Pawn",
    summary:
      'You point a bishop at f7 and build a small pawn wall with c3 and d4, which gives a club player a safe position and an obvious plan in almost every game.',
    idea:
      'You develop fast, castle early and aim a bishop at f7, the one square only the king defends. Nothing here is complicated: a safe king, active pieces, and the plan of c3 and d4 to build a big center. It is the easiest opening for learning what a good position feels like.',
    character: 'solid and safe, with a gambit option',
    structure:
      'White puts pawns on e4 and d3 with c3 behind them while Black mirrors with e5 and d6, so the center stays half-closed until White finally plays d4.',
    plans: {
      white:
        'White castles early, then plays c3 and d4 to build a big center, and grabs queenside space with b4-b5 once the pieces are out.',
      black:
        'Black copies with ...e5 and ...d6, castles, then tries to free the position with ...d5 or ...c5 before the white center rolls forward.',
    },
    keyIdeas: [
      'Bc4 hits f7, the one square only the king defends — that pressure is the point of the opening.',
      'You can offer the b-pawn with b4, the Evans Gambit, for a fast open game and a lead in development.',
      'Castle before you push d4: if the center opens with your king still in the middle, f7 pressure means nothing.',
      'Do not rush the attack — early on the bishop is there to stop ...d5, not to win a pawn.',
    ],
    lines: [
      'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O',
      'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4',
      'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 c3 d6 O-O O-O Re1',
    ],
    difficulty: 1,
    tags: ['solid', 'positional'],
    facets: {
      structure: 'semi-open',
      style: 'solid',
      method: 'mainline',
      theory: 'light',
      pawns: ['fixed-center', 'tension'],
      symmetrical: true,
    },
    notes: {
      'italian-game:0': 'e4 takes the center and opens lines for both your bishop and your queen.',
      'italian-game:4': 'Bc4 stares at f7, the one square only the king defends — that pressure is the whole point.',
      'italian-game:10': 'Castle before pushing pawns: the Italian rewards a king that is already safe when the center opens.',
    },
  },

  {
    id: 'scotch-game',
    name: 'Scotch Game',
    eco: 'C45',
    side: 'white',
    family: "King's Pawn",
    summary:
      'You trade pawns in the center on move three and recapture with the knight, so you get open lines and simple piece play instead of a slow manoeuvring battle.',
    idea:
      'You swap pawns on move three and take back with the knight, so you get open lines and easy piece play instead of a slow manoeuvring game. Everything develops on natural squares, which makes it a natural step up from the Italian once you want more space.',
    character: 'open, tactical',
    structure:
      'White trades the d-pawn for Black\'s e5 pawn and recaptures with the knight, so the center opens on move four and both sides get free files and diagonals.',
    plans: {
      white:
        'White castles quickly, develops the bishop to e3 or g5, and aims knights and queen at d6 and f5 while keeping the d-file open.',
      black:
        'Black hits the strong knight on d4 with ...Bc5, ...Qf6 or ...Bb4, trades pieces where it helps, and castles before the center opens.',
    },
    keyIdeas: [
      'd4 on move three is the whole opening: it forces the trade that gives you open lines.',
      'The d4 knight is strong but gets hit a lot — c3, Be3 and Qd2 are the moves that keep it safe.',
      'Be3 hits the bishop on c5 and prepares c3 plus Qd2, the standard Scotch setup.',
      'If Black recaptures on c6 with the b-pawn, follow up with e5 and play against the doubled pawn.',
    ],
    lines: [
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Nc2',
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2',
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 Nxc6 bxc6 Bd3',
      'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4 Bd3 d5 exd5',
    ],
    difficulty: 1,
    tags: ['open', 'positional'],
    facets: {
      structure: 'open',
      style: 'tactical',
      method: 'mainline',
      theory: 'light',
      pawns: ['doubled-pawns', 'space-grab'],
      symmetrical: false,
    },
    notes: {
      'scotch-game:4': 'd4 challenges e5 immediately — this is the move that defines the Scotch.',
      'scotch-game:6': 'Nxd4 puts a knight on a strong square and clears the d-file for your queen.',
      'scotch-game:8': 'Be3 hits the bishop on c5 and prepares c3 plus Qd2, the standard Scotch setup.',
    },
  },

  {
    id: 'vienna-game',
    name: 'Vienna Game',
    eco: 'C25',
    side: 'white',
    family: "King's Pawn",
    summary:
      'You develop the queen knight first to keep the f4 pawn push available, so you can either launch a quick kingside attack or settle into a quiet Italian-style game.',
    idea:
      'You bring the queen knight out first, which keeps the f4 pawn push available. With f4 you grab kingside space and can attack very quickly — or, if that is not your style, you play g3 and Bg2 for a calm, Italian-like game instead.',
    character: 'sharp, with a quiet option',
    structure:
      'White pairs pawns on e4 and f4 while Black strikes at the center with ...d5, and the usual trades leave White with a pawn on e5 and a half-open f-file.',
    plans: {
      white:
        'White plays Nf3 and d4 while Black is still uncastled, then uses the open f-file and the e5 pawn to attack the king.',
      black:
        'Black swaps on e4 to blunt the attack, or holds the extra f4 pawn with ...g5, then castles and trades White\'s active pieces with ...Be7 or ...Bb4.',
    },
    keyIdeas: [
      'Nc3 before Bc4 is deliberate: the knight has to move first so that f4 is still available.',
      'f4 wins space and hits e5, but it loosens your king — castle before the center opens.',
      'Black\'s best answer to f4 is ...d5, and the usual result is your pawn on e5 against a knight on e4.',
      'The g3 and Bg2 version is a solid fallback that needs almost no theory.',
    ],
    lines: [
      'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4',
      'e4 e5 Nc3 Nf6 g3 Bc5 Bg2 d6 d3 Nc6 Nf3',
      'e4 e5 Nc3 Nf6 f4 d5 exd5 Nxd5 Nf3 Nxc3 bxc3',
      'e4 e5 Nc3 Nc6 f4 exf4 Nf3 g5 h4 g4 Ng5',
    ],
    difficulty: 2,
    tags: ['gambit', 'sharp'],
    facets: {
      structure: 'semi-open',
      style: 'aggressive',
      method: 'gambit',
      theory: 'moderate',
      pawns: ['doubled-pawns', 'space-grab'],
      symmetrical: false,
    },
    notes: {
      'vienna-game:2': 'Nc3 keeps f2-f4 available — that is the only reason to play the knight before the bishop.',
      'vienna-game:4': 'f4 grabs space and hits e5; if Black grabs the pawn you get open lines for the attack.',
      'vienna-game:10': 'd4 opens the center while Black is still uncastled — exactly when you want it open.',
    },
  },

  {
    id: 'london-system',
    name: 'London System',
    eco: 'D02',
    side: 'white',
    family: "Queen's Pawn",
    summary:
      'You play almost the same setup every game, so you stop losing to forgotten theory and start playing a comfortable middlegame you already understand.',
    idea:
      'You reach nearly the same setup every game: d4, Nf3, Bf4, e3 and Nbd2, with the bishop outside your pawn chain. Because the pattern repeats, your study time goes into middlegame plans instead of sidelines — ideal if you want a position you already understand on move ten.',
    character: 'solid and safe',
    structure:
      'White fixes pawns on d4 and e3 with the dark-squared bishop outside the chain on f4, while Black answers with ...d5 and ...e6 or with ...g6 and ...Bg7, so the center stays half-closed.',
    plans: {
      white:
        'White finishes with Nbd2, Be2, O-O and c3, then breaks out with e4 or grabs queenside space with a4 and b4 while the f4 bishop eyes c7.',
      black:
        'Black plays ...Bd6 to challenge the f4 bishop, hits d4 with ...c5, and looks for ...e5 or a queenside expansion once the c-pawn is traded.',
    },
    keyIdeas: [
      'Move order matters: Bf4 comes before e3, otherwise the bishop is shut inside the pawn chain.',
      'Black\'s ...Bd6 swap attempt is normal — answer with Bg3, where the bishop still hits c7 and covers e5.',
      'Nbd2 supports the e4 break and keeps the c-pawn free to advance to c3.',
      'Against the ...g6 setup play h3 and Be2 first, then push e4 — coming with tempo and with support.',
    ],
    lines: [
      'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nbd2 Bd6 Bg3',
      'd4 Nf6 Nf3 g6 Bf4 Bg7 e3 d6 h3 O-O Be2',
      'd4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 O-O c3',
      'd4 Nf6 Bf4 g6 Nf3 Bg7 e3 O-O Be2 d6 h3',
    ],
    difficulty: 1,
    tags: ['system', 'solid'],
    facets: {
      structure: 'semi-closed',
      style: 'solid',
      method: 'system',
      theory: 'light',
      pawns: ['fixed-center', 'fianchetto'],
      symmetrical: false,
    },
    notes: {
      'london-system:2': 'Nf3 first stops a quick ...e5 kick at your bishop and keeps the setup flexible.',
      'london-system:4': 'Bf4 is the London bishop: outside the pawn chain, eyeing c7 and the e5 square.',
      'london-system:10': 'Nbd2 supports the e4 break and keeps the c1 bishop where it is useful.',
    },
  },

  {
    id: 'queens-gambit',
    name: "Queen's Gambit",
    eco: 'D30',
    side: 'white',
    family: "Queen's Pawn",
    summary:
      'You offer the c-pawn to pull Black away from the center and then build a broad pawn wall, giving you lasting queenside pressure and few tactical accidents.',
    idea:
      'You offer the c-pawn on move two to pull Black away from the center, then take it back and enjoy a broad pawn wall. If Black holds d5 you simply play e3 and develop normally — the pressure down the c-file lasts all game and there are very few tactical accidents.',
    character: 'quiet, positional squeeze',
    structure:
      'White ends up with pawns on d4 and e3 against Black\'s d5 and e6 with the c-pawns traded off, so the play runs down the c-file and against the d5 pawn.',
    plans: {
      white:
        'White takes back on c4 with the bishop, castles, and presses on d5 with Nc3, Qc2 and Rc1 before breaking through with e4.',
      black:
        'Black holds d5 with ...c6 or ...e6, develops the light-squared bishop outside the pawn chain, and frees the game with ...c5 or ...dxc4 and ...b5.',
    },
    keyIdeas: [
      'The c-pawn is bait: if Black takes on c4 you recapture with the bishop and get a strong center for free.',
      'Bg5 is your best bishop when Black has played ...Nf6 — pin the knight and trade it only for a reason.',
      'In the exchange variation (cxd5 exd5) the plan is Nc3, Bg5, e3 and Bd3, then pressure on d5.',
      'Against the Slav (...c6) play a4 early to stop ...b5, then take on c4 with the bishop.',
    ],
    lines: [
      'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4',
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4',
      'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Bf5 Bd3',
      'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O a6 dxc5',
    ],
    difficulty: 2,
    tags: ['positional', 'solid'],
    facets: {
      structure: 'semi-closed',
      style: 'positional',
      method: 'mainline',
      theory: 'moderate',
      pawns: ['fixed-center', 'tension', 'symmetrical'],
      symmetrical: true,
    },
    notes: {
      'queens-gambit:2': 'c4 challenges d5 at once; the pawn is not really sacrificed, you win it back later.',
      'queens-gambit:4': 'Nc3 defends the c-pawn and keeps the e4 break one move away.',
      'queens-gambit:6': 'Bg5 pins the knight and pressures d5 — do not trade it off without a reason.',
    },
  },

  {
    id: 'english-opening',
    name: 'English Opening',
    eco: 'A10',
    side: 'white',
    family: 'Flank',
    summary:
      'You start with a flank pawn and fianchetto a bishop, which sidesteps the heaviest 1.e4 and 1.d4 theory while still keeping a firm grip on the center.',
    idea:
      'You start with a side pawn and fianchetto a bishop, so you fight for the center from a distance instead of walking into the heaviest 1.e4 and 1.d4 theory. The positions stay flexible: you can build slowly, or slide into a good version of a Queen\'s Pawn or King\'s Indian game where you know the plan.',
    character: 'quiet, positional squeeze',
    structure:
      'White builds around c4 and a bishop on g2 while Black chooses between ...e5, ...c5 and ...d5, so the center stays flexible until somebody finally pushes d4 or e4.',
    plans: {
      white:
        'White fianchettoes, castles, and then picks d4 or e4 depending on Black\'s setup, with a queenside push with b4 as the fallback plan.',
      black:
        'Black grabs space with ...d5 or ...e5, develops the king bishop, and tries to prove that White\'s delayed center can be hit before it forms.',
    },
    keyIdeas: [
      'c4 controls d5 from the side and keeps d4 and e4 in reserve — you choose the center later.',
      'Bg2 on the long diagonal is the point of the setup: it eyes d5, b7 and the whole queenside.',
      'Watch the transpositions: ...e6 and ...d5 becomes a Queen\'s Gambit, ...g6 and ...d6 and ...e5 a King\'s Indian.',
      'When Black hits c4 with ...d5, trade on d5 and let the g2 bishop bear down on b7.',
    ],
    lines: [
      'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O',
      'c4 c5 Nf3 Nc6 g3 g6 Bg2 Bg7 d4 cxd4 Nxd4 Nxd4 O-O',
      'c4 Nf6 Nc3 g6 e4 d6 Nf3 Bg7 d4 O-O Be2 e5 O-O',
      'c4 e6 Nf3 d5 g3 Nf6 Bg2 Be7 O-O O-O d4 dxc4 Qc2',
    ],
    difficulty: 2,
    tags: ['positional', 'system'],
    facets: {
      structure: 'semi-open',
      style: 'universal',
      method: 'mainline',
      theory: 'moderate',
      pawns: ['fianchetto', 'tension'],
      symmetrical: false,
    },
    notes: {
      'english-opening:0': 'c4 fights for d5 from the side and keeps every central pawn push in reserve.',
      'english-opening:2': 'Nc3 supports the e4 and b4 pushes; it is the workhorse knight of the English.',
      'english-opening:10': 'Bg2 puts the bishop on the long diagonal, where it controls the whole queenside.',
    },
  },

  {
    id: 'ruy-lopez',
    name: 'Ruy Lopez',
    eco: 'C60',
    side: 'white',
    family: "King's Pawn",
    summary:
      'You press the knight that guards e5 and build a slow squeeze with Re1 and c3, which teaches the kind of patient positional chess that wins club games.',
    idea:
      'You put a bishop on b5 to annoy the knight that defends e5, then build the slow squeeze of Re1, c3 and d4. Nothing happens quickly, but you get a low-risk position where the pieces are better placed, the king is safe, and there is a plan on both wings.',
    character: 'quiet, positional squeeze',
    structure:
      'White plays e4 and later d4 while Black holds e5 with ...d6 and expands with ...b5, so the center usually closes with White pressing on the kingside and Black on the queenside.',
    plans: {
      white:
        'White supports e4 with Re1 and c3, drops the bishop back to b3, and later reroutes a knight to f5 or g3 to attack the castled king.',
      black:
        'Black plays ...d6 and ...b5 to chase the bishop, then ...Na5 or ...c5 to hit the c4 square and expand on the queenside.',
    },
    keyIdeas: [
      'Bb5 is not a threat to win a pawn — it asks a question about how Black defends e5.',
      'Ba4 and then Bb3 is the normal retreat, and the bishop keeps aiming at f7 from b3.',
      'Do not push d4 too early: Re1 and c3 first, or Black takes on d4 and gains time hitting your queen.',
      'If Black grabs the e4 pawn, hit back with d4 and Bxc6, leaving Black with doubled c-pawns.',
    ],
    lines: [
      'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3',
      'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5',
      'e4 e5 Nf3 Nc6 Bb5 Bc5 O-O Nf6 c3 O-O d4 Bb6 Re1',
      'e4 e5 Nf3 Nc6 Bb5 d6 d4 Bd7 Nc3 Nf6 O-O Be7 Re1',
    ],
    difficulty: 2,
    tags: ['positional', 'solid'],
    facets: {
      structure: 'closed',
      style: 'positional',
      method: 'mainline',
      theory: 'heavy',
      pawns: ['doubled-pawns', 'fixed-center'],
      symmetrical: false,
    },
    notes: {
      'ruy-lopez:4': 'Bb5 pressures the knight that defends e5 — that small pin is the seed of the whole plan.',
      'ruy-lopez:8': 'Castle before the center opens; the Ruy Lopez is won with small, safe moves.',
      'ruy-lopez:10': 'Re1 backs the e-pawn so the bishop can eventually take on c6 without losing a tempo.',
    },
  },

  {
    id: 'caro-kann',
    name: 'Caro-Kann Defense',
    eco: 'B12',
    side: 'black',
    family: "King's Pawn",
    summary:
      'You answer 1.e4 with a solid pawn chain and develop your problem bishop outside it, so you get a safe position you can defend without memorising sharp lines.',
    idea:
      'You answer 1.e4 by preparing ...d5 with the ...c6 pawn, so White never gets a free hand in the center. Your worst piece, the light-squared bishop, comes out to f5 before ...e6 shuts it in, and the result is a small, healthy position that is hard to attack and easy to play.',
    character: 'solid and safe',
    structure:
      'Black builds a triangle with pawns on c6, d5 and later e6, and the usual trade on e4 leaves White either with a pawn on e5 or with a knight on e4 and no center pawn.',
    plans: {
      black:
        'Black develops ...Bf5 before ...e6, puts knights on f6 and d7, then castles and hits back with ...c5 on the queenside.',
      white:
        'White plays Nc3 and Nf3, pushes h4-h5 or e5 to gain space, castles, and tries to use the extra room before Black finishes developing.',
    },
    keyIdeas: [
      '...c6 first and ...d5 second is the whole opening: the d5 pawn is defended by a pawn, not a piece.',
      'Get the bishop to f5 before you play ...e6, or it stays locked behind your own pawns forever.',
      'In the advance variation (...e5) the plan is ...c5 hitting d4, then ...Nc6 and ...Qb6 pressuring the center.',
      'There are no traps to memorise here — the position is quiet, and equal endgames are a real result with Black.',
    ],
    lines: [
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 Nd7 h4 h6 h5 Bh7',
      'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Nc6 O-O cxd4 Nxd4 Nxd4 Qxd4',
      'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5 Bd3 Nc6 O-O',
      'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Bc4 Ngf6 Ng3 e6 Nf3 Bd6 O-O O-O Re1',
    ],
    difficulty: 1,
    tags: ['solid', 'positional'],
    facets: {
      structure: 'semi-closed',
      style: 'solid',
      method: 'mainline',
      theory: 'light',
      pawns: ['fixed-center', 'space-grab'],
      symmetrical: false,
    },
    notes: {
      'caro-kann:1': '...c6 prepares ...d5 with pawn support — the move that makes the Caro-Kann hard to crack.',
      'caro-kann:3': '...d5 hits e4 before White can finish building a big center.',
      'caro-kann:7': '...Bf5 develops the bishop outside the pawn chain, which is the whole idea of the opening.',
    },
  },

  {
    id: 'french-defense',
    name: 'French Defense',
    eco: 'C00',
    side: 'black',
    family: "King's Pawn",
    summary:
      'You build a closed pawn chain and then attack the base of White\'s center with ...c5, so you always know where your counterplay is coming from.',
    idea:
      'You answer 1.e4 with ...e6 and ...d5, accepting a slightly cramped but very solid position, and then attack the base of White\'s pawn chain with ...c5. Because the center locks early, both sides know where to play: White on the kingside, you on the queenside.',
    character: 'closed, slow, manoeuvring',
    structure:
      'White pawns on e5 and d4 face Black pawns on e6 and d5, so the chain is locked and both sides push their wing pawns: White with f4-f5, Black with ...c5 and ...b5.',
    plans: {
      black:
        'Black hits the base of the chain with ...c5, brings the queen to b6, the knight to c6, and plays ...f6 to chip away at the e5 pawn.',
      white:
        'White defends d4, pushes f4-f5 on the kingside, and tries to open lines against your king before the queenside counterattack lands.',
    },
    keyIdeas: [
      '...c5 is the move that gives the French its life — hit d4 before White starts rolling on the kingside.',
      'Your light-squared bishop is the problem piece: play ...b6 and ...Bb7 or ...Bd7 and ...b5 to free it.',
      'Against the advance (...e5) put the queen on b6 and the knight on c6, then pile up on d4.',
      'The position is cramped on purpose: trade a couple of pieces and the defense becomes comfortable.',
    ],
    lines: [
      'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3 cxd4 Nxd4 Bc5 Nb3',
      'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6 b4 cxd4 cxd4 Nf5 Bb5',
      'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ne2 cxd4 cxd4 f6 exf6',
      'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Re1 Bg4 Nbd2 Nbd7 h3',
    ],
    difficulty: 2,
    tags: ['solid', 'positional'],
    facets: {
      structure: 'closed',
      style: 'positional',
      method: 'counterattack',
      theory: 'moderate',
      pawns: ['fixed-center', 'space-grab'],
      symmetrical: false,
    },
    notes: {
      'french-defense:1': '...e6 prepares ...d5 with a pawn and keeps the position closed, which suits your plan.',
      'french-defense:9': '...c5 is the French counterattack: hit the base of the chain before White rolls forward.',
      'french-defense:15': '...Bc5 aims at the king and supports ...f6 or ...Bg5 later — bishops belong on that diagonal.',
    },
  },

  {
    id: 'sicilian-najdorf',
    name: 'Sicilian Najdorf',
    eco: 'B90',
    side: 'black',
    family: 'Sicilian',
    summary:
      'You trade a wing pawn for a center pawn and keep the e5 square under control, giving you the most fighting answer to 1.e4 and real winning chances with Black.',
    idea:
      'You trade your c-pawn for White\'s d-pawn, which leaves you with a half-open c-file and a small structural edge in most endgames. The ...a6 move keeps b5 and e5 under control and prepares ...e5. It is the most ambitious answer to 1.e4, and the one that gives Black real winning chances rather than just survival.',
    character: 'sharp and theoretical, double-edged',
    structure:
      'Black swaps the c-pawn for White\'s d-pawn, so White keeps the extra center pawn on e4 while Black gets the half-open c-file and a firm grip on d5 and e5.',
    plans: {
      black:
        'Black plays ...e5 to hit the knight on d4, follows with ...Be7 and ...O-O, then attacks on the queenside with ...b5 while White\'s king sits on the other wing.',
      white:
        'White castles queenside in the English Attack and storms the kingside with f3, g4 and h4, or plays the quieter Be2 and O-O with a small space edge.',
    },
    keyIdeas: [
      'Trading a wing pawn for a center pawn is a good deal: your endgames are easier to play.',
      '...a6 is the Najdorf move — it takes b5 away from White\'s pieces and prepares ...e5.',
      'Do not delay development: ...e5 and ...Be7 should come before you go looking for queenside pawn pushes.',
      'Against the English Attack (Be3, f3, Qd2, O-O-O) it is an opposite-side castling race: speed beats material.',
    ],
    lines: [
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O f4',
      'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4 e6 Bb3 b5 O-O Be7 Qf3',
    ],
    difficulty: 3,
    tags: ['sharp', 'positional'],
    facets: {
      structure: 'asymmetrical',
      style: 'tactical',
      method: 'counterattack',
      theory: 'heavy',
      pawns: ['fixed-center', 'tension'],
      symmetrical: false,
    },
    notes: {
      'sicilian-najdorf:1': '...c5 swaps a wing pawn for a center pawn, so most endgames quietly favor you.',
      'sicilian-najdorf:9': '...a6 is the Najdorf move: it stops Nb5 and prepares ...e5 to control d5.',
      'sicilian-najdorf:11': '...e5 hits the knight on d4 and claims the key central square.',
    },
  },

  {
    id: 'scandinavian-defense',
    name: 'Scandinavian Defense',
    eco: 'B01',
    side: 'black',
    family: "King's Pawn",
    summary:
      'You challenge e4 on move one and recapture with the queen, which gives a simple, low-theory position where you know the plan better than your opponent does.',
    idea:
      'You hit e4 on move one and take the pawn back with the queen. The queen comes out early and loses a tempo when White develops, but in exchange you get a simple position with a clear setup and less theory than almost any other 1.e4 answer. If you learn the two or three queen retreats, you will know the opening better than most club opponents.',
    character: 'solid and safe, low theory',
    structure:
      'Black trades the d-pawn for White\'s e-pawn and follows with ...c6 and ...e6, so White is left with an extra pawn on d4 while Black keeps a compact, slightly cramped wall.',
    plans: {
      black:
        'Black keeps the queen active on a5 or d6, builds a pawn triangle with ...c6 and ...e6, and develops ...Nf6, ...Bf5 or ...Bg4 before castling short.',
      white:
        'White gains time by hitting the queen with Nc3 and d4, builds a center, and tries to punish the early queen sortie before Black untangles.',
    },
    keyIdeas: [
      'The queen recapture is the whole point: ...Qxd5 gets the pawn back and leaves Black with a compact, easy game.',
      '...Qa5 keeps the queen on the a5-e1 diagonal, where it eyes e1 and stays out of the way.',
      'Play ...c6 and ...e6 to give the queen a retreat, and castle as soon as your pieces are out.',
      'You will lose a couple of tempi to Nc3 and d4 — that is the price, and the position is still fine.',
    ],
    lines: [
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6 Qe2 Bb4',
      'e4 d5 exd5 Nf6 d4 Nxd5 Nf3 Bg4 Be2 e6 O-O Be7 c4 Nf6 Nc3 c6',
      'e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 a6 g3 b5 Bg2 Bb7 O-O e6',
      'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 Bd2 e6 Qe2 Be7',
    ],
    difficulty: 1,
    tags: ['solid', 'system'],
    facets: {
      structure: 'semi-open',
      style: 'solid',
      method: 'system',
      theory: 'light',
      pawns: ['space-grab'],
      symmetrical: false,
    },
    notes: {
      'scandinavian-defense:1': '...d5 challenges e4 immediately; the queen recapture is the point of the opening.',
      'scandinavian-defense:5': '...Qa5 keeps the queen active on the a5-e1 diagonal instead of hiding it.',
      'scandinavian-defense:9': '...c6 builds a solid pawn triangle and gives the queen a retreat square on c7.',
    },
  },

  {
    id: 'kings-indian-defense',
    name: "King's Indian Defense",
    eco: 'E70',
    side: 'black',
    family: 'Indian Defenses',
    summary:
      'You let White build a big center on purpose and then blow it up with ...e5 or ...c5, which gives an ambitious player a fighting game with a clear attacking plan.',
    idea:
      'You let White build the big pawn center, fianchetto your bishop on g7, and then hit that center with ...e5 or ...c5 until it cracks. White gets space on the queenside; you get a kingside attack. It is the most aggressive way to answer 1.d4, and the plan is easy to describe even when the tactics are not.',
    character: 'sharp and theoretical, double-edged',
    structure:
      'White builds a broad center on c4, d4 and e4 and often closes it with d5, while Black keeps pawns on d6 and e5 with the bishop on g7 and attacks with ...f5.',
    plans: {
      black:
        'Black castles, plays ...e5 or ...c5 to hit the center, then pushes ...f5 and ...f4 and throws the g- and h-pawns at the castled king.',
      white:
        'White closes the center with d5, attacks on the queenside with c5 and b4, and tries to break through before Black\'s kingside attack arrives.',
    },
    keyIdeas: [
      'Giving White a big center is deliberate — a big center is a target, not an advantage.',
      'Never play ...e5 until the knight on f6 and the bishop on g7 are ready, or your center collapses.',
      'When White plays d5, reroute with ...Ne7 and ...f5 — the attack is always on the kingside.',
      'The classic race is White pushing c5 and b4 while you push f4 and g4: count tempi, do not defend passively.',
    ],
    lines: [
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Re1',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 d5 Nh5 Qd2 f5 O-O-O',
      'd4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5 e4 c6 h3',
      'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 O-O Be3 e5 Nf3 Nc6 d5 Ne7 g4',
    ],
    difficulty: 3,
    tags: ['sharp', 'positional'],
    facets: {
      structure: 'closed',
      style: 'aggressive',
      method: 'hypermodern',
      theory: 'heavy',
      pawns: ['fixed-center', 'fianchetto', 'space-grab'],
      symmetrical: false,
    },
    notes: {
      'kings-indian-defense:3': '...g6 prepares the kingside fianchetto before you commit a single center pawn.',
      'kings-indian-defense:11': '...e5 strikes at the center as soon as the bishop on g7 is protected.',
      'kings-indian-defense:15': '...Ne7 clears the way for ...f5 — your attack is always on the kingside.',
    },
  },

  {
    id: 'nimzo-indian',
    name: 'Nimzo-Indian Defense',
    eco: 'E20',
    side: 'black',
    family: 'Indian Defenses',
    summary:
      'You pin White\'s knight and fight for the e4 square, so your pieces end up better placed than White\'s big pawn center and you get chances to win on either wing.',
    idea:
      'You put a bishop on b4 to pin the knight that defends e4, and then fight for that square with ...d5 and ...c5. White gets the bishop pair and a big center, you get better squares and lasting pressure against the doubled pawns — the position plays itself once you know the two structures.',
    character: 'sharp and theoretical, positional',
    structure:
      'White has pawns on d4 plus e3 or e4, and the c3 knight is usually traded off, so Black spends the middlegame pressing on the doubled c-pawns.',
    plans: {
      black:
        'Black plays ...d5 and ...c5 to hit d4, trades the bishop for the knight at the right moment, and pressures the doubled c-pawns in the middlegame.',
      white:
        'White gets the bishop pair, builds a broad center with e4, and tries to open the position while keeping both bishops alive.',
    },
    keyIdeas: [
      '...Bb4 is not just a pin, it is a fight for the e4 square — that square decides the whole opening.',
      'Your dark-squared bishop is your best piece: trade it for the c3 knight only when it helps your structure.',
      'Against Qc2 (the classical main line) play ...d5 then ...c5, hitting d4 before White gets e4 in.',
      'Do not grab the c4 pawn unless you can hold it — the point of this opening is pressure, not material.',
    ],
    lines: [
      'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 cxd5 exd5 h3',
      'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 d5 cxd5 exd5 Bg5 Be7 e3 c6 Bd3 Nbd7 Nf3',
      'd4 Nf6 c4 e6 Nc3 Bb4 Nf3 b6 g3 Bb7 Bg2 O-O O-O d5 cxd5 exd5 Ne5',
      'd4 Nf6 c4 e6 Nc3 Bb4 e3 c5 Bd3 Nc6 Nf3 cxd4 exd4 d5 O-O O-O a3',
    ],
    difficulty: 3,
    tags: ['positional', 'sharp'],
    facets: {
      structure: 'semi-closed',
      style: 'positional',
      method: 'hypermodern',
      theory: 'heavy',
      pawns: ['fixed-center', 'tension', 'fianchetto'],
      symmetrical: false,
    },
    notes: {
      'nimzo-indian:3': '...e6 keeps every option open and clears the way for the bishop to come to b4.',
      'nimzo-indian:5': '...Bb4 pins the knight and fights for e4 — this bishop is your best piece all game.',
      'nimzo-indian:11': '...c5 puts pressure on d4, so White spends the middlegame defending instead of attacking.',
    },
  },

  {
    id: 'slav-defense',
    name: 'Slav Defense',
    eco: 'D10',
    side: 'black',
    family: "Queen's Pawn",
    summary:
      'You defend d5 with a pawn and get your light-squared bishop out before ...e6 shuts it in, which gives a rock-solid structure and easy, natural piece play.',
    idea:
      'You defend d5 with the ...c6 pawn, which keeps your center intact without blocking your bishop. The light-squared bishop comes out to f5 first and only then do you play ...e6, so you avoid the cramped feeling of the French while keeping the same solidity. It is the safest way to meet 1.d4 that still leaves room to win.',
    character: 'solid and safe, positional',
    structure:
      'Black holds d5 with pawns on c6 and e6 while White has pawns on d4 and c4, and the c- or d-pawns usually come off, leaving Black a compact wall with an open b-file or c-file.',
    plans: {
      black:
        'Black develops ...Bf5, ...Nf6 and ...Nbd7, castles, then frees the position with ...dxc4 and ...b5 or ...c5 hitting d4.',
      white:
        'White supports d4, develops the bishop to d3 to trade off Black\'s good bishop, and pushes e4 or plays on the queenside with a4 and b4.',
    },
    keyIdeas: [
      '...c6 defends d5 with a pawn and keeps the diagonal open for the bishop — that is the Slav trick.',
      'Play ...Bf5 before ...e6, or the bishop ends up stuck behind its own pawns.',
      'If White captures on d5, recapture with the c-pawn and use the open c-file for your rook.',
      'The ...dxc4 and ...b5 plan wins a pawn and gains space, but it costs time — try it when your king is safe.',
    ],
    lines: [
      'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2',
      'd4 d5 c4 c6 Nc3 Nf6 e3 e6 Nf3 Nbd7 Bd3 dxc4 Bxc4 b5 Bd3 Bb7 e4',
      'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 Nc6 Bf4 Bf5 e3 e6 Bd3 Bxd3 Qxd3',
      'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Bd3 Bxd3 Qxd3 e6 O-O Be7 Nc3 O-O Rd1',
    ],
    difficulty: 2,
    tags: ['solid', 'positional'],
    facets: {
      structure: 'semi-open',
      style: 'solid',
      method: 'mainline',
      theory: 'moderate',
      pawns: ['tension', 'symmetrical'],
      symmetrical: true,
    },
    notes: {
      'slav-defense:3': '...c6 defends d5 with a pawn and keeps the d5-e6 diagonal open for your bishop.',
      'slav-defense:9': '...Bf5 gets the bishop outside the chain before ...e6 closes the door — the Slav trick.',
      'slav-defense:12': '...Bxc4 grabs the pawn only once the bishop is already developed and safe.',
    },
  },
]
