# Opening Lab

A chess opening trainer that connects **what you drill** to **what you actually play**.

Most trainers stop at spaced repetition. Opening Lab also pulls your real games from
chess.com and lichess, then tells you which openings you're facing, how you score in
them, and — critically — whether you have any prep for them at all.

Local-first: no account, no cloud, one SQLite file you can `cp`.

```
┌─ Today ────────────┐   ┌─ Drill ────────────┐   ┌─ My Games ─────────┐
│ 283 cards due      │──▶│ app plays opponent │──▶│ 123 games imported │
│ streak · accuracy  │   │ you find the move  │   │ "no prep" flags    │
└────────────────────┘   └────────────────────┘   └────────────────────┘
```

## Quick start

```bash
just run        # build + serve everything on http://localhost:8787
```

or for development with hot reload:

```bash
just dev        # API :8787 + Vite :5180  →  http://localhost:5180
```

Then:

1. **Openings** → pick one → **Drill**. The app plays the opponent's moves; you have
   to find your book move by clicking or dragging. Wrong moves flash red, show you the
   right one, and get scheduled to come back sooner.
2. **Settings** → put in your chess.com / lichess username and hit **Sync now**.
3. **My Games** → see your real openings, your win rate in each, and which ones you
   have no prep for. That last column is the whole point.

## What's in it

**14 openings, 56 lines, 283 quiz positions** — 7 for White, 7 for Black, all validated
as legal chess by `just check-openings`:

| White | Black vs 1.e4 | Black vs 1.d4 |
|---|---|---|
| Italian Game | Caro-Kann | King's Indian |
| Scotch Game | French Defense | Nimzo-Indian |
| Vienna Game | Sicilian Najdorf | Slav Defense |
| London System | Scandinavian | |
| Queen's Gambit | | |
| English Opening | | |
| Ruy Lopez | | |

**Two drill modes**
- *Guided* — the opponent auto-replies, you have no clock, wrong answers are shown and
  graded. This is where you learn.
- *Blitz* — 5s / 3s / 2s per move depending on how well you know the card. This is where
  you get fast enough to actually play it in a game.

**Spaced repetition** — one card per *position → expected move*, not per line. A 17-ply
line is ~9 independent cards decaying on their own schedule, so you re-drill the move you
actually forgot instead of the whole line. SM-2 derivative tuned for the fact that opening
moves take three seconds: faster interval ramp, and a lapse drops you to 40% of your
interval instead of back to zero.

Cards due across all openings feed a single **Review** queue, so a daily session takes
minutes and touches whatever is weakest.

**Real games** — `My Games` groups every imported game by ECO and shows games, W-L-D,
win rate, and an **in book** / **no prep** badge. "Sicilian Defense: Old Sicilian — 6 games,
83% win rate, no prep" is a direct instruction for what to learn next. It also lists
every game where you *left your book*, with the exact ply, the book moves you had, and
what you played instead.

## The interesting design decision

Openings are authored as **flat lists of full move sequences**, not trees:

```ts
lines: [
  'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+',
]
```

Writing a tree by hand is miserable and error-prone. Writing lines is easy, diffs well,
and `scripts/verify-openings.mjs` replays every one of them through chess.js and fails
the build on an illegal move. The drill engine folds the lines into a trie at load time
and derives every quiz card from ply parity. One authoring format, one validation step,
zero tree-editing bugs.

## Layout

```
src/
  data/openings.ts     the repertoire — flat SAN lines, validated
  lib/types.ts         the shared contract (Opening, CardState, GameRecord, …)
  lib/tree.ts          lines → trie, quiz cards, game-vs-book tracing
  lib/srs.ts           the scheduler (shared by client and server)
  lib/store.ts         cards + settings, localStorage mirror, optimistic reviews
  lib/api.ts           typed fetch wrapper
  components/Board.tsx hand-rolled board: click, drag, promotion, overlays
  components/ui.tsx    Panel, Stat, Progress, Badge, GradeButton, …
  components/LineTree.tsx  book-style variation browser
  pages/               Dashboard, Library, OpeningDetail, Drill, Insights, Settings
server/
  db.js                node:sqlite schema + helpers (no native deps)
  routes/              cards, games, sync, stats
  lib/                 pgn parser, chess.com + lichess importers, srs port
scripts/
  verify-openings.mjs  proves every line is legal chess
data/
  opening-lab.db       your progress + imported games (gitignored)
```

## Recipes

| | |
|---|---|
| `just list` | show all recipes |
| `just run` | build + serve on :8787 |
| `just dev` | API + Vite hot reload on :5180 |
| `just dev-web` | dev server exposed on your tailnet |
| `just check` | typecheck + verify all opening lines |
| `just sync` | import games interactively |
| `reset-progress` | wipe review progress, keep imported games |
| `db-reset` | nuke the database, start fresh |
| `db-stats` | print the database path |

## Notes

- **Stack**: React 19 + TypeScript + Tailwind v4 + Vite, Express 5, `node:sqlite`.
  No native modules, no ORM, no Docker needed — it runs on `node` alone.
- **Storage**: everything is in `data/opening-lab.db`. Back it up by copying it.
- **Offline**: the drill and library work without the API; game import needs network.
- **API keys**: none. chess.com and lichess both expose this publicly. If you ever add
  one, put it in `.env` and run under `infisical run -- just dev`.
- The two `foo Defense` / `foo Defense` spellings are normalised when matching your games
  against the repertoire.
- Sample data: `My Games` currently holds games from `erik` (chess.com) and `thibault`
  (lichess) so the screen isn't empty. `just db-reset` clears them, then sync your own.
