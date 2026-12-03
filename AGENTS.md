# Opening Lab — agent notes

Project rules live in `/projects/AGENTS.md`. This file covers only what is
specific to Opening Lab: the interaction contract and the mistakes that have
already been made and paid for.

---

## The drill interaction contract

**The governing rule: the board is never locked during practice.** If the user
can see a board, they can touch it. Anything that makes the board feel dead —
a disabled state, a snap-back, a swallowed drag, a "wait for the timer" — is a
bug, regardless of what it was protecting.

This is not a preference. It has been reported four separate times in different
words ("feels unnatural", "I can't continue until I hit space", "moving the
board should move the board", "nothing should stop you from using the board"),
and each time it shipped again because a state machine decided the board was
inert during some phase.

### Phases where the board must accept input

| Phase | Board behaviour |
|---|---|
| `question` | Full: select, drag, click-to-move, promotion, deselect |
| `retry` (after a miss) | Full: the user retries immediately, no keypress needed |
| `feedback` (after a correct move) | **Full.** Selecting and dragging must work. |
| `lineDone` | Full |
| history / review | Full — it is a read-only *view*, but the pieces still respond |

The only phase where moves are not the user's is `opponent` (it is the app's
turn), and even there the board must not look visually broken.

### What advances the rep

Only these two things, and nothing else:

1. **An actual piece move** — a move that is really committed on the board
   (not a selection, not a press, not a deselect, not a drag returned to its
   origin).
2. **The explicit Continue / Next control.**

Explicitly *not* advancing:
- tapping empty squares
- selecting or deselecting a piece
- pressing a piece and releasing it without moving
- the passage of time
- any timer, ever

### Feedback stays until it is acknowledged

After answering, `Correct` / `Not the book move` / `Out of time` and the reason
must remain on screen until the user actually moves a piece or clicks Continue.
They must never fade, time out, or be replaced by the next position on their
own.

A correct answer does **not** require clicking Next. Moving any piece is a
sufficient acknowledgement — that is what makes the rep feel like a
conversation instead of a form.

### Consequences to preserve

- Grading happens once per position. Moving a piece during `feedback` advances;
  it must not re-grade the position that was just answered.
- The graded answer is recorded when leaving feedback, so the 1–4 override
  still applies.
- Submitting a wrong move leaves the position untouched so the user can try
  again from the same board.

---

## Pacing: never solve a reading problem with a timer

The single most expensive mistake in this project's history. The confirmation
carries a ~40-word explanation; that is roughly 2.5 seconds of reading. It was
given a 900ms beat and tuned three times (380 → 1100 → 900ms) while the user
reported "it moves on too fast" every time. The number was never the problem.

**Rules:**
- Auto-advance is **off by default**. The user continues when they have read.
- Any auto-advance that does exist must be **skippable by any tap or key**.
- If you are tempted to change a duration to fix a complaint about pacing,
  first measure the amount of text on screen. If the payload takes longer to
  read than the beat, the timer is the wrong mechanism.

---

## Hints and clues

- Every asking position gets a clue that says what to *think about*, never what
  to play. No SAN move, no piece-plus-destination, no square coordinate.
- Clues are ranked by **usefulness to the move about to be played**, not by how
  easy the fact is to detect. A generic truth ("a knight hasn't moved") must
  never outrank a concrete plan ("the rooks can't see each other yet").
- Never repeat the same clue at consecutive asking plies in one line.
- Hints are study, not failure: they grade 3 (guided) / 2 (blitz), never break
  the streak, and never play the error sound.
- Clues are hand-written per opening, position and book move in
  `src/data/clues/`; `just check-clues` must pass. The board-reading engine in
  `src/lib/hints.ts` is NOT a fallback in the drill: its facts were true but
  unrelated to the move asked for, and an unrelated clue is worse than none.
- The principle's name is printed above the clue as advice, so it must not
  argue with the move: no "Castle early" (`king-safety`), and no "Don't move
  the same piece twice" on a piece's second move.
- The hint is a ladder: the first press rings the piece that moves, the second
  draws an arrow to where it goes. The user always plays the move; a hint that
  plays it for them is not a hint. The ladder is offered after a miss too, and
  a miss does not reveal the book move on its own. A right answer after a hint
  caps the grade, stays out of accuracy, and leaves the streak alone.

---

## Copy

- Delete any sentence that describes what the interface already shows. "The
  board is live, so play it from here" is noise. "The book plays Nf3" is
  information.
- American spellings only: defense, color, center, organize, license, favor,
  toward, analyze, practice.
- No emoji, no exclamation marks, no "supercharge"/"unlock".

---

## Layout invariants

- The board's bounding box must be **identical** in every phase. No `dvh` in the
  board's width calculation — it changes when mobile browser chrome hides, which
  resizes the board mid-gesture.
- Board + prompt visible together at 390×844 without scrolling.
- No horizontal overflow at 320px.
- Respect `prefers-reduced-motion`.
- The drill header holds the opening, the line name, "Line X of Y" and the two
  line actions (Restart, Skip). Preferences (mode, opponent pace, Auto-next)
  live behind the settings gear, never as toggles in the bar.
- The opening page shows one section at a time (Moves / Theory / About /
  Progress) beside the board; do not stack them back into one long column.

---

## Definition of done for any drill change

Measure, do not assume:

1. Wait 6 seconds after a correct move with **zero input** — the position must
   not have changed and the feedback must still be visible.
2. Play a correct move, then move a different piece — it must advance.
3. Drag a piece during `feedback` — it must not be swallowed, and must not
   grade twice.
4. Board box identical across question / retry / feedback / lineDone / history.
5. `npx tsc --noEmit` clean, `npx vite build` clean, zero console errors.
