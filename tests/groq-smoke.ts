import { once } from 'node:events'
import { strict as assert } from 'node:assert'
import { createApp } from '../server/app.ts'
import { createPlanner } from '../server/genie/model.ts'
import { connect, prepare } from '../server/db/index.ts'
import type { Event } from '../shared/chat.ts'

const planner = createPlanner(process.env)
if (planner?.provider !== 'groq') {
  console.error('Groq smoke check needs GROQ_API_KEY in .env. No network request made.')
  process.exit(1)
}
// Only synthetic data. Exercise the same HTTP and MCP paths as the browser.
const db = await connect(undefined, 'memory://')
const server = createApp(db, Date.now, planner).listen(0, '127.0.0.1')
try {
  await once(server, 'listening')
  const address = server.address()
  assert(address && typeof address !== 'string')
  const base = 'http://127.0.0.1:' + address.port
  await prepare(db)
  const login = await fetch(base + '/api/eval/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 }),
  })
  assert(login.ok)
  const { token } = await login.json()
  const response = await fetch(base + '/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify({
      message: 'Show me spicy vegetarian food under ₹300 within 30 minutes, no peanuts.',
    }),
  })
  assert(response.ok)
  const event: Event = JSON.parse((await response.text()).trim().split('\n').at(-1)!)
  assert('state' in event)
  const turn = event.state.turns.at(-1)!
  const usage = turn.usage
  assert(usage?.provider === 'groq', 'Expected the Groq provider')
  console.log('Groq request metrics', usage)
  assert(!usage.error, 'Provider returned an error. Check credentials, model access or rate limits.')
  assert(turn.calls.some((t) => t.name === 'search_restaurants' && t.ok))
  assert(turn.options?.length, 'No recommendations returned')
  for (const dish of turn.options)
    assert(
      dish.veg === 'veg' &&
        dish.price < 300 &&
        dish.eta <= 30 &&
        dish.spice >= 4 &&
        !dish.allergens.includes('peanut'),
    )
  assert(!event.state.cart.items.length && !event.state.orders.length)
  console.log(
    'Groq and MCP verified with',
    turn.options.length,
    'matching options and no cart changes.',
  )
} finally {
  server.close()
  await db.close()
}
