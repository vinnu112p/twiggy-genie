import { createApp } from './app.ts'
import { connect, prepare } from './db/index.ts'
import { createPlanner } from './genie/model.ts'

const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST ?? '127.0.0.1'
const db = await connect(process.env.DATABASE_URL)
await prepare(db)
const planner = createPlanner(process.env)
const server = createApp(db, Date.now, planner).listen(port, host, () => {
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
