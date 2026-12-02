# Opening Lab — visual identity

## The brief, in one sentence

A chess opening trainer whose whole point is *explanation*: you look at a position, you play
a move, and the app tells you why that move is the move. The interface has to feel like the
place where chess is written down, and it has to get out of the way of a board and a paragraph.

## What was here before, and why it went

The previous skin was a near-black dashboard (`#0b0f14`) with one amber accent (`#e8a33d`),
every section wrapped in the same `rounded-2xl` card with the same border and the same shadow,
a tracked-out all-caps eyebrow above almost every heading, meta strings joined with `·`, a mono
face for small labels, and `→` glued onto links. That is a costume, not an identity: it says
"dashboard" about a subject that is closer to a printed book. It also actively worked against
the content — 2 200 lines of written theory were being displayed at 12px in low-contrast grey
inside cards.

## The subject

**Chess literature and the tournament score sheet.** Not "chess app". The artefacts that carry
chess writing: the opening monograph with its numbered diagrams and printed captions, the
tournament bulletin with ruled crosstables, the pairing sheet, the score sheet with its ruled
White/Black columns, algebraic notation set as text rather than as code.

Everything below is derived from those objects and their materials: paper, printer's ink, the
two woods of a board, the bottle green of a club's felt, the oxblood of a red pencil.

---

## Colour

The core decision: **this is a paper interface, not a dark one.** The app now contains a great
deal of prose — premises, trade-offs, common mistakes, milestones, per-move reasons — and prose
is read best as ink on paper. A light page also lets the board behave like a diagram printed on
it, which is the single image the whole design is organised around.

| Token        | Hex       | Role |
|--------------|-----------|------|
| `paper`      | `#EFEEE9` | the page. A warm grey stock, not cream — deliberately off `#F4F1EA` |
| `paper-2`    | `#F8F7F3` | the "better stock" used for the few genuinely raised blocks (a model game, a table head) |
| `paper-3`    | `#E4E1D8` | insets, inert meters, the back of a printed cell |
| `rule`       | `#D6D2C7` | every hairline: table rules, section breaks, score sheet columns |
| `ink`        | `#171512` | body text. A warm printer's black, never `#000` |
| `ink-2`      | `#43403A` | strong secondary: captions, table values |
| `ink-3`      | `#66625A` | secondary prose, labels — 5.9:1 on `paper` |
| `ink-4`      | `#8A857A` | decorative only, never load-bearing text |
| `forest`     | `#1E4335` | **the one chromatic voice.** Primary action, "your move", active state, links |
| `forest-2`   | `#2C5A47` | hover |
| `moss`       | `#3F6B4A` | success / correct / mature |
| `clay`       | `#8E3B2E` | a miss, a mistake, a destructive action. Oxblood, not `#ef4444` |
| `wood-light` | `#E7CFAB` | boxwood / maple square |
| `wood-dark`  | `#9C6B44` | walnut / teak square |
| `wood-frame` | `#6B4A33` | the board's frame |

Two chromatics, used as *ink colors* (they appear in text and hairline strokes), never as
backgrounds except at 6–10% tint. No gradient washes anywhere. The only soft shadow in the
product belongs to the board.

Contrast, measured: `ink` on `paper` 15.6:1 · `ink-3` on `paper` 5.9:1 · `forest` on `paper`
9.1:1 · `paper` on `forest` 9.1:1 · `clay` on `paper` 6.2:1. The old `text-ink-400`/`#5b6b7d` on
`#0f141b` (~3.9:1) is gone.

## Type

Two families, clearly distinct, each with one job.

**Newsreader** (Production Type; variable, optical size 6–72, italics 300–600).
The reading face and the display face — one family doing both, using the optical-size axis the
way a book does: the text cut for prose at 16–19px, the display cut for the opening name and
the big figures. It is a face made for continuous reading in a newspaper/monograph register,
which is exactly the register of "why is Bc4 good?". Italic carries variation names, captions
and the diagram caption line.

**Archivo** (variable 400–600).
Controls only: buttons, nav, form inputs, filter chips, table column headers, keyboard hints.
Set small (11–13px) and quiet, so it never competes with the serif. Its squared terminals read
as printed form-work rather than as a product UI.

**Notation is set in the serif.** `e4`, `Nf3`, `O-O`, `Bxc6+` are the content of this app, so
they are set as *text in a chess book*: Newsreader at 500, `font-variant-numeric: tabular-nums`,
`letter-spacing: 0.01em`, inside ruled columns with the move number in a smaller, lighter cut.
Explicitly **not** a monospace face — a mono for notation is the same reflex as a mono for
small data labels, and it makes the moves look like source code. Chess books don't do that.

### Scale (The Elements of Typographic Style, 1.25 ratio, paper sizes)

| Step    | Size / line  | Use |
|---------|--------------|-----|
| display | 40 / 1.02     | page titles, the board's opening name |
| title   | 28 / 1.1      | opening name on a phone, section leaders |
| head    | 20 / 1.25     | section headings |
| lede    | 18 / 1.6      | premise, first paragraph of any page |
| body    | 16 / 1.65     | prose. `max-width: 68ch` (serif, so it may run long) |
| small   | 14 / 1.6      | secondary prose, table cells |
| fine    | 12.5 / 1.5    | captions, labels, meta |
| micro   | 11 / 1.4      | keyboard hints only |

No all-caps, anywhere, at any size. Labels are sentence-case sans or italic serif.

## Layout

The page is a **bulletin sheet**: one measure of text, left-aligned on a fixed baseline, with
rules used as information. Content is not chopped into cards; it is separated by hairline rules
that sit exactly where a printed page would put them — under a table head, before a new section,
between the two columns of a score sheet.

The one object with physical weight is the board: a wood frame, an inset playing surface, file
and rank coordinates printed *in the margin of the frame* rather than on the squares, and a
caption underneath in the manner of a book diagram ("Diagram — White to move after 3.Bc4").
Everything else is flat.

### Study page (opening detail) — desktop

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  Library                                                   Drill this opening │
│                                                                              │
│  Italian Game                                          C50 · White · C50-It │
│  ────────────────────────────────────────────────────────────────────────────│
│                                          │                                   │
│   ╔════════════════════════════╗         │  The theory                       │
│   ║ ┌────────────────────────┐ ║         │  ─────────────────────────────    │
│   ║ │8  · · · · ♚ · · ·      │ ║         │  The Italian argues that White    │
│   ║ │7  ♟ ♟ ♟ ♟ · ♟ ♟ ♟      │ ║         │  can put every piece on a         │
│   ║ │6  · · ♞ · · · · ·      │ ║         │  natural square …                 │
│   ║ │   a b c d e f g h       │ ║         │    ┌─────────────────────────┐    │
│   ║ └────────────────────────┘ ║         │    │ 3.Bc4  Bc4 is the whole  │    │
│   ╚════════════════════════════╝         │    │        idea of the …     │    │
│   Diagram — White to move after 3.Bc4    │    └─────────────────────────┘    │
│                                          │                                   │
│   ‹ ›  1.e4 e5 2.Nf3 Nc6 3.Bc4     reset │  What it costs │ How it goes wrong│
│   ─────────────────────────────────────  │  ────────────────────────────────│
│   FEN …                                  │  · …                              │
│                                          │  You have succeeded if …          │
│                                          │  ─────────────────────────────    │
│                                          │  Watch a real game                │
│                                          │  Caruana – Carlsen, 2020  0–1     │
│                                          ├───────────────────────────────────┤
│                                          │  The repertoire                   │
│                                          │  1.e4  e5  2.Nf3  Nc6  3.Bc4 …    │
│                                          │  ─────────────────────────────    │
│                                          │  Why 3.Bc4: …                     │
└──────────────────────────────────────────────────────────────────────────────┘
```

Left column is sticky on `lg`; the right column is one continuous ruled document — theory first,
because explaining the opening is the job. Reading order on mobile is board → title → theory →
repertoire → about → glossary → progress.

### Drill — 390 × 844

```
┌─────────────────────────────┐
│ ×  Italian Game  3/14   ⋯   │  44px
├─────────────────────────────┤
│ ╔═══════════════════════╗   │
│ ║ ┌───────────────────┐ ║   │
│ ║ │                   │ ║   │
│ ║ │      board        │ ║   │   ← fills the width, capped by height
│ ║ │                   │ ║   │
│ ║ └───────────────────┘ ║   │
│ ╚═══════════════════════╝   │
│ White to play · move 6      │  caption in the diagram register
│ ─────────────────────────── │  line map, drawn as ruled ticks
│ Your move                   │
│ [ Show me this move    H ]  │  44px
└─────────────────────────────┘
```

Board and prompt share the first screen at 390 × 844 with no scrolling (measured, see below).
After answering, the prompt slot becomes the verdict plus **the reason for that move**, which is
the fix for "it doesn't explain any theory": the explanation appears while you are still looking
at the position, not in another tab.

### The other pages

- **Today** — a pairing sheet. A ruled list of the openings due today with side, due count and a
  progress meter, the first row carrying the Review action. No hero card, no big number with a
  label under it.
- **Openings** — a catalogue: one ruled table, columns ECO / opening / side / character / depth /
  progress / actions, with a toolbar of underlined text filters. Collapses to stacked ruled rows
  below `md`.
- **My Games** — crosstables. Tabular serif figures, W/L/D as three separate ruled cells rather
  than `65W · 49L · 9D`.
- **Settings** — a colophon: sections divided by rules, square ink toggles, the database path set
  as a printed footnote.

## Principles

1. **The board is a diagram on a page.** Frame, inset surface, coordinates in the margin, printed
   caption. It is the only object with a shadow; everything else is flat ink on paper. This is
   where all the boldness is spent.
2. **Structure is information.** A rule appears where a score sheet would rule a line: under a
   column head, between the two sides of a table, before a new section. If a rule isn't marking
   something, it isn't there.
3. **Not one card grid.** Blocks are not boxes with borders and radii. The only radius in the
   system is 2px, used on inputs and the board frame's inner edge.
4. **Notation is text.** Serif, tabular, ruled into columns, move numbers lighter and smaller —
   the way a book prints a game, never the way a terminal prints a log.
5. **One chromatic voice.** Bottle green means action and "yours". Oxblood means a miss. Nothing
   else is colored; validation is carried by words and rules, not by hue alone.
6. **Numbers are only used where the content is genuinely a sequence** (the onboarding steps, the
   success milestones) **or a real count** (move numbers, ECO codes, due counts). Never as
   decoration on sections.
7. **Everything is a sentence.** Sentence case everywhere. No eyebrow labels above headings — the
   heading is the label. No `→` on links: a link says what it opens and is underlined.

## What I rejected, and why

- **Keep it dark, swap amber for something else.** The reading load makes dark the wrong call,
  and any dark+single-bright-accent is the exact shape of the previous failure.
- **Cream `#F4F1EA` + high-contrast serif + terracotta.** The other well-known default. I moved
  the paper to a neutral warm grey (`#EFEEE9`) and chose bottle green and oxblood rather than
  clay.
- **Broadsheet: hairline rules, zero radius, dense newspaper columns, drop caps.** I wanted rules
  and I wanted them to mean something, but dense multi-column newspaper layout would fragment the
  prose and imitate a *different* printed object. This is a bulletin/monograph, not a newspaper:
  one column, generous measure, tables only where the data is tabular.
- **A monospace for notation.** Tempting, because scoresheets feel mechanical, but it is the same
  reflex the skill lists, it makes moves look like code, and it fights the reading face.
- **Figurine notation (♘f3 with piece glyphs).** Genuinely book-like, but the glyphs depend on
  font coverage outside our control and would break alignment in the drill's feedback line.
- **Keeping the card grid but making it "flatter".** That is refinement of the thing that failed.
- **An all-sans UI with one serif accent.** Backwards: the serif is the reading face, so it has
  to be the default voice; the sans is the form-work around it.

## Implementation notes

- Tokens live in `src/index.css` under Tailwind v4's `@theme`. A small compatibility layer keeps
  the legacy class names (`.panel`, `.chip`, `.label`, `.kbd`, `.btn*`) mapping onto the new
  palette so nothing renders unstyled during the change.
- Fonts are loaded from Google Fonts via a `<link>` in `index.html` (no new dependency), with a
  system fallback stack that lands on Palatino/Georgia if the network is unavailable.
- Board theme is a document attribute (`data-board`), applied from `App.tsx` rather than only from
  the Settings page, so the board looks the same everywhere.
- `prefers-reduced-motion` disables the board's shadow lift, the shake, and the drill's pacing
  waits exactly as before (the drill's timings are untouched).

---

## Verified, not assumed

Every claim above was measured against the built app served on `:8787` with puppeteer-core and
Chromium at `/usr/bin/chromium`.

**Type check and build.** `npx tsc --noEmit` exits 0 with no output. `npx vite build` succeeds.

**Overflow.** `document.documentElement.scrollWidth === window.innerWidth` holds on all six
routes (`/`, `/library`, `/opening/italian-game`, `/drill`, `/insights`, `/settings`) at
390 × 844, 820 × 1180 and 1440 × 900 — 18 of 18 clean, zero console errors. Additionally
verified at 320 × 720 on all six routes.

**Contrast.** A canvas-normalised WCAG AA audit (it resolves `oklab()` and `color(srgb …)` by
pixel readback, so no false positives) reports **zero failures across all six routes**. One real
defect was found and fixed during the pass: `--color-ink-4` was `#8A857A` at 3.16:1 on paper;
it is now `#6E6961` at about 4.7:1, which keeps the grey ramp two steps deep.

**The board's coordinates.** Measured inside the frame on all three themes: walnut 5.44:1,
green 6.75:1, slate 6.17:1, all at 11px/500. An earlier `color-mix(… 78% …)` value measured
2.64:1 and was replaced.

**The drill at 390 × 844.** The board occupies y=59 to y=425 and the hint button ends at y=567,
so board and prompt are both above the fold with no scrolling (`scrollHeight === 844`). At a
320px width the board squares measure 39 × 39; the hint button, both `Next` buttons and the exit
control are 44px or taller, which is where the touch floor actually applies.

**The theory actually renders.** On `/opening/italian-game` the DOM contains the premise, a
trade-off, a typical mistake, a milestone, and both model-game players (Fabiano Caruana, Magnus
Carlsen). Selecting a move in the repertoire shows that move's `MoveTheory`. In the drill, both
the hint path and the wrong-answer path render `MoveTheory` — verified against the live DOM,
not by reading the source.

**The drill's timing is untouched.** `sed -n '/^const BASE_WAIT/,/^const SPEED_META/p'
src/pages/Drill.tsx` was captured before any change and diffed after every pass; it is byte
identical, including `BASE_WAIT`, `SPEED_SCALE`, `REDUCED_WAIT`, the `opening-lab:drillspeed:v1`
key and `SPEED_META`.

**The AI-design tells are gone.** `grep` over `src/` returns no `uppercase`, no
`rounded-xl`/`rounded-2xl`, no `backdrop-blur`, no `→` in UI copy and no `·` in meta strings.
The only `font-mono` uses left are the FEN readout and the SQLite path, which are data, not
labels.
