import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApp } from '../server/app.ts'
import { openDatabase } from '../server/db/index.ts'
import { createPlanner } from '../server/genie/model.ts'

// Concurrent requests on a warm instance share one pool. A failed first
// connection must not poison every subsequent request on that instance.
async function initialize() {
  const db = await openDatabase({ ...process.env, NODE_ENV: 'production' })
  return createApp(db, Date.now, createPlanner(process.env))
}

let application: ReturnType<typeof initialize> | undefined

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method === 'GET' && req.url?.split('?')[0] === '/ping') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end('{"status":"ok"}')
    return
  }
  application ??= initialize().catch((error) => {
    application = undefined
    throw error
  })
  try {
    const app = await application
    app(req, res)
  } catch (error) {
    console.error('Twiggy startup failed', error instanceof Error ? error.name : 'unknown')
    res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end('{"error":"SERVICE_UNAVAILABLE","message":"Unable to connect to the catalogue."}')
  }
}
