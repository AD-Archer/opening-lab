# Opening Lab

A **FREE** chess opening trainer. You drill your repertoire against the app, and it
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

## Self-host

The image is published to `ghcr.io/ad-archer/opening-lab` for amd64 and arm64.
Save [selfhost/docker-compose.yml](selfhost/docker-compose.yml) in an empty
folder:

```yaml
name: opening-lab

services:
  db:
    image: postgres:17-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: opening_lab
      POSTGRES_USER: opening_lab
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD in .env}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U opening_lab -d opening_lab -h 127.0.0.1']
      interval: 5s
      retries: 12

  app:
    image: ghcr.io/ad-archer/opening-lab:latest
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    environment:
      DATABASE_URL: postgres://opening_lab:${POSTGRES_PASSWORD}@db:5432/opening_lab
      COOKIE_SECURE: ${COOKIE_SECURE:-}         # 0 for plain http on a LAN address
      WEBAUTHN_RP_ID: ${WEBAUTHN_RP_ID:-localhost}
      WEBAUTHN_ORIGIN: ${WEBAUTHN_ORIGIN:-http://localhost:8787}
      ADMIN_EMAIL: ${ADMIN_EMAIL:-}
    ports:
      - '${APP_PORT:-8787}:8787'
    read_only: true
    tmpfs: [/tmp]
    security_opt: [no-new-privileges:true]

volumes:
  pgdata:
```

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env
echo "COOKIE_SECURE=0" >> .env   # only if you open it over plain http, e.g. http://192.168.1.20:8787
docker compose up -d             # → http://<server>:8787
```

Update with `docker compose pull && docker compose up -d`. Passkeys need https
and matching `WEBAUTHN_RP_ID` / `WEBAUTHN_ORIGIN`; see [DEPLOY.md](DEPLOY.md).

## Develop

Point `DATABASE_URL` at a Postgres you run and use `just dev` (API on :8787,
Vite on :5180). `just check` runs the type check and validates every opening
line. Every push to `main` builds and publishes the image.

React, TypeScript, Tailwind, Vite, Express and Postgres.
