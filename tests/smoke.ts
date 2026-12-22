import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { tools } from '../server/commerce/tools.ts'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:3000')
const response = await fetch(new URL('/api/eval/token', base), {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ diet: 'veg', city: 'Bengaluru', allergens: ['peanut'], budget: 500 }),
})
assert(response.ok, 'Token request returned HTTP ' + response.status)
const { token } = await response.json()
const client = new Client({ name: 'twiggy-smoke', version: '1.0.0' })
try {
  await client.connect(
    new StreamableHTTPClientTransport(new URL('/mcp', base), {
      requestInit: { headers: { Authorization: 'Bearer ' + token } },
    }),
  )
  const listed = await client.listTools()
  assert.deepEqual(listed.tools.map((t) => t.name).sort(), Object.keys(tools).sort())
  const result = await client.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R001' } })
  const menu = tools.get_menu.outputSchema.parse(result.structuredContent)
  const first = menu.dishes.find((d) => d.id === 'D0001')
  assert.equal(first?.price, 343)
  console.log(
    'Connected to',
    base.origin,
    '·',
    listed.tools.length,
    'tools ·',
    menu.restaurant.id,
    '·',
    menu.dishes.length,
    'dishes ·',
    first.id,
    first.name,
    '₹' + first.price,
  )
} finally {
  await client.close()
}
