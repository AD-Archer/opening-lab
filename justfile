# Opening Lab — `just list` to see everything

set shell := ["bash", "-lc"]

# Recipes that touch files assume they run from the project root, which is where
# `just` lives — `just` does not change directory on its own.

_default:
    @just --list

# List all recipes
list:
    @just --list

# Run the app (build once, then serve the API + SPA on one port)
run: build
    @echo "→ http://localhost:8787"
    @npm start

# Start dev servers: API (:8787) + Vite with hot reload (:5180)
dev:
    @echo "→ http://localhost:5180"
    @npm run dev

# Dev servers exposed to your tailnet
dev-web:
    @echo "→ tailnet :5180"
    @npm run dev -- --host 0.0.0.0

# Build the frontend into dist/
build:
    @npm run build

# Verify every opening line is legal chess
check-openings:
    @node --experimental-strip-types scripts/verify-openings.mjs

# Verify the hand-written drill clues (every position covered, no move given away)
check-clues:
    @node --experimental-strip-types scripts/verify-clues.mjs

# TypeScript check
typecheck:
    @npx tsc --noEmit

# Run every check
check: typecheck check-openings
    @echo "all checks passed"

# Verify the SEO surface of a running instance (start one with `just run` first)
check-seo:
    @node scripts/verify-seo.mjs

# Regenerate the icons and the 1200×630 social card from DESIGN.md's palette
# (needs chromium + puppeteer-core; see the script header)
brand:
    @node scripts/make-brand-assets.mjs

# Import your games from chess.com + lichess (uses usernames from Settings)
sync:
    @read -p "chess.com username (blank to skip): " cc; \
     read -p "lichess username (blank to skip): " lc; \
     if [ -n "$$cc" ]; then \
       curl -s -X POST localhost:8787/api/sync -H 'content-type: application/json' \
         -d "{\"source\":\"chess.com\",\"username\":\"$$cc\",\"months\":6}"; echo; \
     fi; \
     if [ -n "$$lc" ]; then \
       curl -s -X POST localhost:8787/api/sync -H 'content-type: application/json' \
         -d "{\"source\":\"lichess\",\"username\":\"$$lc\",\"max\":300}"; echo; \
     fi

# Show what's in the database
db-stats:
    @curl -s localhost:8787/api/health | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).db))'

# Wipe all review progress (keeps your imported games)
reset-progress:
    @curl -s -X POST localhost:8787/api/cards/reset -H 'content-type: application/json' -d '{"openingId":null}'; echo

# Delete the database entirely — fresh start
db-reset:
    @rm -f data/opening-lab.db data/opening-lab.db-wal data/opening-lab.db-shm
    @echo "database removed; it will be recreated on next start"

# Install dependencies
setup:
    @npm install

# Clean build artifacts
clean:
    @rm -rf dist node_modules/.vite
    @echo "cleaned"

# ---------------------------------------------------------------- containers
#
# These expect a `.env` next to the justfile: `cp .env.example .env` and fill
# in POSTGRES_PASSWORD and VITE_SITE_URL first. See DEPLOY.md.

# Build the production image
docker-build site="":
    # VITE_SITE_URL comes from .env unless it is passed as an argument:
    #   just docker-build
    #   just docker-build https://chess.example.org
    @if [ ! -f .env ]; then echo "no .env — cp .env.example .env first" >&2; exit 1; fi
    @if [ -n "{{site}}" ]; then \
       echo "baking VITE_SITE_URL={{site}}"; \
       VITE_SITE_URL="{{site}}" docker compose build app; \
     else \
       docker compose build app; \
     fi

# Start app + Postgres in the background, building if needed
docker-up:
    @if [ ! -f .env ]; then echo "no .env — cp .env.example .env first" >&2; exit 1; fi
    @docker compose up -d --build
    @echo "→ http://localhost:8787"

# Stop the stack, keeping the Postgres volume
docker-down:
    @docker compose down

# Follow the app's logs
logs:
    @docker compose logs -f app

# Follow both services
logs-all:
    @docker compose logs -f
