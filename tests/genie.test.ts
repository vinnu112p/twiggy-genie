import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { Server } from 'node:http'
import { connect, prepare, type Database } from '../server/db/index.ts'
import { createApp } from '../server/app.ts'
import { createPlanner } from '../server/genie/model.ts'
import type { Action, Event, Chat } from '../shared/chat.ts'

let db: Database
const servers: Server[] = []
let base: string
let mockBase: string
const requests: string[] = []
let reply: object = {}
let status = 200
async function listen(mock = false) {
  const planner = mock
    ? createPlanner({ GROQ_API_KEY: 'test-only' }, async (url, init) => {
        assert.equal(String(url), 'https://api.groq.com/openai/v1/chat/completions')
        const body = JSON.parse(String(init?.body))
        assert.equal(body.tool_choice, 'required')
        assert.deepEqual(
          body.tools.map((t: { function: { name: string } }) => t.function.name),
          ['plan'],
        )
        requests.push(String(init?.body))
        if (status !== 200)
          return Response.json(
            { error: { message: 'synthetic provider error', type: 'test' } },
            { status },
          )
        return Response.json({
          id: 'test',
          model: body.model,
          created: 1,
          object: 'chat.completion',
          choices: [
            {
              index: 0,
              finish_reason: 'tool_calls',
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [
                  {
                    id: 't1',
                    type: 'function',
                    function: { name: 'plan', arguments: JSON.stringify(reply) },
                  },
                ],
              },
            },
          ],
          usage: { prompt_tokens: 120, completion_tokens: 42, total_tokens: 162 },
        })
      })
    : undefined
  const server = createApp(db, Date.now, planner).listen(0, '127.0.0.1')
  servers.push(server)
  await once(server, 'listening')
  const addr = server.address()
  assert(addr && typeof addr === 'object')
  return 'http://127.0.0.1:' + addr.port
}

before(async () => {
  db = await connect(undefined, 'memory://')
  await prepare(db)
  base = await listen()
  mockBase = await listen(true)
})
after(async () => {
  for (const server of servers) server.close()
  await db.close()
})

async function session(host = base, profile: object = {}) {
  const response = await fetch(host + '/api/eval/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      city: 'Bengaluru',
      diet: 'veg',
      budget: 1000,
      allergens: [],
      address: 'Private Place',
      ...profile,
    }),
  })
  const { token } = await response.json()
  assert(token)
  return async (action: Action | string): Promise<Chat> => {
    const response = await fetch(host + '/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: JSON.stringify(typeof action === 'string' ? { message: action } : action),
    })
    assert.equal(response.status, 200)
    const event: Event = JSON.parse((await response.text()).trim().split('\n').at(-1)!)
    assert('state' in event)
    return event.state
  }
}
test('Hinglish exclusions, speed, price, quantity, explicit decline and approval', async () => {
  const send = await session()
  const results = await send(
    'Mujhe ₹300 ke andar kuch teekha veg dikhao, aadhe ghante mein, bina moongfali',
  )
  assert.equal(results.limits.max_total, 300)
  assert.equal(results.limits.max_eta_minutes, 30)
  assert.deepEqual(results.limits.exclude_allergens, ['peanut'])
  const options = results.turns.at(-1)!.options!
  assert(options.length >= 2)
  for (const d of options)
    assert(
      d.price <= 300 &&
        d.eta <= 30 &&
        d.spice >= 4 &&
        !d.allergens.includes('peanut') &&
        d.veg === 'veg',
    )
  const add = await send('dusra wala add karo')
  assert.equal(add.cart.items[0].dish_id, options[1].id)
  assert(add.approval)
  const declined = await send('nahi')
  assert(!declined.orders.length && !declined.approval)
  const change = await send('do kar do')
  assert.equal(change.cart.items[0].quantity, 1)
  const revised = await send('₹800')
  assert.equal(revised.cart.items[0].quantity, 2)
  assert(revised.approval)
  const confirmed = await send('haan')
  assert.equal(confirmed.orders.length, 1)
  const tracked = await send('mera order kahan hai')
  assert.equal(tracked.turns.at(-1)?.order?.order_id, confirmed.orders[0].order_id)
  const cancelled = await send('mera order cancel kar do')
  assert.equal(cancelled.orders[0].status, 'CANCELLED')
})
test('a follow-up preserves query, quantity and cap and sorts across restaurants', async () => {
  const send = await session()
  const first = await send('show me dosa for two under ₹800')
  assert(first.turns.at(-1)?.options?.length)
  const cheaper = await send('cheaper please')
  const options = cheaper.turns.at(-1)!.options!
  assert(options.length >= 2)
  for (const [i, d] of options.entries()) {
    assert.match(d.name, /dosa/i)
    assert(d.price * 2 < 800)
    if (i) assert(d.price >= options[i - 1].price)
  }
  const added = await send('add the first one')
  assert.equal(added.cart.items[0].quantity, 2)
  assert.equal(added.cart.total, options[0].price * 2)
})
test('a missing dish and a shellfish conflict only offer matching alternatives', async () => {
  const send = await session(base, { diet: 'nonveg', city: 'Chennai', allergens: ['shellfish'] })
  const response = await send('order prawn curry under ₹400')
  assert.equal(response.cart.total, 0)
  assert(!response.approval)
  const options = response.turns.at(-1)!.options!
  assert(options.length > 0)
  for (const d of options) assert(d.price < 400 && !d.allergens.includes('shellfish'))
  const no = await send('no')
  assert.equal(no.orders.length, 0)
})
test('Groq SDK with fixture transport supplies real MCP results, isolated context and usage', async () => {
  const send = await session(mockBase)
  reply = {
    action: 'search',
    query: 'idli',
    quantity: null,
    sort: null,
    limits: { max_total: null, veg: null },
  }
  const result = await send('Something steamed from the south, please')
  assert.equal(result.mode, 'groq')
  const last = result.turns.at(-1)!
  assert.equal(last.usage?.inputTokens, 120)
  assert.equal(last.usage.outputTokens, 42)
  assert(last.usage.estimatedUsd! > 0)
  assert.match(last.options![0].name, /idli/i)
  const preview = await send('first')
  assert(preview.approval)
  const calls = requests.length
  const decline = await send('decline')
  assert.equal(decline.orders.length, 0)
  assert.equal(requests.length, calls)
  await send('other options')
  const outgoing = requests.at(-1)!
  assert.match(outgoing, /idli/i)
  assert.doesNotMatch(outgoing, /Private Place|Bearer |confirmation_id|test-only/)
  assert(!outgoing.includes(preview.approval))
})
test('model cannot invent checkout permission, loosen an active budget or authorize an unsafe substitution', async () => {
  const send = await session(mockBase)
  reply = { action: 'order', query: 'dosa', limits: { max_total: 5000 } }
  const a = await send('show dosa under ₹300')
  assert.equal(a.limits.max_total, 299)
  assert.equal(a.cart.total, 0)
  const b = await send('more options')
  assert.equal(b.limits.max_total, 299)
  reply = { action: 'place_order', limits: {} }
  const before = requests.length
  const c = await send('I might buy one')
  assert.equal(requests.length, before + 1)
  assert(!c.approval && !c.orders.length && !c.cart.items.length)
  assert(c.turns.at(-1)?.usage?.error)
})
test('provider failures are visible, never retried and leave the cart alone', async () => {
  const send = await session(mockBase)
  try {
    for (const [code, reason] of [
      [401, 'authentication'],
      [429, 'rate_limit'],
      [503, 'unavailable'],
    ] as const) {
      const before = requests.length
      status = code
      const result = await send('order a dosa')
      assert.equal(requests.length, before + 1)
      assert.equal(result.turns.at(-1)?.usage?.error, reason)
      assert.equal(result.cart.total, 0)
      assert(!result.approval)
      assert.doesNotMatch(result.turns.at(-1)!.text, /synthetic provider error/)
    }
  } finally {
    status = 200
  }
})

test('a vague request cannot be turned into an order by a provider guess', async () => {
  const send = await session(mockBase)
  reply = { action: 'order', query: 'chole', limits: {} }
  const result = await send('get me something tasty')
  assert.equal(result.cart.total, 0)
  assert.equal(result.turns.at(-1)?.text.split('?').length, 2)
  assert(!result.approval)
})
