import { createApp } from './app.ts'
import { openDatabase } from './db/index.ts'
import { createPlanner } from './genie/model.ts'
import { startMailWorker } from './mail.ts'

const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST ?? (process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1')
const db = await openDatabase(process.env)
console.log('Catalogue ready:', process.env.DATABASE_URL?.trim() ? 'PostgreSQL' : 'local PGlite')
const planner = createPlanner(process.env)
const server = createApp(
  db,
  Date.now,
  planner,
  process.env,
  startMailWorker(db, process.env),
).listen(port, host, () => {
  console.log('Genie interpreter:', planner?.provider ?? 'local')
  console.log(`Twiggy Commerce is ready at http://${host}:${port}/health`)
})
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () =>
    server.close(async () => {
      await db.close()
    }),
  )
}
