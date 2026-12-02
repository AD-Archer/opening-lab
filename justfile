# Opening Lab — `just list` to see everything

set shell := ["bash", "-lc"]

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

# TypeScript check
typecheck:
    @npx tsc --noEmit

# Run every check
check: typecheck check-openings
    @echo "all checks passed"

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
