# Opening Lab

A chess opening trainer. You drill your repertoire against the app, and it
compares that repertoire with the games you actually play on chess.com and
lichess, so you can see which openings you face that you haven't prepared for.

![Drill: the hint rings the piece, then draws the arrow](docs/screenshots/drill.png)

- **Drill**: the app plays the opponent and you find the book move. The clues
  say what to think about without naming the move.
- **Spaced repetition**: each position is its own card, so you re-drill only
  the move you forgot.
- **14 openings, 56 lines**, every line checked as legal chess.

![An opening: board beside the move tree](docs/screenshots/opening.png)

![My Games: your real games against your repertoire](docs/screenshots/my-games.png)

## Run it

```bash
cp .env.example .env    # set POSTGRES_PASSWORD
just docker-up          # → http://localhost:8787
```

For development, point `DATABASE_URL` at a Postgres you run and use `just dev`
(API on :8787, Vite on :5180). `just check` runs the type check and validates
every opening line. Deployment details are in [DEPLOY.md](DEPLOY.md).

React, TypeScript, Tailwind, Vite, Express and Postgres.
