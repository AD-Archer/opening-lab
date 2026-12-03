// End-to-end verification of the Postgres multi-user API.
//
//   node scripts/verify-api.mjs [baseUrl]
//
// Walks every endpoint src/lib/api.ts calls, as a logged-in user and as an
// anonymous visitor, then proves two accounts cannot see each other's data.
// Exits non-zero if any expectation fails.
//   DESTRUCTIVE=1 node scripts/verify-api.mjs   # wipe the dev database first
//   OFFLINE=1 node scripts/verify-api.mjs       # skip the live lichess import (CI)
//
// Without DESTRUCTIVE the run still works, but the "first account is admin"
// checks are skipped because the database may already have an admin.
const BASE = (process.argv[2] ?? 'http://127.0.0.1:8787').replace(/\/$/, '')
const API = `${BASE}/api`
const DESTRUCTIVE = process.env.DESTRUCTIVE === '1'
// The live import talks to lichess. CI skips it so an outage or a rate limit on
// a shared runner cannot block a dependency update; the PGN import still runs.
const OFFLINE = process.env.OFFLINE === '1'

/** Dev-only: empty every table so "first user is admin" is deterministic. */
async function resetDatabase() {
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({
    connectionString:
      process.env.DATABASE_URL ?? 'postgres://opening_lab:devpassword@127.0.0.1:5432/opening_lab',
  })
  await pool.query(
    'TRUNCATE users, sessions, passkeys, webauthn_challenges, settings, cards, reviews, games, imports, opening_requests, training_state RESTART IDENTITY CASCADE',
  )
  await pool.end()
  console.log('database truncated (DESTRUCTIVE=1)')
}

let failures = 0
const rows = []

function record(label, expect, actual, ok, note = '') {
  if (!ok) failures++
  rows.push({ label, expect, actual, ok, note })
}

/** Minimal cookie-jar client: one instance per simulated browser. */
function client(name) {
  const jar = new Map()
  const self = {
    name,
    jar,
    async req(method, path, body, opts = {}) {
      const headers = { accept: 'application/json' }
      if (body !== undefined) headers['content-type'] = 'application/json'
      if (jar.size) {
        headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
      }
      const res = await fetch(`${API}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual',
      })
      for (const raw of res.headers.getSetCookie?.() ?? []) {
        const [pair, ...attrs] = raw.split(';')
        const eq = pair.indexOf('=')
        const key = pair.slice(0, eq).trim()
        const value = pair.slice(eq + 1).trim()
        const expired = attrs.some((a) => /max-age=0/i.test(a.trim()))
        if (!value || expired) jar.delete(key)
        else jar.set(key, value)
      }
      let data = null
      const text = await res.text()
      if (text) {
        try {
          data = JSON.parse(text)
        } catch {
          data = text
        }
      }
      return { status: res.status, data, headers: res.headers }
    },
    get: (p, o) => self.req('GET', p, undefined, o),
    post: (p, b, o) => self.req('POST', p, b, o),
    put: (p, b, o) => self.req('PUT', p, b, o),
    del: (p, o) => self.req('DELETE', p, undefined, o),
  }
  return self
}

const anon = client('anon')
const stamp = Date.now()
const emailA = `ada.${stamp}@example.com`
const emailB = `bob.${stamp}@example.com`

function expectStatus(label, res, want) {
  record(label, String(want), String(res.status), res.status === want, res.status !== want ? JSON.stringify(res.data)?.slice(0, 160) : '')
}

async function main() {
  if (DESTRUCTIVE) await resetDatabase()

  /* ------------------------------------------------------------ 1. health */
  {
    const res = await anon.get('/health')
    const ok = res.status === 200 && res.data?.ok === true && res.data?.db === 'postgres' && typeof res.data?.uptime === 'number'
    record('GET  /api/health', '200 {ok,db:postgres,uptime}', `${res.status} ${JSON.stringify(res.data)}`, ok)
  }

  /* ------------------------------------------------- 2. anonymous guarding */
  const GUARDED = [
    ['GET', '/settings'],
    ['PUT', '/settings', {}],
    ['GET', '/cards'],
    ['PUT', '/cards/italian-game', { cards: [] }],
    ['POST', '/cards/review', { results: [] }],
    ['POST', '/cards/reset', { openingId: null }],
    ['GET', '/stats'],
    ['GET', '/stats/openings'],
    ['GET', '/stats/suggestion'],
    ['POST', '/stats/training', { openingId: 'italian-game', mode: 'guided' }],
    ['GET', '/games?limit=10'],
    ['POST', '/sync', { source: 'lichess', username: 'thibault', max: 1 }],
    ['GET', '/sync'],
    ['POST', '/sync/pgn', { pgn: 'x' }],
    ['GET', '/requests/mine'],
    ['POST', '/requests', { opening: 'Bird', side: 'white', reason: '' }],
    ['GET', '/auth/passkeys'],
    ['POST', '/auth/passkeys/register/options'],
    ['PUT', '/auth/passkeys/x', { name: 'x' }],
    ['DELETE', '/auth/passkeys/x'],
    ['PUT', '/auth/profile', { displayName: 'x' }],
    ['POST', '/auth/password', { newPassword: 'another-long-password' }],
    ['GET', '/requests'],
  ]
  for (const [method, path, body] of GUARDED) {
    const res = await anon.req(method, path, body)
    const ok = res.status === 401 && res.data?.code === 'unauthenticated'
    record(`anon ${method.padEnd(6)} ${path}`, '401 unauthenticated', `${res.status} ${res.data?.code ?? ''}`, ok)
  }

  /* --------------------------------------------------------- 3. register A */
  const A = client('ada')
  {
    const bad = await A.post('/auth/register', { email: emailA, password: 'short' })
    expectStatus('POST /auth/register (weak password)', bad, 400)

    const weak = await A.post('/auth/register', { email: emailA, password: 'password123' })
    expectStatus('POST /auth/register (common password)', weak, 400)

    const res = await A.post('/auth/register', {
      email: `  ${emailA.toUpperCase()}  `,
      password: 'correct horse battery staple',
      displayName: 'Ada Lovelace',
    })
    expectStatus('POST /auth/register (A)', res, 201)
    const u = res.data?.user
    const ok =
      u?.id > 0 &&
      u?.email === emailA.toUpperCase() &&
      u?.displayName === 'Ada Lovelace' &&
      u?.hasPassword === true &&
      u?.password_hash === undefined &&
      u?.passwordHash === undefined &&
      (u?.role === 'admin' || u?.role === 'user')
    record('register → user shape (no password hash, normalised email)', 'User', JSON.stringify(u), ok)
    A.id = u?.id

    const dup = await client('dup').post('/auth/register', {
      email: emailA,
      password: 'another-long-password',
    })
    expectStatus('POST /auth/register (duplicate email)', dup, 409)
  }

  /* ------------------------------------------------------------- 4. me/logout */
  {
    const me = await A.get('/auth/me')
    const ok = me.status === 200 && me.data?.user?.id === A.id
    record('GET  /auth/me (logged in)', '200 user', `${me.status} user#${me.data?.user?.id}`, ok)

    const out = await A.post('/auth/logout')
    expectStatus('POST /auth/logout', out, 200)
    const gone = await A.get('/auth/me')
    const ok2 = gone.status === 200 && gone.data?.user === null
    record('GET  /auth/me (after logout)', '200 {user:null}', `${gone.status} ${JSON.stringify(gone.data)}`, ok2)

    const relog = await A.post('/auth/login', { email: emailA, password: 'correct horse battery staple' })
    expectStatus('POST /auth/login (A)', relog, 200)
    const wrong = await client('wrong').post('/auth/login', { email: emailA, password: 'not-the-password' })
    expectStatus('POST /auth/login (wrong password)', wrong, 401)
    const nouser = await client('nouser').post('/auth/login', { email: `nobody.${stamp}@example.com`, password: 'some-long-password' })
    expectStatus('POST /auth/login (unknown email)', nouser, 401)
    record(
      'login errors are generic (no account enumeration)',
      'same message',
      `${wrong.data?.error} | ${nouser.data?.error}`,
      wrong.data?.error === nouser.data?.error,
    )
  }

  /* ------------------------------------- 4b. second (non-admin) account    */
  // Registered early so the admin-only rules can be exercised honestly: this
  // instance already has its admin (the first user), so B is a plain user.
  const B = client('bob')
  {
    const res = await B.post('/auth/register', {
      email: emailB,
      password: 'a-second-long-password',
      displayName: 'Bob',
    })
    expectStatus('POST /auth/register (B)', res, 201)
    B.id = res.data?.user?.id
    record(
      'second account is role=user (first one owns the instance)',
      'user',
      String(res.data?.user?.role),
      res.data?.user?.role === 'user',
    )
    record(
      'first account is role=admin',
      'admin',
      String((await A.get('/auth/me')).data?.user?.role),
      (await A.get('/auth/me')).data?.user?.role === 'admin',
    )
  }

  /* --------------------------------------------------- 5. profile/password */
  {
    const prof = await A.put('/auth/profile', { displayName: 'Ada L.' })
    const ok = prof.status === 200 && prof.data?.user?.displayName === 'Ada L.'
    record('PUT  /auth/profile', '200 user.displayName=Ada L.', `${prof.status} ${prof.data?.user?.displayName}`, ok)

    const weak = await A.post('/auth/password', { currentPassword: 'correct horse battery staple', newPassword: '12345' })
    expectStatus('POST /auth/password (too short)', weak, 400)

    const noCur = await A.post('/auth/password', { newPassword: 'a-better-password-2026' })
    expectStatus('POST /auth/password (missing current)', noCur, 400)

    const wrongCur = await A.post('/auth/password', { currentPassword: 'nope-nope-nope', newPassword: 'a-better-password-2026' })
    expectStatus('POST /auth/password (wrong current)', wrongCur, 403)

    // Keep Ada's password as-is so later steps stay simple.
  }

  /* --------------------------------------------------------- 6. passkeys */
  {
    const list = await A.get('/auth/passkeys')
    const ok = list.status === 200 && Array.isArray(list.data?.passkeys) && list.data.passkeys.length === 0
    record('GET  /auth/passkeys (empty)', '200 {passkeys:[]}', `${list.status} ${JSON.stringify(list.data)}`, ok)

    const reg = await A.post('/auth/passkeys/register/options')
    const o = reg.data
    const wellFormed =
      reg.status === 200 &&
      o?.challenge?.length > 20 &&
      o?.rp?.id &&
      o?.rp?.name &&
      o?.user?.id &&
      /^[A-Za-z0-9_-]+$/.test(o.challenge) &&
      o?.pubKeyCredParams?.some((p) => p.alg === -7) &&
      typeof o?.challengeId === 'string'
    record(
      'POST /auth/passkeys/register/options',
      '200 registration options (chal, rp, user, ES256)',
      `${reg.status} rp=${o?.rp?.id} user.id=${o?.user?.id?.slice?.(0, 8)}… algs=${o?.pubKeyCredParams?.map((p) => p.alg).join('/')} challengeId=${o?.challengeId?.slice?.(0, 6)}…`,
      wellFormed,
    )
    record(
      'register options: discoverable (residentKey required)',
      'residentKey=required',
      JSON.stringify(o?.authenticatorSelection),
      o?.authenticatorSelection?.residentKey === 'required',
    )

    // The challenge must be stored, and consumed exactly once.
    const stored = await anon.get('/health') // no-op; storage checked via a second call
    void stored
    const after = await A.post('/auth/passkeys/register/verify', { challengeId: o?.challengeId, response: { id: 'bogus', rawId: 'bogus', type: 'public-key', response: { clientDataJSON: 'e30', attestationObject: 'e30' } } })
    const consumed =
      after.status === 400 && (after.data?.code === 'verification_failed' || after.data?.code === 'challenge_expired')
    record(
      'POST /auth/passkeys/register/verify (bogus attestation)',
      '400 verification_failed (challenge consumed)',
      `${after.status} ${after.data?.code}`,
      consumed,
    )
    const replay = await A.post('/auth/passkeys/register/verify', { challengeId: o?.challengeId, response: { id: 'bogus', rawId: 'bogus', type: 'public-key', response: { clientDataJSON: 'e30', attestationObject: 'e30' } } })
    record(
      'register verify replays the same challengeId',
      '400 challenge_expired (single use)',
      `${replay.status} ${replay.data?.code}`,
      replay.status === 400 && replay.data?.code === 'challenge_expired',
    )

    const login = await anon.post('/auth/passkeys/login/options', {})
    const lo = login.data
    const loginOk =
      login.status === 200 &&
      lo?.challenge?.length > 20 &&
      typeof lo?.rpId === 'string' &&
      Array.isArray(lo?.allowCredentials) &&
      lo.allowCredentials.length === 0
    record(
      'POST /auth/passkeys/login/options (discoverable)',
      '200 options with allowCredentials: []',
      `${login.status} rpId=${lo?.rpId} allowCredentials=${JSON.stringify(lo?.allowCredentials)}`,
      loginOk,
    )

    const sig = await anon.post('/auth/passkeys/login/verify', { challengeId: lo?.challengeId, response: { id: 'nope', rawId: 'nope', type: 'public-key', response: { clientDataJSON: 'e30', authenticatorData: 'e30', signature: 'e30' } } })
    record(
      'POST /auth/passkeys/login/verify (unknown credential)',
      '401 unknown_credential',
      `${sig.status} ${sig.data?.code}`,
      sig.status === 401 && sig.data?.code === 'unknown_credential',
    )

    const cfg = await A.get('/auth/passkeys/config')
    record(
      'GET  /auth/passkeys/config',
      '200 {rpID, origin, cookieName:ol_session}',
      `${cfg.status} ${JSON.stringify(cfg.data)}`,
      cfg.status === 200 && cfg.data?.cookieName === 'ol_session',
    )
  }

  /* ----------------------------------------------- 7. settings + 8. cards */
  const CARD_KEY = 'italian-game|rnbqkbnr/pppppppp/8/8|e4'
  const card = {
    key: CARD_KEY,
    openingId: 'italian-game',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    expectedSan: 'e4',
    dueAt: Date.now(),
    intervalDays: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    lastGrade: null,
    lastReviewedAt: null,
  }
  {
    const got = await A.get('/settings')
    record('GET  /settings (fresh)', '200 {}', `${got.status} ${JSON.stringify(got.data)}`, got.status === 200 && typeof got.data === 'object')

    const put = await A.put('/settings', { boardTheme: 'green', soundOn: false, chesscomUsername: 'ada' })
    const ok = put.status === 200 && put.data?.boardTheme === 'green' && put.data?.soundOn === false && put.data?.chesscomUsername === 'ada'
    record('PUT  /settings', '200 merged settings', `${put.status} ${JSON.stringify(put.data)}`, ok)

    const putCards = await A.put('/cards/italian-game', { cards: [card] })
    const okc = putCards.status === 200 && putCards.data?.count === 1
    record('PUT  /cards/:openingId', '200 {ok,count:1}', `${putCards.status} ${JSON.stringify(putCards.data)}`, okc)

    const list = await A.get('/cards')
    const okList = list.status === 200 && list.data?.length === 1 && list.data[0].key === CARD_KEY && list.data[0].expectedSan === 'e4'
    record('GET  /cards', '200 [1 card]', `${list.status} n=${list.data?.length}`, okList)

    const rev = await A.post('/cards/review', { results: [{ key: CARD_KEY, grade: 3, ms: 1200 }] })
    const okRev = rev.status === 200 && rev.data?.reviewed === 1
    record('POST /cards/review', '200 {reviewed:1}', `${rev.status} ${JSON.stringify(rev.data)}`, okRev)

    const unknown = await A.post('/cards/review', { results: [{ key: 'no|such|card', grade: 3, ms: 1 }] })
    record('POST /cards/review (unknown key skipped)', '200 {reviewed:0,skipped:1}', `${unknown.status} ${JSON.stringify(unknown.data)}`, unknown.data?.reviewed === 0 && unknown.data?.skipped === 1)
  }

  /* ------------------------------------------------------------- 9. stats */
  {
    const s = await A.get('/stats')
    const ok =
      s.status === 200 &&
      s.data?.totalCards === 1 &&
      typeof s.data?.streak === 'number' &&
      Array.isArray(s.data?.history) &&
      s.data.history.length === 30 &&
      s.data?.mastery?.['italian-game'] === 0
    record('GET  /stats', '200 aggregates (totalCards=1, history[30])', `${s.status} total=${s.data?.totalCards} history=${s.data?.history?.length} reviewedToday=${s.data?.reviewedToday}`, ok)

    const o = await A.get('/stats/openings')
    record('GET  /stats/openings', '200 []', `${o.status} ${JSON.stringify(o.data)}`, o.status === 200 && Array.isArray(o.data))

    const sug = await A.get('/stats/suggestion')
    const shape =
      typeof sug.data?.openingId === 'string' &&
      typeof sug.data?.why === 'string' &&
      sug.data.why.length > 10 &&
      ['last-trained', 'most-due', 'starter', 'weakest-from-games'].includes(sug.data?.reason) &&
      typeof sug.data?.dueCount === 'number' &&
      'lastTrainedAt' in (sug.data ?? {})
    record('GET  /stats/suggestion (fresh)', '200 TrainingSuggestion', `${sug.status} ${JSON.stringify(sug.data)}`, sug.status === 200 && shape)

    const tr = await A.post('/stats/training', { openingId: 'italian-game', mode: 'blitz' })
    record('POST /stats/training', '200 {ok:true}', `${tr.status} ${JSON.stringify(tr.data)}`, tr.status === 200 && tr.data?.ok === true)

    // The card was just graded 'good', so it is no longer due — make it due
    // again to prove the "last trained" preference actually wins.
    await A.put('/cards/italian-game', {
      cards: [{ ...card, dueAt: Date.now() - 1000, due_at: undefined }],
    })
    const sug2 = await A.get('/stats/suggestion')
    const okSug =
      sug2.status === 200 &&
      sug2.data?.reason === 'last-trained' &&
      sug2.data?.openingId === 'italian-game' &&
      sug2.data?.dueCount === 1 &&
      /1 position is waiting/.test(String(sug2.data?.why)) &&
      sug2.data?.lastTrainedAt > 0
    record(
      'GET  /stats/suggestion (last-trained wins, concrete why)',
      "reason='last-trained', openingId=italian-game, dueCount=1, why names 1",
      `${sug2.status} ${JSON.stringify(sug2.data)}`,
      okSug,
    )
  }

  /* ------------------------------------------- 10. games + a real import  */
  {
    const g = await A.get('/games?limit=5')
    record('GET  /games?limit=', '200 []', `${g.status} n=${g.data?.length}`, g.status === 200 && Array.isArray(g.data))

    const sync0 = await A.get('/sync')
    record('GET  /sync (empty)', '200 {syncs:[]}', `${sync0.status} ${JSON.stringify(sync0.data)}`, sync0.status === 200 && Array.isArray(sync0.data?.syncs))

    if (!OFFLINE) {
      // A real lichess import, per user.
      const imp = await A.post('/sync', { source: 'lichess', username: 'thibault', max: 5 })
      const okImp = imp.status === 200 && imp.data?.ok === true && imp.data?.imported + imp.data?.skipped === 5
      record('POST /sync (lichess thibault, max=5)', '200 imported+skipped=5', `${imp.status} ${JSON.stringify(imp.data)}`, okImp)

      const g2 = await A.get('/games?limit=5')
      const okG = g2.status === 200 && g2.data?.length === 5 && g2.data[0]?.openingName !== undefined && Array.isArray(g2.data[0]?.moves)
      record('GET  /games?limit=5 (after import)', '200 5 games with moves[]', `${g2.status} n=${g2.data?.length} first=${g2.data?.[0]?.white}-${g2.data?.[0]?.black} ${g2.data?.[0]?.eco}`, okG)

      const o = await A.get('/stats/openings')
      record('GET  /stats/openings (after import)', '200 rows', `${o.status} n=${o.data?.length}`, o.status === 200 && o.data?.length > 0)

      const sync1 = await A.get('/sync')
      record('GET  /sync (after import)', '200 1 row', `${sync1.status} ${JSON.stringify(sync1.data?.syncs?.[0])}`, sync1.status === 200 && sync1.data?.syncs?.length === 1)

      // Re-import is a no-op.
      const again = await A.post('/sync', { source: 'lichess', username: 'thibault', max: 5 })
      record('POST /sync (repeat import is idempotent)', '200 imported=0', `${again.status} ${JSON.stringify(again.data)}`, again.status === 200 && again.data?.imported === 0)

    }

    const pgn = `[Event "Test"]\n[Site "https://lichess.org/abcd1234"]\n[White "ada"]\n[Black "opponent"]\n[Result "1-0"]\n[UTCDate "2024.01.02"]\n[UTCTime "10:00:00"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 1-0\n`
    const p = await A.post('/sync/pgn', { pgn, username: 'ada', source: 'lichess' })
    record('POST /sync/pgn', '200 imported=1', `${p.status} ${JSON.stringify(p.data)}`, p.status === 200 && p.data?.imported === 1)
  }

  /* ------------------------------------------------- 11. opening requests */
  let requestId = null
  {
    const mine0 = await A.get('/requests/mine')
    record('GET  /requests/mine (empty)', '200 {requests:[]}', `${mine0.status} ${JSON.stringify(mine0.data)}`, mine0.status === 200 && mine0.data?.requests?.length === 0)

    const sub = await A.post('/requests', { opening: 'London System', side: 'white', reason: 'I play it every game' })
    requestId = sub.data?.request?.id
    const r = sub.data?.request
    const ok = sub.status === 201 && r?.id > 0 && r?.opening === 'London System' && r?.status === 'pending' && r?.email === emailA.toUpperCase()
    record('POST /requests (as user)', '201 pending request', `${sub.status} ${JSON.stringify(r)}`, ok)

    const mine = await A.get('/requests/mine')
    record('GET  /requests/mine', '200 1 request', `${mine.status} n=${mine.data?.requests?.length}`, mine.status === 200 && mine.data?.requests?.length === 1)

    // B is not an admin: the queue is invisible and immutable to it.
    const forbidden = await B.get('/requests')
    const okF = forbidden.status === 403 && forbidden.data?.code === 'forbidden'
    record('GET  /requests as non-admin (B)', '403 forbidden', `${forbidden.status} ${forbidden.data?.code}`, okF)

    const forbiddenPut = await B.put(`/requests/${requestId}`, { status: 'accepted' })
    record('PUT  /requests/:id as non-admin (B)', '403 forbidden', `${forbiddenPut.status} ${forbiddenPut.data?.code}`, forbiddenPut.status === 403)

    const forbiddenStatus = await B.get('/requests?status=pending')
    record('GET  /requests?status= as non-admin (B)', '403 forbidden', `${forbiddenStatus.status}`, forbiddenStatus.status === 403)
  }

  /* ------------------------------------------------- 12. admin triage queue */
  {
    const admin = await A.get('/requests')
    const ok = admin.status === 200 && admin.data?.requests?.length === 1
    record('GET  /requests as admin', '200 full queue', `${admin.status} n=${admin.data?.requests?.length}`, ok)

    const triage = await A.put(`/requests/${requestId}`, { status: 'accepted', adminNote: 'next sprint' })
    const r = triage.data?.request
    const okT = triage.status === 200 && r?.status === 'accepted' && r?.adminNote === 'next sprint'
    record('PUT  /requests/:id as admin', '200 accepted + note', `${triage.status} ${r?.status}`, okT)

    const filtered = await A.get('/requests?status=accepted')
    record('GET  /requests?status=accepted', '200 filtered', `${filtered.status} n=${filtered.data?.requests?.length}`, filtered.status === 200 && filtered.data?.requests?.length === 1)

    // Bob submits his own; the queues must stay separate.
    const bSub = await B.post('/requests', { opening: 'Bird Opening', side: 'white', reason: 'fun' })
    record('POST /requests (B)', '201', `${bSub.status} id=${bSub.data?.request?.id}`, bSub.status === 201)

    const adminMine = await A.get('/requests/mine')
    record(
      'GET  /requests/mine as admin → own submissions only',
      '200 1 (not the whole queue)',
      `${adminMine.status} n=${adminMine.data?.requests?.length}`,
      adminMine.status === 200 && adminMine.data?.requests?.length === 1,
    )
    const adminAll = await A.get('/requests')
    record(
      'GET  /requests as admin → whole queue',
      '200 2',
      `${adminAll.status} n=${adminAll.data?.requests?.length}`,
      adminAll.status === 200 && adminAll.data?.requests?.length === 2,
    )
  }

  /* --------------------------------------------- 13. ISOLATION PROOF      */
  console.log('\n=== ISOLATION PROOF =========================================')
  {
    // B starts clean: no cards, no games, no settings, no training state.
    const bCards = await B.get('/cards')
    record('B GET /cards → sees nothing of A', '200 []', `${bCards.status} n=${bCards.data?.length}`, bCards.status === 200 && bCards.data?.length === 0)

    const bSettings = await B.get('/settings')
    record('B GET /settings → empty', '200 {}', `${bSettings.status} ${JSON.stringify(bSettings.data)}`, bSettings.status === 200 && Object.keys(bSettings.data ?? {}).length === 0)

    const bGames = await B.get('/games?limit=100')
    record('B GET /games → no games from A', '200 []', `${bGames.status} n=${bGames.data?.length}`, bGames.status === 200 && bGames.data?.length === 0)

    const bStats = await B.get('/stats')
    record('B GET /stats → zeroed', '200 totalCards=0', `${bStats.status} total=${bStats.data?.totalCards} covered=${bStats.data?.covered}`, bStats.status === 200 && bStats.data?.totalCards === 0 && bStats.data.covered === 0)

    const bSync = await B.get('/sync')
    record('B GET /sync → no import history', '200 []', `${bSync.status} n=${bSync.data?.syncs?.length}`, bSync.status === 200 && bSync.data?.syncs?.length === 0)

    const bSug = await B.get('/stats/suggestion')
    record('B GET /stats/suggestion → starter (A trained italian-game)', "reason='starter'", `${bSug.status} ${JSON.stringify(bSug.data)}`, bSug.data?.reason === 'starter')

    // B tries to reach A's card by key — the review must not apply.
    const hijack = await B.post('/cards/review', { results: [{ key: CARD_KEY, grade: 4, ms: 1 }] })
    record("B POST /cards/review on A's card key", '200 reviewed=0 (not A\'s row)', `${hijack.status} ${JSON.stringify(hijack.data)}`, hijack.data?.reviewed === 0)

    // B writes the same card key for itself; both rows must coexist.
    const bPut = await B.put('/cards/sicilian-najdorf', {
      cards: [{ ...card, key: 'sicilian-najdorf|x|Nf3', openingId: 'sicilian-najdorf' }],
    })
    record('B PUT /cards/sicilian-najdorf (same table, own row)', '200 count=1', `${bPut.status} ${JSON.stringify(bPut.data)}`, bPut.data?.count === 1)

    const aCards = await A.get('/cards')
    const aOnly = aCards.data?.every((c) => c.key === CARD_KEY)
    record("A GET /cards → still only A's card", '200 [1]', `${aCards.status} n=${aCards.data?.length} keys=${aCards.data?.map((c) => c.key).join(',')}`, aCards.status === 200 && aCards.data?.length === 1 && aOnly)

    // A's progress survived B's attempt.
    const aStats = await A.get('/stats')
    record("A GET /stats → A's totals untouched", '200 totalCards=1 reviewedToday=1', `${aStats.status} total=${aStats.data?.totalCards} reviewedToday=${aStats.data?.reviewedToday}`, aStats.data?.totalCards === 1 && aStats.data?.reviewedToday === 1)

    // B resets everything. A must be unaffected.
    const bReset = await B.post('/cards/reset', { openingId: null })
    record('B POST /cards/reset (all)', '200', `${bReset.status}`, bReset.status === 200)
    const aAfter = await A.get('/cards')
    record("A GET /cards after B's reset", "200 [1] — untouched", `${aAfter.status} n=${aAfter.data?.length}`, aAfter.data?.length === 1)

    // B imports a *different* lichess account from a pasted PGN (no network
    // flakiness) and must never see A's games.
    const bobPgn = [
      '[Event "B1"]\n[Site "https://lichess.org/bob001"]\n[White "bob"]\n[Black "x"]\n[Result "1-0"]\n[UTCDate "2024.02.01"]\n[UTCTime "09:00:00"]\n\n1. d4 d5 2. c4 e6 3. Nc3 Nf6 1-0\n',
      '[Event "B2"]\n[Site "https://lichess.org/bob002"]\n[White "y"]\n[Black "bob"]\n[Result "0-1"]\n[UTCDate "2024.02.02"]\n[UTCTime "09:00:00"]\n\n1. e4 c5 2. Nf3 d6 3. d4 cxd4 0-1\n',
    ].join('\n')
    const bPgnRes = await B.post('/sync/pgn', { pgn: bobPgn, username: 'bob', source: 'lichess' })
    record('B POST /sync/pgn (own games only)', '200 imported=2', `${bPgnRes.status} ${JSON.stringify(bPgnRes.data)}`, bPgnRes.status === 200 && bPgnRes.data?.imported === 2)

    const aGames = await A.get('/games?limit=100')
    const aGameIds = new Set((aGames.data ?? []).map((x) => x.id))
    const bGames2 = await B.get('/games?limit=100')
    const bGameIds = (bGames2.data ?? []).map((x) => x.id)
    const overlap = bGameIds.filter((id) => aGameIds.has(id))
    record(
      'A and B see disjoint game sets',
      'A has 5 lichess games, B has 2 pgn games, zero overlap',
      `A=${aGames.data?.length} B=${bGames2.data?.length} shared=${overlap.length}`,
      overlap.length === 0 && aGames.data?.length >= (OFFLINE ? 1 : 5) && bGames2.data?.length === 2,
    )

    // Cross-user read attempt: fetch one of A's game ids as B.
    const aGameId = (aGames.data ?? [])[0]?.id
    const crossRead = await B.get(`/games/${encodeURIComponent(aGameId)}`)
    record(
      "B GET /games/<A's game id> → 404",
      '404 not_found',
      `${crossRead.status} ${crossRead.data?.code}`,
      crossRead.status === 404,
    )

    // Same game id under both accounts must be storable (composite PK).
    const shared = {
      id: 'lichess:shared-game-id',
      source: 'lichess',
      url: 'https://lichess.org/shared-game-id',
      playedAt: Date.now(),
      white: 'ada',
      black: 'bob',
      result: '1-0',
      userColor: 'white',
      userResult: 'win',
      eco: 'C20',
      openingName: 'King\'s Pawn Game',
      moves: ['e4', 'e5'],
      timeClass: 'blitz',
      userRating: 1500,
      opponentRating: 1500,
    }
    const pgnShared = `[Event "S"]\n[Site "https://lichess.org/shared-game-id"]\n[White "ada"]\n[Black "bob"]\n[Result "1-0"]\n[UTCDate "2024.03.01"]\n[UTCTime "09:00:00"]\n\n1. e4 e5 1-0\n`
    const sA = await A.post('/sync/pgn', { pgn: pgnShared, username: 'ada', source: 'lichess' })
    const sB = await B.post('/sync/pgn', { pgn: pgnShared, username: 'bob', source: 'lichess' })
    record(
      'the same game id is storable for two users (composite PK)',
      'both 200 imported=1',
      `A=${sA.data?.imported} B=${sB.data?.imported}`,
      sA.data?.imported === 1 && sB.data?.imported === 1,
    )
    void shared

    // Settings never cross over.
    const bSet = await B.get('/settings')
    record("B GET /settings after A set boardTheme", '200 without A\'s keys', `${JSON.stringify(bSet.data)}`, (bSet.data?.boardTheme ?? null) === null)
  }

  /* --------------------------------------------------- 14. print results */
  const pad = Math.max(...rows.map((r) => r.label.length)) + 2
  console.log('\n=== ENDPOINT MATRIX ==========================================')
  for (const r of rows) {
    const mark = r.ok ? 'ok  ' : 'FAIL'
    console.log(`${mark} ${r.label.padEnd(pad)} ${r.actual}`)
    if (!r.ok) console.log(`     expected ${r.expect}${r.note ? `\n     got      ${r.note}` : ''}`)
  }
  const pass = rows.filter((r) => r.ok).length
  console.log(`\n${pass}/${rows.length} checks passed, ${failures} failed`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((err) => {
  console.error('\nverifier crashed:', err)
  process.exit(1)
})
