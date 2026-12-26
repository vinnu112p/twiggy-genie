import { before, beforeEach, after, afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, scryptSync } from 'node:crypto'
import type { Server } from 'node:http'
import { once } from 'node:events'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createApp } from '../server/app.ts'
import { connect, prepare, type Database } from '../server/db/index.ts'
import { deliverNext, mailSettings, welcomeMessage } from '../server/mail.ts'
import { register } from '../server/auth/index.ts'

let db: Database
let server: Server
let base: string
const profile = { city: 'Bengaluru', address: 'Demo road', diet: 'veg', allergens: [], budget: 500 }
const diner = () => ({
  name: 'Test Diner',
  profile,
  email: randomUUID() + '@example.com',
  password: randomUUID(),
})
before(async () => {
  db = await connect(undefined, 'memory://')
  await prepare(db)
})
beforeEach(async () => {
  server = createApp(db, Date.now, undefined, {}).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  base = 'http://127.0.0.1:' + address.port
})
afterEach(
  () =>
    new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
      server.closeAllConnections()
    }),
)
after(() => db.close())
function request(path: string, token?: string, body?: unknown, method = body ? 'POST' : 'GET') {
  return fetch(base + '/api/' + path, {
    method,
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
  })
}
async function ok(path: string, token?: string, body?: unknown) {
  const res = await request(path, token, body)
  assert(res.ok, path + ' ' + res.status)
  return res.json()
}

test('signup validates delivery details and unique Indian mobile, login needs one identifier', async () => {
  const data = { ...diner(), mobile: '+91 98765 43210' }
  for (const bad of [
    { name: '' },
    { mobile: '123' },
    { profile: { ...profile, address: '' } },
    { role: 'admin' },
  ])
    assert.equal((await request('auth/signup', undefined, { ...data, ...bad })).status, 400)
  const { token } = await ok('auth/signup', undefined, data)
  assert.equal(
    (await request('auth/signup', undefined, { ...diner(), mobile: '9876543210' })).status,
    409,
  )
  const other = await ok('auth/login', undefined, { mobile: '9876543210', password: data.password })
  assert.deepEqual(await ok('profile', other.token), await ok('profile', token))
  const bad = await request('auth/login', undefined, {
    mobile: data.mobile,
    password: randomUUID(),
  })
  const unknown = await request('auth/login', undefined, {
    mobile: '9000000000',
    password: randomUUID(),
  })
  assert.equal(bad.status, 401)
  assert.deepEqual(await bad.json(), await unknown.json())
  assert.deepEqual(await db.query('SELECT * FROM welcome_emails'), [])
})
test('signup catches duplicate contacts before delivery and on final submit without changing the guest cart', async () => {
  const existing = { ...diner(), mobile: '9123456789' }
  const guest = (await ok('auth/guest', undefined, profile)).token
  const path = 'auth/signup/check'
  const email = existing.email.toUpperCase()
  const mobile = '+91 91234 56789'
  await ok('cart', guest, { dish_id: 'D2114' })
  assert.equal((await request(path, undefined, { email })).status, 401)
  assert.equal((await request(path, guest, { email, role: 'admin' })).status, 400)
  assert.equal((await request(path, guest, { email, mobile })).status, 204)
  const member = await ok('auth/signup', undefined, existing)
  assert.equal((await request(path, member.token, { email })).status, 403)
  for (const [contact, code] of [
    [{ email, mobile }, 'EMAIL_REGISTERED'],
    [{ email: diner().email, mobile }, 'MOBILE_REGISTERED'],
  ] as const) {
    for (const response of [
      await request(path, guest, contact),
      await request('auth/signup', guest, { ...diner(), ...contact }),
    ]) {
      assert.equal(response.status, 409)
      const data = await response.json()
      assert.equal(data.error, code)
      assert.match(data.message, /already registered/i)
      assert(!data.token)
    }
  }
  assert.equal((await ok('cart', guest)).total, 272)
  assert.equal((await ok('cart', member.token)).total, 0)
  assert.deepEqual(await db.query('SELECT * FROM welcome_emails'), [])
})

test('account settings stay owner-scoped and require the current password to change sign-in details', async () => {
  const first = diner()
  const second = diner()
  const { token: owner } = await ok('auth/signup', undefined, first)
  const { token: other } = await ok('auth/signup', undefined, second)
  const { token: guest } = await ok('auth/guest', undefined, profile)
  assert.equal((await request('account', guest)).status, 403)
  const changed = { name: 'New Diner', email: diner().email, mobile: '9634500123' }
  assert.equal((await request('account', guest, changed, 'PUT')).status, 403)
  assert.equal((await request('account', owner, changed, 'PUT')).status, 403)
  assert.equal(
    (await request('account', owner, { ...changed, password: 'incorrect' }, 'PUT')).status,
    403,
  )
  assert.equal(
    (
      await request(
        'account',
        owner,
        { ...changed, email: second.email, password: first.password },
        'PUT',
      )
    ).status,
    409,
  )
  assert.equal(
    (
      await request(
        'account',
        owner,
        { ...changed, userId: second.email, password: first.password },
        'PUT',
      )
    ).status,
    400,
  )
  const saved = await request('account', owner, { ...changed, password: first.password }, 'PUT')
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), changed)
  assert.deepEqual(await ok('account', other), {
    name: second.name,
    email: second.email,
    mobile: null,
  })
  assert.equal(
    (await request('auth/login', undefined, { email: first.email, password: first.password }))
      .status,
    401,
  )
  assert.equal(
    (await request('auth/login', undefined, { mobile: changed.mobile, password: first.password }))
      .status,
    200,
  )
})

test('legacy login upgrades the stored password hash and keeps existing accounts usable', async () => {
  const account = diner()
  await ok('auth/signup', undefined, account)
  const salt = randomUUID()
  await db.query('UPDATE users SET password_hash=$1 WHERE email=$2', [
    salt + ':' + scryptSync(account.password, salt, 64).toString('hex'),
    account.email,
  ])
  await ok('auth/login', undefined, { email: account.email, password: account.password })
  const [u] = await db.query<{ upgraded: boolean }>(
    "SELECT password_hash LIKE 'argon2id:%' AS upgraded FROM users WHERE email=$1",
    [account.email],
  )
  assert(u.upgraded)
})
test('per-assistant credentials share one cart, reveal usage, expire and revoke by owner only', async (t) => {
  const a = (await ok('auth/signup', undefined, diner())).token
  const b = (await ok('auth/signup', undefined, diner())).token
  for (const path of ['auth/guest', 'eval/token']) {
    const { token } = await ok(path, undefined, profile)
    assert.equal((await request('connections', token, { label: 'X' })).status, 403)
  }
  const key = await ok('connections', a, { label: 'Desktop' })
  const first = await ok('connections', a)
  assert.equal(first[0].last_used, null)
  assert(!JSON.stringify(first).includes(key.token))
  assert(!('digest' in first[0]))
  assert.deepEqual(await ok('connections', b), [])
  assert.equal((await request('connections/' + key.id, b, undefined, 'DELETE')).status, 404)
  assert.equal((await request('profile', key.token)).status, 401)
  assert.equal((await request('connections', key.token, { label: 'Bad' })).status, 401)
  const client = new Client({ name: 'Test Assistant', version: '1' })
  t.after(() => client.close())
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base + '/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + key.token } },
    }),
  )
  assert.equal((await client.listTools()).tools.length, 8)
  const result = await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D2114' } })
  assert(!result.isError)
  assert.equal((await ok('cart', a)).total, 272)
  assert.equal((await ok('cart', b)).total, 0)
  const active = (await ok('connections', a))[0]
  assert.equal(active.client_name, 'Test Assistant')
  assert(active.last_used)
  assert.equal((await request('connections/' + key.id, a, undefined, 'DELETE')).status, 204)
  const probe = (value: string) =>
    fetch(base + '/mcp', { method: 'POST', headers: { Authorization: 'Bearer ' + value } })
  assert.equal((await probe(key.token)).status, 401)
  const expired = await ok('connections', a, { label: 'Time' })
  await db.query("UPDATE mcp_connections SET expires_at=now()-interval '1 minute' WHERE id=$1", [
    expired.id,
  ])
  assert.equal((await probe(expired.token)).status, 401)
  assert.deepEqual(await ok('connections', a), [])
})
test('welcome mail is optional, queued only on registration and retried without duplicate sends', async () => {
  assert.equal(mailSettings({}), undefined)
  assert.throws(() => mailSettings({ MAIL_FROM: 'sender@example.com' }))
  const settings = mailSettings({ BREVO_API_KEY: 'test-only', MAIL_FROM: 'sender@example.com' })!
  const data = diner()
  await register(db, data, 'account', undefined, true)
  const seen: string[] = []
  const fake: typeof fetch = async (url, init) => {
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email')
    const message = JSON.parse(String(init?.body))
    assert.equal(message.to[0].email, data.email)
    assert.match(message.htmlContent, /Welcome, Test!/)
    assert(!message.htmlContent.includes(profile.address))
    assert(!message.textContent.includes(data.password))
    seen.push(message.headers.IdempotencyKey)
    return new Response('{}', { status: seen.length === 1 ? 503 : 201 })
  }
  assert(!welcomeMessage('<b>', settings.link).htmlContent.includes('Welcome, <b>'))
  await deliverNext(db, settings, fake)
  assert.equal(await deliverNext(db, settings, fake), false)
  await db.query('UPDATE welcome_emails SET due_at=now()')
  await Promise.all([deliverNext(db, settings, fake), deliverNext(db, settings, fake)])
  assert.equal(seen.length, 2)
  assert.equal(seen[0], seen[1])
  assert.deepEqual(await db.query('SELECT status FROM welcome_emails'), [{ status: 'sent' }])
})
