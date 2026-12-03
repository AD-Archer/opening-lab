# Deploying Opening Lab

Opening Lab is one Node process: it serves the JSON API at `/api/*` and the built
single-page app out of `dist/`, on one port. All state lives in Postgres. There
is no CDN, no object storage, no queue, no worker.

Two supported ways to run it:

| | when |
|---|---|
| **Docker Compose** (this document) | a fresh host, or anything you want reproducible |
| **Plain Node** ([below](#plain-node-without-docker)) | a dev box, or a host where Docker is not allowed |

- [Quickstart](#quickstart)
- [Required environment](#required-environment)
- [Passkeys (WebAuthn) — read this before you file a bug](#passkeys-webauthn--read-this-before-you-file-a-bug)
- [Behind a reverse proxy](#behind-a-reverse-proxy)
- [Postgres: backup, restore, migration](#postgres-backup-restore-migration)
- [Importing an existing SQLite install](#importing-an-existing-sqlite-install)
- [Making a user an admin](#making-a-user-an-admin)
- [Updating](#updating)
- [Sitemap, robots and social cards](#sitemap-robots-and-social-cards)
- [Compression](#compression)
- [Operating notes](#operating-notes)
- [Troubleshooting](#troubleshooting)

---

## Quickstart

Requirements: Docker Engine 24+ with the Compose v2 plugin, and about 300 MB of
disk for the images plus whatever the database grows to.

```bash
git clone <this repo> opening-lab
cd opening-lab

cp .env.example .env
$EDITOR .env          # at minimum: POSTGRES_PASSWORD, VITE_SITE_URL,
                      #             WEBAUTHN_RP_ID, WEBAUTHN_ORIGIN, ADMIN_EMAIL

docker compose up -d --build
docker compose logs -f app
```

`docker compose up` will not start without `POSTGRES_PASSWORD` or
`VITE_SITE_URL` — both are declared with `:?` in `docker-compose.yml`, so a
half-configured stack fails at `up` instead of silently coming online with a
default password or canonicals pointing at someone else's domain.

Wait for `opening-lab api on http://127.0.0.1:8787  (db: postgres)`, then:

```bash
curl -s localhost:8787/api/health     # {"ok":true,"db":"postgres","uptime":1.2}
```

Open `http://localhost:8787`, create the first account, and you are done. The
schema is applied automatically on every boot (`server/db/schema.sql` is
idempotent), so there is no migration step to run by hand.

What is running:

```
┌─────────────┐   published :8787    ┌──────────────────────────────┐
│   browser   │ ───────────────────► │ app   (node:24-alpine, uid    │
└─────────────┘                      │       10001, tini, read-only) │
                                     └──────────────┬───────────────┘
                                                    │ compose network only
                                     ┌──────────────▼───────────────┐
                                     │ db    (postgres:17-alpine)    │
                                     │       volume: pgdata          │
                                     └───────────────────────────────┘
```

The database is **not** published to the host. Reach it with
`docker compose exec db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"`.

Useful commands (or the `just` recipes, which wrap them):

```bash
docker compose ps                     # health of both services
docker compose logs -f app            # follow
docker compose down                   # stop, keep the volume
docker compose down -v                # stop, DELETE THE DATABASE
docker compose build --no-cache app   # full rebuild
```

---

## Required environment

`.env.example` documents every variable the code reads. The ones without a
safe default:

| variable | why it matters |
|---|---|
| `POSTGRES_PASSWORD` | no default anywhere. `docker compose` refuses to start without it. |
| `VITE_SITE_URL` | **baked into the build.** Canonical URLs, `og:url`, `og:image`, `robots.txt`'s `Sitemap:` line and every `<loc>` in `sitemap.xml`. Must be the origin a browser uses. Changing it requires a rebuild, not a restart. |
| `WEBAUTHN_RP_ID` | registrable domain only, no scheme or port. A mismatch breaks passkeys silently — see below. |
| `WEBAUTHN_ORIGIN` | exact origin, scheme and port. Same failure mode. |
| `ADMIN_EMAIL` | promotes that account to admin on boot, so there is someone to triage opening requests. Optional, but set it. |
| `TRUST_PROXY` | `1` only if a reverse proxy terminates TLS in front of the app. See [Behind a reverse proxy](#behind-a-reverse-proxy). |

`DATABASE_URL` is derived inside `docker-compose.yml` from `POSTGRES_USER`,
`POSTGRES_PASSWORD` and `POSTGRES_DB` and points at the `db` service, so editing
the value in `.env` has no effect under Compose — one place to change a password
is better than two that can disagree. Running outside Docker, `DATABASE_URL` is
the real setting.

Never commit `.env`. It is in both `.gitignore` and `.dockerignore`, and the
image is built without it.

---

## Passkeys (WebAuthn) — read this before you file a bug

**Passkeys need HTTPS with a real domain.** This is a browser rule, not an
Opening Lab one: `navigator.credentials` is unavailable on a non-secure origin,
with `http://localhost` as the single exception.

Two values must match the address bar **exactly**:

```
WEBAUTHN_RP_ID=opening-lab.tail103651.ts.net      # domain only: no scheme, no port, no path
WEBAUTHN_ORIGIN=https://opening-lab.tail103651.ts.net   # scheme + host + port
```

If they do not match, the browser rejects the ceremony. The failure is quiet:
the "Sign in with a passkey" button spins and then reports a generic error, the
server logs a `403` on `/api/auth/passkey/*`, and nothing says "your RP ID is
wrong". The three cases that catch people out:

1. **Testing on `http://localhost:8787` while the env still says the production
   domain.** RP ID `opening-lab.tail103651.ts.net` is not a suffix of `localhost`,
   so it fails. Use `localhost` / `http://localhost:8787` for local work.
2. **A wrong port.** `https://chess.example.org` and
   `https://chess.example.org:8443` are different origins.
3. **A tailnet name and a public name at once.** One RP ID cannot cover both
   (`example.ts.net` is not a registrable domain). Pick the one users will use,
   and if you genuinely serve both, list both origins, comma-separated, in
   `WEBAUTHN_ORIGIN` — the API checks against the list — but keep `RP_ID` to the
   domain both share, and be aware browsers scope a passkey to one domain.

Password login is unaffected and always works, so a mis-set RP ID is not a
lockout. It is a feature that quietly does nothing, which is worse. Test it
once after every move to a new domain: register a passkey, sign out, sign in
with it.

---

## Behind a reverse proxy

Set `TRUST_PROXY=1` and let the proxy terminate TLS. Minimal Caddy:

```caddyfile
chess.example.org {
	encode zstd gzip
	reverse_proxy 127.0.0.1:8787
}
```

Caddy handles the certificate, gzip/brotli, and `X-Forwarded-*`. Then:

```bash
# .env
TRUST_PROXY=1
VITE_SITE_URL=https://chess.example.org
WEBAUTHN_RP_ID=chess.example.org
WEBAUTHN_ORIGIN=https://chess.example.org
```

and rebuild, because `VITE_SITE_URL` is compiled in:

```bash
docker compose up -d --build
```

nginx, for reference — the two lines that matter are the `Upgrade`-free plain
proxy and the forwarding headers:

```nginx
location / {
	proxy_pass         http://127.0.0.1:8787;
	proxy_set_header   Host              $host;
	proxy_set_header   X-Real-IP         $remote_addr;
	proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
	proxy_set_header   X-Forwarded-Proto $scheme;
	gzip on;
	gzip_types text/css application/javascript application/json image/svg+xml application/xml;
}
```

Do **not** set `TRUST_PROXY=1` without a proxy: it makes Express believe
`X-Forwarded-For`, which a client can set to anything, and the login rate limiter
becomes trivially bypassable.

---

## Postgres: backup, restore, migration

The volume is `opening-lab-pgdata`. It holds everything: accounts, sessions,
passkeys, review history, imported games, settings.

### Back up

```bash
# Logical dump, compressed, with a timestamp. Safe to run on a live database.
docker compose exec -T db pg_dump \
  -U "${POSTGRES_USER:-opening_lab}" \
  -d "${POSTGRES_DB:-opening_lab}" \
  --format=custom --compress=9 \
  > "opening-lab-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

`--format=custom` (not plain SQL) is what makes `pg_restore --clean --if-exists`
possible later, and it compresses better. A cron entry:

```cron
15 3 * * * cd /srv/opening-lab && docker compose exec -T db pg_dump -U opening_lab -d opening_lab --format=custom --compress=9 > backups/ol-$(date +\%Y\%m\%d).dump && find backups -name 'ol-*.dump' -mtime +30 -delete
```

Copy the dumps off the host. A backup on the same disk as the database is not a
backup.

### Restore

```bash
docker compose stop app                 # stop writes; the db can stay up
docker compose exec -T db pg_restore \
  -U "${POSTGRES_USER:-opening_lab}" \
  -d "${POSTGRES_DB:-opening_lab}" \
  --clean --if-exists --no-owner --single-transaction \
  < opening-lab-20261202T031500Z.dump
docker compose start app
```

`--single-transaction` means a failed restore leaves the old data in place
instead of half of each. The app re-applies `schema.sql` on boot, which is
idempotent, so a dump from an older version is upgraded on first start.

### Moving to a different host

```bash
# old host
docker compose exec -T db pg_dump -U opening_lab -d opening_lab --format=custom > ol.dump
# new host, after `docker compose up -d db` has gone healthy
docker compose exec -T db pg_restore -U opening_lab -d opening_lab --clean --if-exists --no-owner < ol.dump
docker compose up -d
```

Passkeys keep working across the move **as long as the origin does not change** —
a credential is bound to the RP ID, not to the machine.

---

## Importing an existing SQLite install

Versions before the multi-user conversion kept everything in one
`data/opening-lab.db`. `server/db/migrate-sqlite.js` copies that file's contents
into Postgres for one account. It is safe to re-run: cards and games upsert,
settings overwrite, imports are appended once per run.

The target account has to exist first — the old database predates accounts, and
everything in it belongs to whoever names themselves here.

```bash
# 1. Create the account in the app (or via the API), then:
docker compose cp ./data/opening-lab.db app:/tmp/opening-lab.db

# 2. See what would happen, then do it.
docker compose exec app node server/db/migrate-sqlite.js \
  --user=you@example.com --db=/tmp/opening-lab.db --dry-run

docker compose exec app node server/db/migrate-sqlite.js \
  --user=you@example.com --db=/tmp/opening-lab.db
```

Outside Docker the same script runs with `node server/db/migrate-sqlite.js
--user=… [--db=path] [--dry-run]`, reading `DATABASE_URL` for the destination
and `OPENING_LAB_DB` for the source if `--db` is not given.

Keep the `.db` file afterwards. It is the only copy of the pre-migration data,
and the migration is one-way.

---

## Making a user an admin

Admins get `/admin/requests`, the queue of "please add this opening". Two ways:

**By email, at boot.** Set `ADMIN_EMAIL` in `.env` and restart:

```bash
# .env
ADMIN_EMAIL=you@example.com
docker compose up -d app       # migration runs on boot and promotes the account
```

This runs on every boot, so it is self-healing, and it works whether or not the
account exists yet. It affects exactly one account — the one with that email.

**By SQL, for anyone at any time:**

```bash
docker compose exec db psql -U opening_lab -d opening_lab \
  -c "UPDATE users SET role = 'admin' WHERE email_lower = lower('you@example.com');"
```

The user's session picks the new role up on the next page load; no restart. To
demote someone, the same statement with `'user'`.

---

## Updating

```bash
git pull
docker compose build app          # re-runs npm ci, vite build, npm prune
docker compose up -d app
docker compose logs -f app        # wait for the boot line
```

The order is deliberate: build first, then swap. `up -d` replaces the container
only after the image exists, so a failed build leaves the running version
untouched. The database schema is applied on boot and is additive
(`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`), so a rollback to the
previous image does not need a schema rollback — the old code simply ignores the
newer columns.

Take a dump before a major version bump. It costs a second:

```bash
docker compose exec -T db pg_dump -U opening_lab -d opening_lab --format=custom > pre-update.dump
```

`docker compose down` (without `-v`) is safe at any point: the database lives in
the named volume, not in the container. `down -v` deletes it.

If you change `VITE_SITE_URL`, the rebuild is not optional — the value is
compiled into `dist/index.html`, `dist/robots.txt` and `dist/sitemap.xml`. A
plain restart will keep serving the old domain.

---

## Sitemap, robots and social cards

`public/robots.txt` and `public/sitemap.xml` carry an `__SITE_URL__` token that
`vite.config.ts` replaces from `VITE_SITE_URL` at build time. Edit the files in
`public/`, never the built copies in `dist/` — a rebuild overwrites those.

The sitemap is **five literal entries**, hand-written, because the public surface
is five URLs: `/`, `/login`, `/register`, `/terms`, `/privacy`. That is a
deliberate stopping point, not a finished design.

> **If the public surface grows** — a public opening index, per-opening study
> pages, a changelog, a blog — the sitemap has to stop being a static file. Either
> generate it in the Vite build from the same data the pages read, or serve it
> from `server/index.js` at `/sitemap.xml` (read the route list from the data
> module, cache the string in memory, and keep the `application/xml` content type
> and the `Cache-Control` header that are already there). The `<lastmod>` values
> are literal dates and are only as fresh as the last person to edit them; a
> generated sitemap should take `lastmod` from the same content the page renders.

Social cards: `public/og-image.png` is 1200×630 and referenced by absolute URL
(`__SITE_URL__/og-image.png`). After changing the palette in `src/index.css`,
regenerate it and the icons:

```bash
npm run brand      # needs /usr/bin/chromium and puppeteer-core; see the script header
```

Health check for all of it, against a running instance:

```bash
npm run seo:check                      # 129 assertions, exit 1 on any failure
BASE_URL=https://chess.example.org npm run seo:check    # against the real host
```

It fetches the served files, parses `sitemap.xml` with a real XML parser, loads
each public page in headless Chromium, and asserts one `<h1>`, a description, a
canonical, distinct titles, and a valid `SoftwareApplication` JSON-LD graph.

---

## Compression

The Node server does **not** gzip or brotli. It sends `Vary: Accept-Encoding`
and leaves negotiation to whatever is in front of it, because the project has no
`compression` dependency and the alternative — adding one — would be the only
reason `node_modules` in the runtime image is not just `express`, `pg` and the
WebAuthn/chess libraries. Without a proxy, responses are correct but larger: the
JS bundle is ~670 kB raw and ~197 kB gzipped.

Put one there. Caddy does it with `encode zstd gzip`; nginx with the `gzip`
directive in the snippet above. For a tailnet-only deployment with no proxy,
`tailscale serve` provides TLS but not compression — that is a reasonable
trade, and the only cost is transfer size on the LAN.

If you would rather have compression in the process, `npm i compression` plus
`app.use(compression())` before the static middleware is the whole change.

---

## Operating notes

**Health.** `GET /api/health` returns `200 {"ok":true,...}` only when Postgres
answers `SELECT 1`, and `503` otherwise. The Dockerfile `HEALTHCHECK` and the
Compose healthcheck both use it, so `docker compose ps` shows the truth. Point
an uptime monitor at it if you have one.

**Shutdown.** `server/index.js` handles `SIGTERM`: stops accepting connections,
lets in-flight requests finish, closes the Postgres pool, exits. `tini` in the
image forwards the signal, and `stop_grace_period: 15s` in Compose gives it room
(the code's own hard stop is 9 s). A `docker compose restart` during a review
session loses at most the request in flight.

**Resources.** The app is small: 384 MB of V8 heap (`NODE_OPTIONS` in the
Dockerfile) is generous, and it idles at tens of MB. Postgres is the real
resident, and it will grow with games: each imported game is a row with a JSONB
move list. A few thousand games per user is unremarkable; tens of thousands is a
conversation about `shared_buffers`.

**Logs.** One line per boot and errors only; nothing per request. `docker compose
logs` is the whole story. There is no log rotation inside the container — Docker's
`json-file` driver handles it, and its default is unbounded. If you keep this
running for months, set a limit:

```yaml
# docker-compose.yml, under services.app and services.db
logging:
  driver: json-file
  options: { max-size: '10m', max-file: '3' }
```

**Rate limiting** is in-process (login 10/15 min, register 10/15 min, passkey
20/15 min per IP). It resets on restart and does not coordinate across replicas.
That is the right trade for a single container; it is not enough for a
multi-instance deployment, which would need a shared store.

---

## Troubleshooting

**`docker compose up` fails: `set POSTGRES_PASSWORD in .env`.**
Intentional. `cp .env.example .env` and fill it in.

**The app restarts in a loop, `ECONNREFUSED 127.0.0.1:5432` or `db:5432`.**
The database is not up yet or the password disagrees with the volume's. Check
`docker compose ps db`; if it says `unhealthy`, the volume was initialised with a
different `POSTGRES_PASSWORD` and Postgres is refusing the new one. Either set the
password back, or delete the volume (`docker compose down -v` — this deletes the
data) and start fresh.

**`/api/health` says 503 but logs look fine.**
`PGSSL=require` against a database without TLS will do that, as will a
`DATABASE_URL` pointing at the host from inside a container. Under Compose,
remove `DATABASE_URL` from `.env` and let the compose file derive it.

**Passkey button does nothing.** See
[Passkeys](#passkeys-webauthn--read-this-before-you-file-a-bug). It is almost
always `WEBAUTHN_RP_ID`/`WEBAUTHN_ORIGIN` versus the address bar.

**Social cards are blank, canonicals point at the wrong domain.**
`VITE_SITE_URL` was not set at build time. Set it in `.env` and
`docker compose build app` — this value is compiled in.

**The sitemap is served as HTML.**
It is not, if the server is the one in this repo: `/sitemap.xml`,
`/robots.txt` and `/manifest.webmanifest` are routed before the SPA fallback and
have explicit content types. If you put a proxy in front that rewrites unknown
paths to `/index.html`, exclude those three.

**Signed in, but every page redirects to `/accept-terms`.**
Working as designed: the consent gate holds an account until it accepts. Accept
once, or set `terms_accepted_at` by hand:

```bash
docker compose exec db psql -U opening_lab -d opening_lab \
  -c "UPDATE users SET terms_accepted_at = now() WHERE email_lower = 'you@example.com';"
```

---

## What was verified, and what was not

There is no Docker daemon on the machine this was prepared on, so **the image
build itself was never executed**. Everything that could be checked without one
was checked, and the checks target the failure modes a Dockerfile actually has
(a missing `COPY`, a dependency that turns out to be dev-only, a start command
that cannot find its files):

| checked | how | result |
|---|---|---|
| the build stage's commands | replayed `npm ci`, `npm run build`, `npm prune --omit=dev` in a scratch directory with exactly the files the `COPY` lines name | build succeeds, `dist/` complete |
| the runtime tree has everything `server/index.js` imports | started the pruned tree with only production dependencies and hit every surface | `/api/health` 200, `/robots.txt` + `/sitemap.xml` + `/manifest.webmanifest` 200, register/login/passkey ceremonies work, SPA shell served |
| `npm prune` equals a clean `--omit=dev` | both trees built and compared | identical: 106 packages, 82 MB (vs 144 / 177 MB unpruned) |
| graceful shutdown | `SIGTERM` to a running server | `[api] SIGTERM, shutting down` → `[api] closed` → exit 0 |
| `docker-compose.yml` syntax and interpolation | `docker compose config` with a filled-in `.env` | valid; `DATABASE_URL` derived correctly; both healthchecks and `depends_on` resolve |

To finish the verification on a host with Docker:

```bash
cd opening-lab
cp .env.example .env      # fill in POSTGRES_PASSWORD and VITE_SITE_URL
docker compose build app
docker compose up -d
docker compose ps         # both services should reach `healthy`
curl -s localhost:8787/api/health
curl -sI localhost:8787/sitemap.xml | grep -i content-type    # application/xml
```

If `docker compose ps` shows `app` starting and then restarting, the usual cause
is a database that is not reachable or not yet healthy — `docker compose logs db`
names it. The `start_period: 20s` on both healthchecks exists for exactly that.

The runtime image has been sized but not measured: roughly 85 MB of
`node_modules` + `dist` on top of `node:24-alpine` plus `tini`.

---

## Plain Node, without Docker

Everything above except the container parts still applies.

```bash
npm ci
npm run build
# Postgres on DATABASE_URL must exist first:
#   createdb opening_lab && createuser opening_lab --pwprompt
NODE_ENV=production npm start        # reads .env automatically
```

`npm start` runs `node --env-file-if-exists=.env server/index.js`, so a `.env`
next to `package.json` is picked up and real environment variables still win.
Set `VITE_SITE_URL` **before** `npm run build`, not before `npm start`.

A systemd unit, if you want it to survive a reboot:

```ini
[Unit]
Description=Opening Lab
After=network.target postgresql.service

[Service]
Type=simple
User=opening-lab
WorkingDirectory=/srv/opening-lab
EnvironmentFile=/srv/opening-lab/.env
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=3
KillSignal=SIGTERM
TimeoutStopSec=15

[Install]
WantedBy=multi-user.target
```

The build output (`dist/`) has to be present; `npm run build` is part of any
update. Node 20.12 or newer is required for `--env-file-if-exists`; 22+ is
recommended.
