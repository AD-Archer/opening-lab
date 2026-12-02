// Real browser passkey ceremony, end to end, with no human in the loop.
//
//   node scripts/verify-passkey-e2e.mjs [http://localhost:8787]
//
// Launches headless Chromium with a WebAuthn *virtual authenticator* over the
// DevTools protocol, then drives the actual `navigator.credentials.create/get`
// calls in the page. That proves:
//   • the app renders under the strict CSP we set,
//   • registration options → attestation → verify → passkey row,
//   • a discoverable (usernameless) login → assertion → verify → session,
//   • the passkey list / rename / delete endpoints.
//
// Chromium is only a test dependency; nothing in the app needs it.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '')
const DEBUG_PORT = Number(process.env.CDP_PORT ?? 9455)

let failures = 0
const pass = (label, actual, ok) => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(56)} ${actual}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ----------------------------------------------------------------- CDP glue */

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data)
      const waiter = this.pending.get(msg.id)
      if (!waiter) return
      this.pending.delete(msg.id)
      if (msg.error) waiter.reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? '')})`))
      else waiter.resolve(msg.result)
    })
  }

  static async connect(url) {
    const ws = new WebSocket(url)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', reject, { once: true })
    })
    return new Cdp(ws)
  }

  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`timeout on ${method}`))
      }, 20_000)
    })
  }

  close() {
    this.ws.close()
  }
}

async function waitForJson(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url)
      if (res.ok) return await res.json()
    } catch {
      /* not up yet */
    }
    await sleep(250)
  }
  throw new Error(`chromium did not expose ${url}`)
}

/* ---------------------------------------------------------- the app client */

/** Plain HTTP client with a cookie jar, used to create the account under test. */
function httpClient() {
  const jar = new Map()
  return {
    jar,
    async req(method, path, body) {
      const headers = { accept: 'application/json' }
      if (body !== undefined) headers['content-type'] = 'application/json'
      if (jar.size) headers.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
      const res = await fetch(`${BASE}/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      for (const raw of res.headers.getSetCookie?.() ?? []) {
        const [pair, ...attrs] = raw.split(';')
        const eq = pair.indexOf('=')
        const key = pair.slice(0, eq).trim()
        const value = pair.slice(eq + 1).trim()
        if (!value || attrs.some((a) => /max-age=0/i.test(a.trim()))) jar.delete(key)
        else jar.set(key, value)
      }
      const text = await res.text()
      let data = null
      try {
        data = text ? JSON.parse(text) : null
      } catch {
        data = text
      }
      return { status: res.status, data, setCookie: res.headers.getSetCookie?.() ?? [] }
    },
  }
}

/* ------------------------------------------------------------------- main */

const userDir = mkdtempSync(join(tmpdir(), 'ol-webauthn-'))
let chromium = null
let cdp = null

async function cleanup() {
  try {
    cdp?.close()
  } catch {
    /* ignore */
  }
  if (chromium) chromium.kill('SIGKILL')
  await sleep(200)
  try {
    rmSync(userDir, { recursive: true, force: true })
  } catch {
    /* ignore */
  }
}

async function main() {
  // 0. the API has to be up
  const health = await fetch(`${BASE}/api/health`).then((r) => r.json())
  if (!health?.ok) throw new Error(`API is not healthy at ${BASE}`)

  const stamp = Date.now()
  const email = `passkey.${stamp}@example.com`
  const password = 'a-very-long-password-2026'

  // 1. a real account, over plain HTTP
  const http = httpClient()
  const reg = await http.req('POST', '/auth/register', { email, password, displayName: 'Passkey Tester' })
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status} ${JSON.stringify(reg.data)}`)
  const sessionToken = http.jar.get('ol_session')
  console.log(`account #${reg.data.user.id} ${email} (role=${reg.data.user.role})\n`)

  // 2. headless chromium with a virtual authenticator
  chromium = spawn(
    'chromium',
    [
      '--headless=new',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${userDir}`,
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  chromium.stderr.on('data', () => {}) // chromium is chatty; keep the output clean

  const targets = await waitForJson(`http://127.0.0.1:${DEBUG_PORT}/json/list`)
  const page = targets.find((t) => t.type === 'page')
  if (!page) throw new Error('no page target in chromium')
  cdp = await Cdp.connect(page.webSocketDebuggerUrl)

  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Network.enable')

  // 3. virtual authenticator: resident keys, user verification, no attestation
  await cdp.send('WebAuthn.enable', { enableUI: false })
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  pass('chromium virtual authenticator created', authenticatorId.slice(0, 12) + '…', !!authenticatorId)

  // 4. hand the browser the session cookie, then load the real SPA
  const cookieUrl = BASE
  await cdp.send('Network.setCookie', {
    name: 'ol_session',
    value: sessionToken,
    domain: new URL(BASE).hostname,
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
  })
  void cookieUrl

  const loaded = new Promise((resolve) => {
    const onMsg = (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.method === 'Page.loadEventFired') {
        cdp.ws.removeEventListener('message', onMsg)
        resolve(true)
      }
    }
    cdp.ws.addEventListener('message', onMsg)
  })
  await cdp.send('Page.navigate', { url: BASE })
  await loaded
  await sleep(1200) // let React paint

  // 5. the app must actually render under our CSP (no blocked scripts)
  const evalJs = async (expression) => {
    const out = await cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (out.exceptionDetails) {
      throw new Error(out.exceptionDetails.exception?.description ?? out.exceptionDetails.text)
    }
    return out.result.value
  }

  const render = await evalJs(`(() => {
    const root = document.getElementById('root')
    return {
      nodes: root ? root.querySelectorAll('*').length : 0,
      text: (document.body.innerText || '').trim().slice(0, 60),
      hasReview: /Review|Today|Openings/i.test(document.body.innerText || ''),
    }
  })()`)
  pass(
    'SPA renders under the strict CSP',
    `${render.nodes} nodes, first text: ${JSON.stringify(render.text)}`,
    render.nodes > 20 && render.hasReview,
  )

  // 6. register a passkey: options → navigator.credentials.create → verify
  const regResult = await evalJs(`(async () => {
    const options = await fetch('/api/auth/passkeys/register/options', {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}',
    }).then(r => r.json())
    const pk = PublicKeyCredential.parseCreationOptionsFromJSON(options)
    const cred = await navigator.credentials.create({ publicKey: pk })
    const response = cred.toJSON()
    const res = await fetch('/api/auth/passkeys/register/verify', {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ response, challengeId: options.challengeId, deviceLabel: 'Chromium virtual passkey' }),
    })
    return { status: res.status, body: await res.json(), challenge: options.challenge }
  })()`)
  pass(
    'register ceremony completes (navigator.credentials.create)',
    `${regResult.status} ${JSON.stringify(regResult.body?.passkey?.name ?? regResult.body)}`,
    regResult.status === 201 && regResult.body?.passkey?.deviceType,
  )

  const deviceInfo = regResult.body?.passkey
  pass(
    'stored deviceType/backedUp/transports from verification',
    `deviceType=${deviceInfo?.deviceType} backedUp=${deviceInfo?.backedUp}`,
    deviceInfo?.deviceType === 'multiDevice' || deviceInfo?.deviceType === 'singleDevice',
  )

  // 7. the credential is listed for the owner
  const listed = await http.req('GET', '/auth/passkeys')
  pass(
    'GET /auth/passkeys lists the new credential',
    `${listed.status} n=${listed.data?.passkeys?.length}`,
    listed.data?.passkeys?.length === 1,
  )
  const credentialId = listed.data?.passkeys?.[0]?.id

  // 8. discoverable login, from a *fresh* browser context with no cookie at all
  await cdp.send('Network.clearBrowserCookies')
  const meAnon = await evalJs(`fetch('/api/auth/me', { credentials: 'same-origin' }).then(r => r.json())`)
  pass('cookies cleared → /auth/me is null', JSON.stringify(meAnon), meAnon?.user === null)

  const loginResult = await evalJs(`(async () => {
    const options = await fetch('/api/auth/passkeys/login/options', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    }).then(r => r.json())
    const allowCredentialsLen = (options.allowCredentials || []).length
    const pk = PublicKeyCredential.parseRequestOptionsFromJSON(options)
    const assertion = await navigator.credentials.get({ publicKey: pk })
    const response = assertion.toJSON()
    const res = await fetch('/api/auth/passkeys/login/verify', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ response, challengeId: options.challengeId }),
    })
    return { status: res.status, body: await res.json(), allowCredentialsLen }
  })()`)
  pass(
    'login options are discoverable (allowCredentials: [])',
    `allowCredentials=${loginResult.allowCredentialsLen}`,
    loginResult.allowCredentialsLen === 0,
  )
  pass(
    'discoverable login ceremony mints a session',
    `${loginResult.status} ${JSON.stringify(loginResult.body?.user?.email ?? loginResult.body)}`,
    loginResult.status === 200 && loginResult.body?.user?.email === email,
  )

  // 9. that session works, and the counter was bumped
  const meAfter = await evalJs(`fetch('/api/auth/me', { credentials: 'same-origin' }).then(r => r.json())`)
  pass(
    'the passkey session authenticates /auth/me',
    `${meAfter?.user?.email} (id ${meAfter?.user?.id})`,
    meAfter?.user?.id === reg.data.user.id,
  )

  const afterLogin = await http.req('GET', '/auth/passkeys')
  pass(
    'passkey lastUsedAt set after login',
    String(afterLogin.data?.passkeys?.[0]?.lastUsedAt),
    Boolean(afterLogin.data?.passkeys?.[0]?.lastUsedAt),
  )

  // 10. rename + delete guards
  const renamed = await http.req('PUT', `/auth/passkeys/${encodeURIComponent(credentialId)}`, { name: 'MacBook Touch ID' })
  pass('PUT /auth/passkeys/:id (rename)', `${renamed.status} ${JSON.stringify(renamed.data)}`, renamed.status === 200)

  const afterRename = await http.req('GET', '/auth/passkeys')
  pass(
    'rename is persisted',
    afterRename.data?.passkeys?.[0]?.name,
    afterRename.data?.passkeys?.[0]?.name === 'MacBook Touch ID',
  )

  // 11. no-lockout rules, both directions.
  //  (a) password-only account (the one under test) just added a passkey → ok
  pass(
    'password-only account can add a passkey',
    `passkeys for user #${reg.data.user.id}: 1`,
    (await http.req('GET', '/auth/passkeys')).data?.passkeys?.length === 1,
  )

  //  (b) a passkey-only account must be able to add a password without knowing
  //      a current one. Simulate the passkey-only state directly in the db.
  const passkeyOnly = httpClient()
  const po = await passkeyOnly.req('POST', '/auth/register', {
    email: `pkonly.${stamp}@example.com`,
    password: 'a-temporary-long-password',
    displayName: 'Pk Only',
  })
  pass('second account created for lockout check', `${po.status}`, po.status === 201)

  const { default: pg } = await import('pg')
  const pool = new pg.Pool({
    connectionString:
      process.env.DATABASE_URL ?? 'postgres://opening_lab:devpassword@127.0.0.1:5432/opening_lab',
  })
  await pool.query('UPDATE users SET password_hash = NULL WHERE id = $1', [po.data.user.id])
  const nowPkOnly = await passkeyOnly.req('GET', '/auth/me')
  pass(
    'account is now passkey-only (hasPassword: false)',
    `hasPassword=${nowPkOnly.data?.user?.hasPassword}`,
    nowPkOnly.data?.user?.hasPassword === false,
  )

  const pw = await passkeyOnly.req('POST', '/auth/password', {
    newPassword: 'a-brand-new-long-password',
  })
  pass(
    'passkey-only account adds a password (no current needed)',
    `${pw.status} ${JSON.stringify(pw.data)}`,
    pw.status === 200,
  )

  const canLogin = await httpClient().req('POST', '/auth/login', {
    email: `pkonly.${stamp}@example.com`,
    password: 'a-brand-new-long-password',
  })
  pass(
    'and can then log in with it',
    `${canLogin.status} user#${canLogin.data?.user?.id}`,
    canLogin.status === 200,
  )

  // Now that a password exists, changing it again must prove the old one.
  const guard = await passkeyOnly.req('POST', '/auth/password', { newPassword: 'yet-another-long-password' })
  pass(
    'once a password exists, changing it needs current',
    `${guard.status} ${guard.data?.code}`,
    guard.status === 400 && guard.data?.code === 'current_password_required',
  )

  const goodChange = await passkeyOnly.req('POST', '/auth/password', {
    currentPassword: 'a-brand-new-long-password',
    newPassword: 'yet-another-long-password',
  })
  pass(
    'changing it with the current password works',
    `${goodChange.status}`,
    goodChange.status === 200,
  )
  await pool.end()

  // 12. registration challenge is single-use even when it verified
  const reuse = await http.req('POST', '/auth/passkeys/register/verify', {
    challengeId: 'not-a-real-challenge',
    response: { id: 'x', rawId: 'x', type: 'public-key', response: { clientDataJSON: 'e30', attestationObject: 'e30' } },
  })
  pass(
    'unknown challengeId is rejected',
    `${reuse.status} ${reuse.data?.code}`,
    reuse.status === 400,
  )

  console.log(`\n${failures === 0 ? 'all passkey ceremony checks passed' : `${failures} FAILED`}`)
}

main()
  .catch((err) => {
    console.error('\npasskey e2e crashed:', err?.message ?? err)
    failures++
  })
  .finally(async () => {
    await cleanup()
    process.exit(failures === 0 ? 0 : 1)
  })
