# Opening Lab — production image.
#
# Two stages. The build stage has every dev dependency (Vite, Tailwind,
# TypeScript); the runtime stage has only what the server needs to boot, plus
# the built SPA. Nothing from `node_modules` before `npm prune --omit=dev`
# crosses the boundary.
#
#   docker build -t opening-lab .
#   docker run --rm -p 8787:8787 --env-file .env opening-lab
#
# Override the canonical origin for the domain you actually deploy on — it is
# compiled into index.html, robots.txt and sitemap.xml:
#
#   docker build --build-arg VITE_SITE_URL=https://chess.example.org -t opening-lab .
#
# Base image: node:24-alpine is the current LTS line. The server itself only
# needs Node 20.12+ (for --env-file-if-exists), and node:sqlite — used by the
# one-shot SQLite import script — needs 22+.

# ---------------------------------------------------------------- build stage

# The build stage runs on the machine doing the build, whatever platform the
# image is for. Its output is platform-independent: the SPA is static files and
# every production dependency is plain JavaScript (pg without pg-native), so the
# pruned node_modules runs unchanged on arm64. Only the runtime stage below is
# built per platform, which keeps a multi-arch build out of slow emulation.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build

WORKDIR /app

# Only the manifests first, so a source-only change does not re-run npm ci.
COPY package.json package-lock.json ./

# `npm ci` (not install): the lockfile is the contract, and this fails loudly if
# the two disagree. Dev dependencies are required here — Vite, Tailwind and
# TypeScript are all dev-only and all needed to build.
RUN npm ci

# The rest of the build inputs. `.dockerignore` keeps node_modules, dist, the
# database and the repo's docs out of the context.
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src

ARG VITE_SITE_URL=https://opening-lab.tail103651.ts.net
ENV VITE_SITE_URL=${VITE_SITE_URL}

RUN npm run build

# Drop the dev dependencies from the same tree rather than reinstalling into a
# second directory. Verified equivalent to a clean `npm ci --omit=dev`: 82 MB
# and 106 packages either way, versus 177 MB and 144 unpruned.
RUN npm prune --omit=dev

# -------------------------------------------------------------- runtime stage

FROM node:24-alpine AS runtime

# tini is a real init: it reaps zombies and forwards SIGTERM/SIGINT to node, so
# `docker stop` reaches the graceful shutdown in server/index.js instead of
# waiting out the ten-second SIGKILL. It is a few kilobytes.
RUN apk add --no-cache tini

ENV NODE_ENV=production \
    PORT=8787 \
    NODE_OPTIONS=--max-old-space-size=384
# 384 MB of V8 heap is generous for this workload (it idles in the tens of MB)
# and low enough to fail fast rather than swap on a small host.

WORKDIR /app

# Production dependencies only, from the pruned build tree.
COPY --from=build --chown=root:root /app/node_modules ./node_modules
COPY --from=build --chown=root:root /app/package.json ./package.json
COPY --from=build --chown=root:root /app/dist ./dist

# The API itself: the entry point, its modules, and the schema that
# server/db/pg.js applies on boot. Root-owned and read-only to the runtime user.
COPY --chown=root:root server ./server

# The `node` user ships with the official image (uid/gid 1000) — no hand-rolled
# adduser flags to get wrong, and no shell. Nothing here needs root: state lives
# in Postgres and the SPA is read-only.
USER node

EXPOSE 8787

# A real HTTP check against /api/health, which returns 503 unless Postgres
# answers a SELECT 1 — so this also catches a database that went away. Uses
# node's built-in fetch, so the image needs neither curl nor wget.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# tini as PID 1, node as its only child. With an init, the SIGTERM Docker sends
# is forwarded correctly and node's own handler runs.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server/index.js"]
