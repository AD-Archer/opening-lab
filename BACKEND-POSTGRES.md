# Backend conversion: PostgreSQL + multi-user auth

Everything below was run against the live API on `127.0.0.1:8787` with the real
Postgres instance (`postgres://opening_lab:devpassword@127.0.0.1:5432/opening_lab`).

Two scripts reproduce all of it:

```bash
node server/index.js            # terminal 1 (migrations run on boot)
RATE_LIMIT=0 node server/index.js   # or with the limiter relaxed for the runners
node scripts/verify-api.mjs         # 99 checks: auth, every endpoint, isolation
node scripts/verify-passkey-e2e.mjs # real WebAuthn ceremony in headless Chromium
```

`DESTRUCTIVE=1 node scripts/verify-api.mjs` truncates the dev database first so
the "first user becomes admin" assertions are deterministic.

---

## 1. Boot + schema

`node server/index.js` → `opening-lab api on http://127.0.0.1:8787  (db: postgres)`

```
                 List of relations
 Schema |        Name         | Type  |    Owner
--------+---------------------+-------+-------------
 public | cards               | table | opening_lab
 public | games               | table | opening_lab
 public | imports             | table | opening_lab
 public | opening_requests    | table | opening_lab
 public | passkeys            | table | opening_lab
 public | reviews             | table | opening_lab
 public | sessions            | table | opening_lab
 public | settings            | table | opening_lab
 public | training_state      | table | opening_lab
 public | users               | table | opening_lab
 public | webauthn_challenges | table | opening_lab
(11 rows)
```

`GET /api/health` → `{"ok":true,"db":"postgres","uptime":91.23}`

---

## 2. Full auth flow with a cookie jar

```
POST /auth/register  201   {"user":{"id":1,"email":"ADA...@EXAMPLE.COM","displayName":"Ada Lovelace","role":"admin","createdAt":"...","hasPassword":true}}
GET  /auth/me        200   {"user":{"id":1,...,"role":"admin",...}}       (no password_hash anywhere)
POST /auth/logout    200   {"ok":true}
GET  /auth/me        200   {"user":null}                                  ← null, not 401
POST /auth/login     200   {"user":{"id":1,...}}                          (case-insensitive email)
POST /auth/login     401   {"error":"email or password is incorrect"}     (wrong password)
POST /auth/login     401   {"error":"email or password is incorrect"}     (unknown email — identical message)
POST /auth/register  409   duplicate email
POST /auth/password  400 / 400 / 403  too short / missing current / wrong current
PUT  /auth/profile   200
```

Cookie as issued in production (`NODE_ENV=production TRUST_PROXY=1`):

```
Set-Cookie: ol_session=9WTTixsL9e…; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000; Secure
```

Stored session ids are SHA-256 hex (64 chars), never the cookie value:

```
 id_prefix   | len | user_id
 48c7fd6687… |  64 |   1
```

Password hashes are `scrypt$32768$8$1$<salt>$<hash>` and never leave the server.

---

## 3. Isolation proof — two users

Ada (`role=admin`) and Bob (`role=user`), separate cookie jars, same tables.

```
ok   B GET /cards → sees nothing of A                             200 n=0
ok   B GET /settings → empty                                      200 {}
ok   B GET /games → no games from A                               200 n=0
ok   B GET /stats → zeroed                                        200 totalCards=0 covered=0
ok   B GET /sync → no import history                              200 n=0
ok   B GET /stats/suggestion → starter                            200 reason=starter
ok   B POST /cards/review on A's card key                         200 reviewed=0 skipped=1
ok   B PUT /cards/sicilian-najdorf (same table, own row)          200 count=1
ok   A GET /cards → still only A's card                           200 n=1 keys=italian-game|rnbqkbnr/pppppppp/8/8|e4
ok   A GET /stats → A's totals untouched                          200 totalCards=1 reviewedToday=1
ok   B POST /cards/reset (all)                                    200
ok   A GET /cards after B's reset                                 200 n=1
ok   A and B see disjoint game sets                               A=6 B=2 shared=0
ok   B GET /games/<A's game id> → 404                             404 not_found
ok   the same game id is storable for two users (composite PK)    A=1 B=1
ok   B GET /settings after A set boardTheme                       {}
```

Cross-check in SQL that the rows really live side by side:

```
== games per user
user_id | games
1       | 7
2       | 3

== one game id held by BOTH users (composite primary key)
id                       | owners
lichess:shared-game-id   | 2

== cards
user_id | key                                          | opening_id
1       | italian-game|rnbqkbnr/pppppppp/8/8|e4        | italian-game

== settings
user_id | key              | value
1       | boardTheme       | "green"
1       | chesscomUsername | "ada"
1       | soundOn          | false
```

---

## 4. Endpoint matrix (all 99 checks pass)

`node scripts/verify-api.mjs` → **99/99 checks passed, 0 failed**

Every logged-out call returns `401 {code:'unauthenticated'}`:

```
anon GET    /settings                            401 unauthenticated
anon PUT    /settings                            401 unauthenticated
anon GET    /cards                               401 unauthenticated
anon PUT    /cards/italian-game                  401 unauthenticated
anon POST   /cards/review                        401 unauthenticated
anon POST   /cards/reset                         401 unauthenticated
anon GET    /stats                               401 unauthenticated
anon GET    /stats/openings                      401 unauthenticated
anon GET    /stats/suggestion                    401 unauthenticated
anon POST   /stats/training                      401 unauthenticated
anon GET    /games?limit=10                      401 unauthenticated
anon POST   /sync                                401 unauthenticated
anon GET    /sync                                401 unauthenticated
anon POST   /sync/pgn                            401 unauthenticated
anon GET    /requests/mine                       401 unauthenticated
anon POST   /requests                            401 unauthenticated
anon GET    /requests                            401 unauthenticated
anon GET    /auth/passkeys                        401 unauthenticated
anon POST   /auth/passkeys/register/options       401 unauthenticated
anon PUT    /auth/passkeys/x                      401 unauthenticated
anon DELETE /auth/passkeys/x                      401 unauthenticated
anon PUT    /auth/profile                         401 unauthenticated
anon POST   /auth/password                        401 unauthenticated
```

Logged in, every endpoint the frontend calls:

```
ok   GET  /api/health                                    200 {"ok":true,"db":"postgres","uptime":...}
ok   GET  /settings                                      200 {}
ok   PUT  /settings                                      200 {"boardTheme":"green","soundOn":false,"chesscomUsername":"ada"}
ok   PUT  /cards/:openingId                              200 {"ok":true,"count":1}
ok   GET  /cards                                         200 n=1
ok   POST /cards/review                                  200 {"ok":true,"reviewed":1,"skipped":0}
ok   POST /cards/review (unknown key skipped)            200 {"ok":true,"reviewed":0,"skipped":1}
ok   GET  /stats                                         200 total=1 history=30 reviewedToday=1
ok   GET  /stats/openings                                200 []
ok   GET  /stats/suggestion                              200 {"openingId":...,"reason":...,"why":...,"dueCount":...,"lastTrainedAt":...}
ok   POST /stats/training                                200 {"ok":true}
ok   GET  /games?limit=                                   200 n=0
ok   GET  /sync                                          200 {"syncs":[]}
ok   POST /sync                                          200 {"imported":5,"skipped":0,...}
ok   GET  /stats/openings                                200 n=5
ok   GET  /sync                                          200 1 row
ok   POST /sync (repeat)                                 200 {"imported":0,"skipped":5}   idempotent
ok   POST /sync/pgn                                      200 {"imported":1,...}
ok   GET  /requests/mine                                 200 []
ok   POST /requests                                      201 {"status":"pending",...}
ok   GET  /requests                                      403 forbidden      (non-admin)
ok   PUT  /requests/:id                                  403 forbidden      (non-admin)
ok   GET  /requests                                      200 n=2            (admin)
ok   PUT  /requests/:id                                  200 accepted + note (admin)
ok   GET  /requests?status=accepted                      200 n=1            (admin)
```

### Training suggestion

```
fresh user            → {"openingId":"scotch-game","reason":"starter",
                         "why":"Everything else is up to date, so this one is new to you.",
                         "lastTrainedAt":null,"dueCount":0}
after POST /training  → {"openingId":"italian-game","reason":"last-trained",
                         "why":"You drilled this today and 1 position is waiting.",
                         "lastTrainedAt":1796227503209,"dueCount":1}
```

---

## 5. Real lichess import, per user

```
POST /sync {"source":"lichess","username":"thibault","max":5}
  → 200 {"ok":true,"imported":5,"skipped":0,"source":"lichess","username":"thibault"}
GET  /games?limit=5
  → 200 n=5  first=genn2812-l-thibault A43
GET  /sync
  → 200 {"source":"lichess","username":"thibault","games":5,"importedAt":...}
POST /sync (same again)
  → 200 {"ok":true,"imported":0,"skipped":5}      ← ON CONFLICT (user_id, id) DO NOTHING
```

---

## 6. Opening requests: user → admin triage

```
as user:   POST /requests                    201 {"id":1,"status":"pending","email":"…"}
as user:   GET  /requests/mine               200 n=1
as non-admin (Bob): GET  /requests           403 {"code":"forbidden"}
as non-admin (Bob): PUT  /requests/1         403 {"code":"forbidden"}
as admin:  GET  /requests                    200 n=2   (whole queue)
as admin:  PUT  /requests/1 {"status":"accepted","adminNote":"next sprint"}
                                             200 accepted + note
as admin:  GET  /requests?status=accepted    200 n=1
as admin:  GET  /requests/mine               200 n=1   (only their own)
```

---

## 7. WebAuthn / passkeys

HTTP level (in the 99-check run):

```
POST /auth/passkeys/register/options  200 rp=localhost user.id=MQ… algs=-48/-8/-7/-257 challengeId=JapkZV…
    authenticatorSelection = {"residentKey":"required","requireResidentKey":true,"userVerification":"preferred"}
POST /auth/passkeys/register/verify   400 verification_failed   (bogus attestation, challenge consumed)
POST /auth/passkeys/register/verify   400 challenge_expired     (same challengeId replayed → single use)
POST /auth/passkeys/login/options     200 rpId=localhost allowCredentials=[]
POST /auth/passkeys/login/verify      401 unknown_credential
GET  /auth/passkeys                   200 {"passkeys":[]}
GET  /auth/passkeys/config            200 {"rpID":"localhost","origin":["http://localhost:8787"],"cookieName":"ol_session"}
```

Full ceremony, driven in a real browser with a Chromium *virtual authenticator*
(`node scripts/verify-passkey-e2e.mjs`) — this is the real cryptographic path,
not a mock:

```
ok   chromium virtual authenticator created                    (ctap2, resident key, UV)
ok   SPA renders under the strict CSP                          51 nodes, "Opening Lab / Today / Openings"
ok   register ceremony completes (navigator.credentials.create) 201 "Chromium virtual passkey"
ok   stored deviceType/backedUp/transports from verification  deviceType=singleDevice backedUp=false
ok   GET /auth/passkeys lists the new credential              200 n=1
ok   cookies cleared → /auth/me is null                       {"user":null}
ok   login options are discoverable (allowCredentials: [])    allowCredentials=0
ok   discoverable login ceremony mints a session              200 "passkey.…@example.com"
ok   the passkey session authenticates /auth/me                (id 5)
ok   passkey lastUsedAt set after login                       2026-12-02T16:00:52.237Z
ok   PUT /auth/passkeys/:id (rename)                          200
ok   rename is persisted                                      MacBook Touch ID
ok   password-only account can add a passkey
ok   account is now passkey-only (hasPassword: false)
ok   passkey-only account adds a password (no current needed)  200
ok   and can then log in with it                              200 user#4
ok   once a password exists, changing it needs current         400 current_password_required
ok   changing it with the current password works               200
ok   unknown challengeId is rejected                           400 challenge_expired

all passkey ceremony checks passed
```

---

## 8. Security headers + caching

```
GET /                Content-Security-Policy: default-src 'self'; script-src 'self';
                     style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
                     font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:;
                     connect-src 'self'; manifest-src 'self'; object-src 'none';
                     base-uri 'self'; form-action 'self'; frame-ancestors 'none'
                     X-Content-Type-Options: nosniff
                     X-Frame-Options: DENY
                     Referrer-Policy: strict-origin-when-cross-origin
                     Permissions-Policy: camera=(), microphone=(), geolocation=()
                     Cross-Origin-Opener-Policy: same-origin
                     Cache-Control: no-store, must-revalidate        ← index.html
GET /assets/index-B-PCJl9p.js
                     Cache-Control: public, max-age=31536000, immutable
NODE_ENV=production  Strict-Transport-Security: max-age=31536000; includeSubDomains
GET /library         200 (SPA fallback)
GET /api/nope        404 {"error":"no such endpoint","code":"not_found"}
```

The app was loaded in headless Chromium under that exact CSP and rendered
(`51 nodes`, masthead + nav) — verified from a real page load, not by eye.

---

## 9. Rate limiting

Production server (`NODE_ENV=production`, limiter on), 11 login attempts from one IP:

```
401 401 401 401 401 401 401 401 401 401 429

HTTP/1.1 429 Too Many Requests
RateLimit-Limit: 10
RateLimit-Remaining: 0
RateLimit-Reset: 1796227910
Retry-After: 758
{"error":"too many attempts, try again later","code":"rate_limited"}
```

With `TRUST_PROXY=1`, `X-Forwarded-For` selects a different bucket (three more
`401`s instead of `429`), so the limiter is proxy-aware. The verification scripts
run with `RATE_LIMIT=0` so they can burst; the limiter is on by default.

---

## 10. SQLite → Postgres migration (one-shot, manual)

`node server/db/migrate-sqlite.js --user=…` against the real `data/opening-lab.db`:

```
found: 4 settings, 14 cards, 26 reviews, 223 games, 4 imports

imported (written / read from SQLite):
  settings 3      / 4        (one key is internal `__first_run__`, skipped)
  cards    14     / 14
  reviews  26     / 26
  games    223    / 223
  imports  4      / 4

done
```

Second run adds nothing (`reviews 0 / 26`, `games 0 / 223`, `imports 0 / 4`) —
it is safely idempotent. It never runs on boot; missing `--user`, a missing
database or an unknown account all exit `2` with a message. `--dry-run` reports
counts without writing.

---

## 11. `tsc --noEmit`

```
$ npx tsc --noEmit
(no output)   exit 0
```

No TypeScript file was touched.
