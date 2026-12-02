# Opening Lab — Research Report

**Scope:** prior art, chess.com + lichess public API (curl-verified), minimal import schema.
**Experiments run:** 2026-12-01 UTC, from this box (`open-terminal-5cb976fbbc-vp9bs`), curl 8.14.1, node v26.13.1.
Every endpoint below was actually hit; pasted output is real. Raw captures in `.research/`.

---

## 1. PRIOR ART

**SH** = self-hostable (can you run the whole thing on your own box?).

### Commercial / closed

| Tool | What it does | Price | SH | The ONE thing to steal |
|---|---|---|---|---|
| **[Chessable](https://www.chessable.com/)** | Course marketplace + MoveTrainer®: replay a book's lines; correct moves get scheduled further out, misses come back (homepage: *"after learning the moves, you'll automatically be quizzed"*). | Free to browse; per-course € | No | **Move-level SRS, not line-level.** The review unit is *position → expected move*, so a 20-move line = 20 cards decaying independently. The single most important design decision to copy. |
| **[Chessreps](https://www.chessreps.com/)** | Train first ~10 moves of openings from courses by titled players, "checked against real Lichess games"; community courses; web+iOS+Android sync. | 7-day trial, then **$34.99/yr** ([/plans](https://www.chessreps.com/plans)) | No | **"Learn the first 10 moves, then stop."** An explicit depth budget per course keeps sessions short. Courses community-authored + shareable. |
| **[Chess Tempo opening trainer](https://chesstempo.com/opening-training/)** | Build a repertoire tree, train with spaced repetition; integrates with their play-online to show *where you deviated from your repertoire* in your games. Registration free, "and so is the opening trainer". | Free tier; premium extras ([/membership](https://chesstempo.com/membership)) | No | **Repertoire-vs-realgame deviation report.** "You left book on move 11 in 4 of your last 9 games" is exactly the bridge between our two halves. |
| **[OpeningTree](https://www.openingtree.com/)** | Pulls your chess.com + lichess (+ GM/custom PGN) games, builds a move tree with win% per node on a board. | Free (GPL-3.0 source) | **Yes** — [openingtree/openingtree](https://github.com/openingtree/openingtree) (478★, GPL-3.0, JS) | **Win% per node in *your own* games**, filterable by colour/date/rating. Don't reinvent the tree UI; clone the idea. |
| **ChessBase (DB + repertoire tools)** | Desktop database + engine + prep. Reference-grade, offline, huge DBs. | Paid desktop licence | No (proprietary) | **Local-first, no account, your database file is yours.** The "my data stays on my disk" promise *is* the product. |
| **"chessopenings" mobile apps** (e.g. [ChessOpeningsApp](https://github.com/ArmaniTulip/ChessOpeningsApp)) | Browse a static ECO tree, sometimes with a quiz mode. | Free/cheap | n/a | **A browsable ECO tree with names attached is table stakes** — and the fallback when a game has no ECO code. |

### Free / open (the ones that matter to us)

| Tool | What it does | Price | SH | The ONE thing to steal |
|---|---|---|---|---|
| **[Listudy](https://listudy.org/)** · [ArneVogel/listudy](https://github.com/ArneVogel/listudy) (406★, AGPL-3.0, Elixir/Phoenix+Postgres) | SRS for openings, endgames, tactics; community studies; "play against your repertoire". | Free | Yes (but Elixir+Postgres — heavy for a homelab) | **Repertoire-as-PGN, trained by playing against it.** Import a PGN → it becomes a drill. Our line importer should be that cheap. |
| **[chessdriller](https://chessdriller.org/)** · [gtim/chessdriller](https://github.com/gtim/chessdriller) (64★, JS) | Free/libre alternative to Chessable's SRS review. **Repertoire stored as lichess studies**; log in with lichess. [BUILD.md](https://github.com/gtim/chessdriller/blob/main/BUILD.md): node+prisma or docker compose. | Free | Yes | **Store the repertoire on lichess (studies) instead of hosting it.** Zero storage, users already trust lichess auth. |
| **[tabia](https://github.com/daxaur/tabia)** (28★, MIT, JS) | Browser-local trainer: Learn / Practice / Drill / Hyper modes, localStorage SRS, bundled Stockfish WASM, reads your lichess/chess.com games **in the browser** to profile your style. | Free | Yes (static site + `python3 -m http.server`) | **Zero-backend.** Games read client-side from the public APIs, SRS in localStorage. Four study modes at different forgiveness levels is cheap and feels great. |
| **[Chessstack](https://github.com/PvtTwinkle/Chessstack)** (14★, AGPL-3.0, TS) | Self-hosted: repertoire builder on a board, **FSRS** scheduling, opponent prep from lichess/chess.com games, PGN import, opening-tagged puzzles. Docker compose + Postgres. | Free | Yes | **FSRS instead of homebrew SM-2.** Handles "I saw this position 3× today" better than vanilla SM-2; licensed implementations exist. |
| **[Patzer](https://github.com/SikamikanikoBG/patzer)** (86★, MIT, TS) | Self-hosted Chess.com alternative: imports chess.com/lichess games (**auto-sync**), Stockfish review, opening trainer with a daily review queue. | Free | Yes — `ghcr.io/sikamikanikobg/patzer`, one container, native Stockfish + **SQLite** | **Sync loop, not one-shot import.** Chess.com games "can sync on their own". SQLite-in-one-container is our target deployment. |
| **[Pawn Appétit](https://github.com/Pawn-Appetit/pawn-appetit)** (203★, GPL-3.0) | Tauri desktop: store lichess/chess.com games, analyse, build+train repertoire with SRS. | Free | Desktop app | **"Import from Lichess / Chess.com / PGN file" as one 3-way entry point.** PGN paste is the universal fallback and costs ~30 lines. |
| **[Chess-PGN-Trainer](https://github.com/rodpolako/Chess-PGN-Trainer)** (33★, MIT), [anki-chess-opening-trainer](https://github.com/gflohr/anki-chess-opening-trainer) (20★), [chessrepeat](https://github.com/jacokyle01/chessrepeat), [ChessAI](https://github.com/fermneto/ChessAI) | Small single-purpose PGN drillers / Anki plugin. | Free | Yes | **Anki-style "again / hard / good / easy" grading.** Users know the model; don't invent new grading verbs. |
| **Lichess Study "Practice"** ([/study](https://lichess.org/study), [/practice](https://lichess.org/practice)) | Make a study from a chapter tree, practice it against the engine: it plays the opponent's moves, you must find yours. **No SRS** — immediate, unscheduled repetition. | Free | lila is AGPL, but no packaged "studies server" | **Opponent auto-plays your book's replies at random.** Drilling feels like a game, not a flashcard. Trivial once lines are a tree. |
| **Lichess Opening Explorer** ([/analysis](https://lichess.org/analysis) → explorer; API [explorer.lichess.org/masters](https://explorer.lichess.org/masters?play=e2e4)) | Position lookup with win% from masters DB and lichess DB. | Free | Yes (AGPL, [lila-openingexplorer](https://github.com/lichess-org/lila-openingexplorer)) | **`?play=e2e4,c7c5` → W/D/L + a move list with `opening:{eco,name}` per move.** Free, no key; use it as our ECO/name oracle instead of shipping an ECO table. Verified working (§4). |

**GitHub searches run** (`api.github.com/search/repositories`, sort=stars): `"chess opening trainer"` → 451 repos, `"spaced repetition chess"` → 153, `"pgn trainer"` → 78, `"chess repertoire trainer"` → 81. Top by stars: patzer 86, chessdriller 64, PGN-Drill-Forge 57, merge-pgn 35, Chess-PGN-Trainer 33, tabia 28, Chessstack 14, ChessAI 12.

### Gaps we can fill (honest version)

**The drill half is a solved problem.** Chessable nails move-level SRS; Listudy, chessdriller, tabia, Chessstack, Chess Tempo and Patzer all give a free or self-hostable opening trainer *today*. "SRS opening trainer" would make us the sixth-best option.

The gap is the **join** between drilling and your actual games:

1. **"Why is this card in my deck?"** No mainstream tool schedules a line *because you lost to it*. Chess Tempo shows deviations but only for games played on Chess Tempo. OpeningTree shows stats but can't drill. **Neither feeds "you lost 4 games in this line → schedule it" back into the scheduler.** That loop is the product.
2. **Drill what you actually face, ranked.** OpeningTree shows frequency; Chessable shows repertoire. Nobody says *"opponents play 1...c5 38% of the time and you have no prep — learn these 3 lines first."*
3. **Self-hosted + your real games + no account.** Chessstack, Patzer and tabia each hold two of those three; none makes the game↔repertoire loop the centre.
4. **Cheap deployment.** Listudy needs Elixir+Postgres, Chessstack needs Postgres, Patzer is one container with SQLite. **SQLite single-file is the right target** — PGN, SRS state and aggregates in one `opening-lab.db` you can `cp`.

What **not** to build: our own ECO table (use headers + explorer), our own engine analysis, our own SRS math (port FSRS), or a course marketplace.

---

## 2. CHESS.COM PUBLIC API (verified)

Docs: <https://www.chess.com/news/view/published-data-api> — no key, no OAuth, JSON over HTTPS, `access-control-allow-origin: *`.

### Endpoints

| Purpose | Endpoint |
|---|---|
| Player profile | `https://api.chess.com/pub/player/{username}` |
| Player stats | `https://api.chess.com/pub/player/{username}/stats` |
| **List of monthly archives** | `https://api.chess.com/pub/player/{username}/games/archives` |
| **Games for a month (JSON)** | `https://api.chess.com/pub/player/{username}/games/{YYYY}/{MM}` |
| **PGN for a month (multigame)** | `https://api.chess.com/pub/player/{username}/games/{YYYY}/{MM}/pgn` |
| Ongoing / daily games | `https://api.chess.com/pub/player/{username}/games` |

`archives` returns fully-qualified URLs in **ascending chronological order**; `{YYYY}/{MM}` is the month of the *game end*.

### Headers — User-Agent is mandatory and must look like an app

Verified matrix against `GET /pub/player/hikaru`:

| `User-Agent` sent | Result |
|---|---|
| *(absent — curl default)* / `curl/8.14.1` / *(empty)* | **403** |
| `Mozilla/5.0 … Chrome/124 Safari/537.36` | **403** ← browser spoofing does *not* work |
| `Go-http-client/1.1` | **403** |
| `opening-lab-research/0.1` · `chess-trainer` · `node` · `PostmanRuntime/7.36.0` · `okhttp/4.9.0` | **200** |

403 body is a Cloudflare `Just a moment...` challenge page. **Rule:** send a distinctive app UA with contact info, e.g.
`User-Agent: opening-lab/0.1 (self-hosted chess opening trainer; +https://github.com/you/opening-lab)`.
Node's `fetch` sends `node` and got 200 — **don't rely on that**, set it explicitly. (The docs never mention a UA requirement; the block is undocumented behaviour.)

### Rate limits

Docs, verbatim: *"Your serial access rate is unlimited. If you always wait to receive the response to your previous request before making your next request, then you should never encounter rate limiting. However, if you make requests in parallel … some requests may be blocked … You should be prepared to accept a 429 Too Many Requests response … If you supply a recognizable user-agent that contains contact information, then if we must block you application we will attempt to contact you."*

Measured here: 15 back-to-back sequential GETs of a 1.86 MB month archive → **15× 200, no 429**; 5 truly parallel GETs → **5× 200**. Treat as: **sequential only, one month at a time, back off on 429.** Responses carry `ETag`/`Last-Modified`, `cache-control: public, max-age=5`, `cf-cache-status` — cache locally, don't re-pull months we already have.

### Response shape

`GET /player/hikaru/games/archives` → `{"archives":[...]}` — hikaru: **156** entries, `2014/01` … `2026/12`.

`GET /player/erik/games/2023/06` → `{"games":[…]}`, each game:

```json
{
  "url": "https://www.chess.com/game/live/79390233637",
  "pgn": "…full PGN text…",
  "time_control": "180",
  "end_time": 1685651426,                         // unix seconds → game date
  "rated": true,
  "accuracies": {"white": 54.74, "black": 57.25}, // optional
  "tcn": "mCYQlBZJ…",                             // their move encoding, ignore
  "uuid": "4248acdd-00ba-11ee-921f-6cfe544c0428",
  "initial_setup": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  "fen": "4kr1b/4Nn1R/…",
  "time_class": "blitz",                          // bullet|blitz|rapid|daily
  "rules": "chess",                               // chess|chess960|bughouse|kingofthehill|threecheck|crazyhouse
  "white": {"rating":1877,"result":"win",    "@id":"…/player/erik",      "username":"erik",      "uuid":"…"},
  "black": {"rating":1911,"result":"timeout","@id":"…/player/zachwinter","username":"zachwinter","uuid":"…"},
  "eco": "https://www.chess.com/openings/Caro-Kann-Defense-Exchange-Variation...4.Bd3-Nc6-5.c3-Nf6-6.h3"
}
```

`white/black.result` values seen: `win, resigned, checkmated, timeout, agreed, repetition, stalemate, insufficient, 50move, timevsinsufficient`. **Take `Result` from the PGN header**; use `result` only for how it ended.

`/games/{Y}/{M}/pgn` → `content-type: application/vnd.chess-pgn; charset=utf-8`, `content-disposition: attachment; filename="ChessCom_hikaru_202611.pgn"`. Plain multigame PGN, one `[Event …]` block per game.

Empty month → `200 {"games":[]}` (**not** 404). Unknown user → `404 {"code":0,"message":"User \"…\" not found."}`. Mixed-case username → **301**; lowercase it before calling.

### curl (works from here)

```bash
UA="opening-lab/0.1 (self-hosted chess opening trainer; +https://example.com)"
curl -s -H "User-Agent: $UA" "https://api.chess.com/pub/player/hikaru/games/archives"
curl -s -H "User-Agent: $UA" "https://api.chess.com/pub/player/erik/games/2023/06"
curl -s -H "User-Agent: $UA" -o erik_2023-06.pgn \
     "https://api.chess.com/pub/player/erik/games/2023/06/pgn"
```

### ECO / opening headers in chess.com PGN — **yes, two of them**

Real headers (Hikaru live 2026-11 and erik daily 2023-06):

```
[ECO "A41"]
[ECOUrl "https://www.chess.com/openings/Modern-Defense-3.Nc3-Bg7-4.Nf3-Nc6"]
```

* **`[ECO "…"]`** → 3-char code (`A41`, `B08`, `C25`, …).
* **`[ECOUrl "…"]`** → chess.com's opening page; **the last path segment is the name with hyphens as spaces**: `Modern-Defense-3.Nc3-Bg7-4.Nf3-Nc6` → `Modern Defense 3.Nc3 Bg7 4.Nf3 Nc6`.
* **No `[Opening "…"]` header** (unlike lichess) — 0 of 1045 games in hikaru 2024/01 had one.
* Coverage: **1045/1045** (hikaru 2024/01), **587/587** (hikaru 2026/11), **88/88** (erik 2023/06), **44/44** (hikaru 2014/01) have both.
* Top-level JSON `"eco"` is the **URL**, *not* the code, and is absent on the one chess960 game. Take the code from the PGN header.

→ **Parse ECO from PGN; derive `opening_name` from the ECOUrl slug; treat ECOUrl as a free canonical line key** (same line ⇒ identical ECOUrl ⇒ perfect grouping for "which line did I lose in?").

---

## 3. LICHESS API (verified)

Docs: <https://lichess.org/api> · OpenAPI: <https://github.com/lichess-org/api> (`doc/specs/lichess-api.yaml`). No key for public data.

| Purpose | Endpoint |
|---|---|
| **User profile** | `GET https://lichess.org/api/user/{username}` (`trophies`, `profile`, `rank`, `fideId`) |
| **Export games** | `GET https://lichess.org/api/games/user/{username}` |
| **Ongoing / last game** | `GET https://lichess.org/api/user/{username}/current-game` |
| Single game PGN | `GET https://lichess.org/game/export/{gameId}` |
| Opening explorer (masters) | `GET https://explorer.lichess.org/masters?play=e2e4` |

### `/api/games/user/{u}` params (from the spec)

`since`, `until` (**unix milliseconds**, min 1356998400070), `max` (≥1; omitted = all), `vs`, `rated`, `perfType` (comma-separated: `ultraBullet,bullet,blitz,rapid,classical,correspondence,chess960,crazyhouse,antichess,atomic,horde,kingOfTheHill,racingKings,threeCheck`), `color` (`white|black`), `analysed`, `moves` (default true), **`pgnInJson`** (default false), `tags` (default true), `clocks`, `evals`, `accuracy`, **`opening`** (default **false** — must set `opening=true` or you get no ECO/name), `division`, `ongoing`, `finished`, `literate`, `lastFen`, `withBookmarked`, `sort` (`dateAsc|dateDesc`, default desc).

Format is chosen by the **`Accept` header**: `application/x-chess-pgn` (default) or `application/x-ndjson`.
**`pgnInJson=true` only works with `Accept: application/x-ndjson`.** Verified: without it, `?pgnInJson=true&max=1` returned `content-type: application/x-chess-pgn` and plain PGN text.

### Rate limits + streaming

Docs, verbatim: *"All requests going to lichess.org MUST include a `User-Agent` header with your website URL, or the name of your application, or a contact email… Requests missing an appropriate `User-Agent` header may be rejected or rate limited."* and *"All requests are rate limited using various strategies… **Only make one request at a time.** If you receive an HTTP response with a 429 status… waiting one minute before retrying will be sufficient."*
Game export is also **throttled**: anonymous 20 games/sec, OAuth2 30/sec, own games over OAuth 60/sec.

NDJSON is genuinely **streamed**: the client must read `res.body` with a `TextDecoder` and split on `\n` — never `await res.json()`. One JSON object per line, no wrapper array.

### Shapes

`GET /api/user/thibault` → `application/json`; keys `id, username, perfs{…}, flair, patron, patronColor, verified, createdAt, profile, seenAt, playTime{total,tv}, url, count{all,rated,win,loss,draw,playing,import,…}, streamer`. Perf buckets: `ultraBullet, bullet, blitz, rapid, classical, correspondence, chess960, kingOfTheHill, threeCheck, antichess, atomic, horde, racingKings`.

`GET /api/games/user/thibault?max=1&pgnInJson=true&opening=true` + `Accept: application/x-ndjson` → **one line**:

```json
{"id":"FNe0bkfo","rated":true,"variant":"standard","speed":"blitz","perf":"blitz",
 "createdAt":1796064171905,"lastMoveAt":1796065026803,"status":"resign","source":"pool",
 "players":{"white":{"user":{"name":"genn2812-l","id":"genn2812-l"},"rating":1802,"ratingDiff":-7},
            "black":{"user":{"name":"thibault","flair":"symbols.transgender-flag","patron":true,
                             "patronColor":10,"id":"thibault"},"rating":1742,"ratingDiff":7}},
 "winner":"black",
 "opening":{"eco":"A43","name":"Benoni Defense: Benoni Gambit Accepted","ply":3},
 "moves":"d4 c5 dxc5 Nc6 e4 e5 …",
 "pgn":"[Event \"rated blitz game\"]\n[Site \"https://lichess.org/game/FNe0bkfo\"]\n…"}
```

Field notes (measured over 40 games): always `id, rated, variant, speed, perf, createdAt, lastMoveAt, status, source, players, moves, clock` (+`pgn` when requested, +`opening` when requested); `winner` absent on draws (38/40); `arenaTour` only for arena games. `status` seen: `resign, mate, outoftime, draw` (also `stalemate, timeout, unknown, cheat, noStart, abandoned`). `players.{c}` may carry `aiLevel` instead of `user` for bot games — guard it. `createdAt`/`lastMoveAt` are **unix ms**.

### Opening / ECO

* **JSON:** `"opening":{"eco":"A43","name":"Benoni Defense: Benoni Gambit Accepted","ply":3}` — `ply` = depth the book naming goes to, a free "book ends here" hint. Needs `opening=true`.
* **PGN:** `[ECO "A43"]` and **`[Opening "Benoni Defense: Benoni Gambit Accepted"]`** — the `[Opening]` tag is lichess-only. **Without `opening=true` there is neither tag** (verified: 0 matches).
* `current-game` returns the ongoing game (moves delayed 3 plies) **or the last finished game**; defaults `opening=true, clocks=true, evals=true`. `content-type` is `text/plain` or JSON per `Accept`. For an idle user it returned **200 with the last game's PGN** — not a 404, so don't use it as an "is playing" probe. Unknown user → `404` HTML.

### Explorer (ECO oracle)

`GET https://explorer.lichess.org/masters?play=e2e4` → 200:
`{"white":431551,"draws":610338,"black":326236,"moves":[{"uci":"c7c5","san":"c5","averageRating":2396,"white":194269,"draws":273851,"black":159166,"game":null,"opening":{"eco":"B20","name":"Sicilian Defense"}},…],"topGames":[…],"opening":{"eco":"B00","name":"King's Pawn Game"}}`
**Caveat, verified:** `/masters` → 200, but `/lichess` and `/player` on `explorer.lichess.org` and `explorer.lichess.ovh` → **401 Authorization Required** (nginx) from this machine. Don't build on `/lichess` being open.

### curl (works from here)

```bash
UA="opening-lab/0.1 (self-hosted chess opening trainer; +https://example.com)"

curl -s -H "User-Agent: $UA" "https://lichess.org/api/user/thibault"

curl -s -H "User-Agent: $UA" -H "Accept: application/x-ndjson" \
  "https://lichess.org/api/games/user/thibault?max=1&pgnInJson=true&opening=true"

# last 2 rated blitz games in 2025 (since/until are unix MILLISECONDS)
curl -s -H "User-Agent: $UA" -H "Accept: application/x-ndjson" \
  "https://lichess.org/api/games/user/thibault?max=2&pgnInJson=true&opening=true&rated=true&perfType=blitz&since=1735689600000&until=1767225600000"

curl -s -H "User-Agent: $UA" "https://lichess.org/api/user/thibault/current-game"
```

---

## 4. EXPERIMENT — what actually happened on this box

**Both APIs are reachable. chess.com is NOT blocked** — it rejects bad User-Agents (§2) but returns 200 with an app UA.

### 4a. chess.com monthly archive list for `hikaru`

```bash
curl -s -H "User-Agent: $UA" "https://api.chess.com/pub/player/hikaru/games/archives"
# HTTP/2 200 · content-type: application/json; charset=utf-8 · content-length: 8750 · cf-cache-status: HIT
```

First 40 lines of the real body (pretty-printed here; on the wire it's one line):

```json
{
  "archives": [
    "https://api.chess.com/pub/player/hikaru/games/2014/01",
    "https://api.chess.com/pub/player/hikaru/games/2014/02",
    "https://api.chess.com/pub/player/hikaru/games/2014/03",
    "https://api.chess.com/pub/player/hikaru/games/2014/04",
    "https://api.chess.com/pub/player/hikaru/games/2014/05",
    "https://api.chess.com/pub/player/hikaru/games/2014/06",
    "https://api.chess.com/pub/player/hikaru/games/2014/07",
    "https://api.chess.com/pub/player/hikaru/games/2014/08",
    "https://api.chess.com/pub/player/hikaru/games/2014/09",
    "https://api.chess.com/pub/player/hikaru/games/2014/10",
    "https://api.chess.com/pub/player/hikaru/games/2014/11",
    "https://api.chess.com/pub/player/hikaru/games/2014/12",
    "https://api.chess.com/pub/player/hikaru/games/2015/01",
    "https://api.chess.com/pub/player/hikaru/games/2015/02",
    "https://api.chess.com/pub/player/hikaru/games/2015/03",
    "https://api.chess.com/pub/player/hikaru/games/2015/04",
    "https://api.chess.com/pub/player/hikaru/games/2015/05",
    "https://api.chess.com/pub/player/hikaru/games/2015/06",
    "https://api.chess.com/pub/player/hikaru/games/2015/07",
    "https://api.chess.com/pub/player/hikaru/games/2015/08",
    "https://api.chess.com/pub/player/hikaru/games/2015/09",
    "https://api.chess.com/pub/player/hikaru/games/2015/10",
    "https://api.chess.com/pub/player/hikaru/games/2015/11",
    "https://api.chess.com/pub/player/hikaru/games/2015/12",
    "https://api.chess.com/pub/player/hikaru/games/2016/01",
    "https://api.chess.com/pub/player/hikaru/games/2016/02",
    "https://api.chess.com/pub/player/hikaru/games/2016/03",
    "https://api.chess.com/pub/player/hikaru/games/2016/04",
    "https://api.chess.com/pub/player/hikaru/games/2016/05",
    "https://api.chess.com/pub/player/hikaru/games/2016/06",
    "https://api.chess.com/pub/player/hikaru/games/2016/07",
    "https://api.chess.com/pub/player/hikaru/games/2016/08",
    "https://api.chess.com/pub/player/hikaru/games/2016/09",
    "https://api.chess.com/pub/player/hikaru/games/2016/10",
    "https://api.chess.com/pub/player/hikaru/games/2016/11",
    "https://api.chess.com/pub/player/hikaru/games/2016/12",
    "https://api.chess.com/pub/player/hikaru/games/2017/01",
    "https://api.chess.com/pub/player/hikaru/games/2017/02",
    "https://api.chess.com/pub/player/hikaru/games/2017/03",
    ...
    "https://api.chess.com/pub/player/hikaru/games/2026/12"   // last entry
  ]
}
```
156 entries, `2014/01` → `2026/12`.

PGN headers actually returned (erik daily; identical set on live games) — reflowed to fit, one tag per original line:

```
[Event "Let's Play!"]        [Site "Chess.com"]      [Date "2023.05.24"]
[White "Brudo_the_Chess_King"]  [Black "erik"]       [Result "1/2-1/2"]
[CurrentPosition "8/8/b7/P7/1P6/1NKp4/4k3/8 b - - 2 59"]   [Timezone "UTC"]
[ECO "B08"]
[ECOUrl "https://www.chess.com/openings/Pirc-Defense-Classical-Variation-4...Bg7-5.Be3-O-O-6.Qd2"]
[UTCDate "2023.05.24"]  [UTCTime "21:33:08"]  [WhiteElo "1147"]  [BlackElo "1403"]
[TimeControl "1/259200"]  [Termination "Game drawn by agreement"]
[StartTime "21:33:08"]  [EndDate "2023.06.03"]  [EndTime "05:02:54"]
[Link "https://www.chess.com/game/daily/521530705"]
```

Sizes to plan for: hikaru 2026/11 = **587 games / 1.86 MB PGN**; hikaru 2024/01 JSON = **1045 games / 4.36 MB**.

### 4b. lichess export for `thibault`, `max=1`

```bash
curl -s -H "User-Agent: $UA" -H "Accept: application/x-ndjson" \
  "https://lichess.org/api/games/user/thibault?max=1&pgnInJson=true&opening=true"
# HTTP/2 200 · content-type: application/x-ndjson; charset=utf-8 · 1 line
```

First 40 lines (pretty-printed from that single line):

```json
{
  "id": "FNe0bkfo",
  "rated": true,
  "variant": "standard",
  "speed": "blitz",
  "perf": "blitz",
  "createdAt": 1796064171905,
  "lastMoveAt": 1796065026803,
  "status": "resign",
  "source": "pool",
  "players": {
    "white": {
      "user": { "name": "genn2812-l", "id": "genn2812-l" },
      "rating": 1802,
      "ratingDiff": -7
    },
    "black": {
      "user": {
        "name": "thibault",
        "flair": "symbols.transgender-flag",
        "patron": true,
        "patronColor": 10,
        "id": "thibault"
      },
      "rating": 1742,
      "ratingDiff": 7
    }
  },
  "winner": "black",
  "opening": { "eco": "A43", "name": "Benoni Defense: Benoni Gambit Accepted", "ply": 3 },
  "moves": "d4 c5 dxc5 Nc6 e4 e5 Nc3 Bxc5 Nf3 Nf6 Bd3 O-O O-O d6 Bg5 Be6 a3 h6 Bh4 g5 …",
  "pgn": "[Event \"rated blitz game\"]\n[Site \"https://lichess.org/game/FNe0bkfo\"]\n[Date \"2026.11.30\"]\n…[ECO \"A43\"]\n[Opening \"Benoni Defense: Benoni Gambit Accepted\"]\n\n1. d4 c5 2. dxc5 Nc6 … 0-1\n"
}
```

Same game, default PGN format (first 20 lines):

```
[Event "rated blitz game"]
[Site "https://lichess.org/game/FNe0bkfo"]
[Date "2026.11.30"]
[Round "-"]
[White "genn2812-l"]
[Black "thibault"]
[Result "0-1"]
[GameId "FNe0bkfo"]
[UTCDate "2026.11.30"]
[UTCTime "18:42:51"]
[WhiteElo "1802"]
[BlackElo "1742"]
[WhiteRatingDiff "-7"]
[BlackRatingDiff "+7"]
[Variant "Standard"]
[TimeControl "300+3"]
[ECO "A43"]
[Opening "Benoni Defense: Benoni Gambit Accepted"]
[Termination "Normal"]
```

### 4c. Which field carries ECO / opening name

| Source | ECO code | Opening name | Notes |
|---|---|---|---|
| chess.com JSON game | `pgn` → `[ECO "A43"]` | `[ECOUrl]` slug, or JSON `"eco"` URL | no `[Opening]` tag; JSON `eco` is a URL not a code |
| chess.com PGN endpoint | `[ECO]` | from `[ECOUrl]` | 100 % coverage in every month sampled |
| lichess NDJSON | `opening.eco` | `opening.name` (+`opening.ply`) | **needs `opening=true`** |
| lichess PGN | `[ECO]` | **`[Opening]`** | needs `opening=true`, else absent |
| lichess explorer | `moves[].opening.{eco,name}`, `opening.{eco,name}` | same | free oracle for PGN paste / missing ECO |

### 4d. Fallbacks (not needed today, but cheap)

1. **Lichess-only import** — works fully; chess.com adds little lichess can't supply.
2. **PGN paste** — accept a `.pgn` file/textarea; covers chess.com outages, other sites, OTB. ~30 lines with `chess.js`; the universal escape hatch (Patzer and Pawn Appétit both ship it).
3. If chess.com ever blocks us for real: back off to 1 req / 2 s and surface a "paste your PGN" CTA instead of an error.

---

## 5. RECOMMENDED MINIMAL SCHEMA

One SQLite file, `opening-lab.db` (`better-sqlite3`). Store the PGN **and** the derived bits — disk is free, re-parsing at read time is not.

| column | type | source / rule |
|---|---|---|
| `id` | `TEXT PK` | `'{source}:{source_game_id}'` → `chesscom:live/79390233637`, `lichess:FNe0bkfo`, `pgn:sha1(normalised pgn)`. Re-import idempotent. |
| `source` | `TEXT NOT NULL` | `chesscom \| lichess \| pgn` |
| `source_game_id` | `TEXT` | chess.com `url` last segment / lichess `id` / NULL for pasted PGN |
| `url` | `TEXT` | chess.com JSON `url`; lichess `https://lichess.org/{id}` |
| `date` | `TEXT` ISO `YYYY-MM-DD` | chess.com `[UTCDate]` or `end_time`; lichess `createdAt` (ms→s) |
| `date_ts` | `INTEGER` | unix seconds — **index this**, not the string |
| `white`, `black` | `TEXT NOT NULL` | PGN `[White]` / `[Black]` |
| `result` | `TEXT NOT NULL` | PGN `[Result]` → `1-0 \| 0-1 \| 1/2-1/2` |
| `user_color` | `TEXT NOT NULL` | `white \| black` — which PGN name matches the imported username |
| `user_result` | `TEXT NOT NULL` | `win \| loss \| draw` — derived; **every aggregate filters on this** |
| `eco` | `TEXT` | chess.com `[ECO]`; lichess `opening.eco` / `[ECO]`; nullable |
| `opening_name` | `TEXT` | lichess `opening.name`; chess.com from `[ECOUrl]` slug; else explorer lookup |
| `opening_url` | `TEXT` | chess.com `[ECOUrl]` — free canonical line key for grouping |
| `opening_ply` | `INTEGER` | lichess `opening.ply`; else NULL |
| `time_class` | `TEXT` | chess.com `time_class`; lichess `speed` (`bullet\|blitz\|rapid\|classical\|correspondence\|daily`) |
| `variant` | `TEXT DEFAULT 'standard'` | chess.com `rules`; lichess `variant` — **exclude non-standard from stats** |
| `rated` | `INTEGER 0/1` | chess.com `rated`; lichess `rated` |
| `user_rating` | `INTEGER` | chess.com `white/black.rating`; lichess `players.{color}.rating` |
| `opponent`, `opponent_rating` | `TEXT`, `INTEGER` | the PGN name (and rating) that isn't the user |
| `pgn` | `TEXT NOT NULL` | **verbatim** as received |
| `moves_san` | `TEXT NOT NULL` | JSON array `["d4","c5","dxc5",…]` — parse with `chess.js` (gives legality checking free) |
| `line_key` | `TEXT NOT NULL` | **first N plies space-joined** (`N=12` ⇒ 6 moves): `"d4 c5 dxc5 Nc6 e4 e5 Nc3 Bxc5 Nf3 Nf6 Bd3 O-O"` — the aggregation key |
| `ply_count` | `INTEGER` | `moves_san.length` |
| `imported_at` | `INTEGER` | unix seconds |

```sql
CREATE TABLE games (
  id              TEXT PRIMARY KEY,
  source          TEXT NOT NULL CHECK (source IN ('chesscom','lichess','pgn')),
  source_game_id  TEXT,
  url             TEXT,
  date            TEXT NOT NULL,
  date_ts         INTEGER NOT NULL,
  white           TEXT NOT NULL,
  black           TEXT NOT NULL,
  result          TEXT NOT NULL,
  user_color      TEXT NOT NULL CHECK (user_color IN ('white','black')),
  user_result     TEXT NOT NULL CHECK (user_result IN ('win','loss','draw')),
  eco             TEXT,
  opening_name    TEXT,
  opening_url     TEXT,
  opening_ply     INTEGER,
  time_class      TEXT,
  variant         TEXT NOT NULL DEFAULT 'standard',
  rated           INTEGER NOT NULL DEFAULT 1,
  user_rating     INTEGER,
  opponent        TEXT,
  opponent_rating INTEGER,
  pgn             TEXT NOT NULL,
  moves_san       TEXT NOT NULL,   -- JSON array
  line_key        TEXT NOT NULL,   -- first 12 plies, space-joined
  ply_count       INTEGER NOT NULL,
  imported_at     INTEGER NOT NULL
);
CREATE INDEX idx_games_date ON games(date_ts DESC);
CREATE INDEX idx_games_eco  ON games(eco);
CREATE INDEX idx_games_line ON games(line_key);
CREATE INDEX idx_games_sr   ON games(user_color, user_result);
CREATE UNIQUE INDEX idx_games_uid ON games(source, source_game_id);
```

**Why these derived fields specifically**

* **`line_key`** is the whole aggregation engine: `GROUP BY line_key` = "lines I actually face"; `GROUP BY eco` = families; `GROUP BY opening_url` (chess.com) = exact-variation grouping, finer than ECO alone. Compute once at import, never at query time.
* **`moves_san` as JSON** lets you render without a PGN parser, diff a game against a repertoire line to find the **first deviation ply** with a plain array compare, and derive extra prefixes (`line_key_8`, `line_key_20`) later without re-parsing.
* **`user_result` materialised** removes the `user_color`+`result` join from every dashboard query.
* **`opening_ply`** (lichess only) marks where book ends, so "you left theory on move 9" is a one-liner.
* All `TEXT`/`INTEGER` — SQLite has no date type; keep `date` readable, `date_ts` for ranges.

**Storage sanity check:** ~4 KB PGN/game → 5 000 games ≈ 20 MB PGN + ~5 MB derived ≈ **25 MB**, one file. Fine.

**Import flow (contract, not code)**

1. `GET /api/user/{u}` / `GET /pub/player/{u}` → 404 → "user not found", no import job.
2. **chess.com:** fetch `games/archives` (1 request), then iterate archives **sequentially**, skipping months already imported (track `last_imported_month` per account). Prefer `/games/{Y}/{M}` JSON — `time_class`, `rules`, `white/black.result` come without aligning PGN blocks.
3. **lichess:** one NDJSON call, `Accept: application/x-ndjson`, `pgnInJson=true&opening=true&rated=true`, `since` = newest imported `date_ts × 1000`, `perfType` from user choice. **Stream and insert per line** — don't buffer the body.
4. Parse `[Result]`, `[ECO]`, `[ECOUrl]`, `[UTCDate]`; `chess.js` → `moves_san`; slice `line_key`.
5. `INSERT OR IGNORE` on `(source, source_game_id)` → re-imports free and idempotent.
6. PGN paste: same parser, `source='pgn'`, `id='pgn:'+sha1(pgn)`.

---

## Cited URLs

**APIs** — chess.com docs <https://www.chess.com/news/view/published-data-api> (endpoints `https://api.chess.com/pub/player/{u}`, `…/games/archives`, `…/games/{Y}/{M}`, `…/games/{Y}/{M}/pgn`) · lichess <https://lichess.org/api> + spec <https://github.com/lichess-org/api> (endpoints `https://lichess.org/api/user/{u}`, `/api/games/user/{u}`, `/api/user/{u}/current-game`) · explorer <https://explorer.lichess.org/masters?play=e2e4>, <https://github.com/lichess-org/lila-openingexplorer>

**Prior art** — <https://www.chessable.com/> · <https://www.chessreps.com/> (+ /about, /plans) · <https://chesstempo.com/opening-training/>, /membership · <https://listudy.org/>, <https://github.com/ArneVogel/listudy> · <https://www.openingtree.com/>, <https://github.com/openingtree/openingtree> · <https://chessdriller.org/>, <https://github.com/gtim/chessdriller> · <https://github.com/PvtTwinkle/Chessstack> · <https://github.com/SikamikanikoBG/patzer> · <https://github.com/daxaur/tabia> · <https://github.com/Pawn-Appetit/pawn-appetit> · <https://github.com/rodpolako/Chess-PGN-Trainer> · <https://github.com/gflohr/anki-chess-opening-trainer> · <https://lichess.org/study>, <https://lichess.org/practice> · GitHub search <https://api.github.com/search/repositories?q=chess+opening+trainer&sort=stars>

**Raw captures** — `/home/user/projects/opening-lab/.research/`: `cc_archives.json`, `cc_games_2024_01.json`, `cc_2026_11.pgn`, `erik_2306.json`, `li1.ndjson`, `li_pgn_1.txt`, `li40.ndjson`, `exp_masters.json`, `lichess-api.yaml`.
