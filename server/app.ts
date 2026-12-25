import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { ZodError } from 'zod'
import { authenticate, login, register, updateProfile } from './auth/index.ts'
import { tools, type ToolName } from './commerce/tools.ts'
import type { Database } from './db/index.ts'
import { AppError } from './errors.ts'
import { handleMcp } from './mcp.ts'
import { chat } from './genie/chat.ts'
import type { Planner } from './genie/model.ts'

export function createApp(db: Database, now = Date.now, planner?: Planner, env = process.env) {
  const app = express()
  app.disable('x-powered-by')
  const render = env.RENDER === 'true'
  const frontend =
    env.PUBLIC_ORIGIN?.trim().replace(/\/+$/, '') ||
    (render ? 'https://eatwithtwiggy.vercel.app' : '')
  if (render) app.set('trust proxy', 1)
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.vary('Origin')
    const origin = req.get('origin')
    const allowed = frontend || 'http://' + req.get('host')
    if (origin && origin !== allowed) throw new AppError('ORIGIN', 'Origin is not allowed.', 403)
    // Browser preflights carry no bearer token. Actual requests still require authentication.
    if (origin && req.path.startsWith('/api/')) {
      res.set('Access-Control-Allow-Origin', allowed)
      if (req.method === 'OPTIONS') {
        res.set('Access-Control-Allow-Methods', 'GET, POST, PUT')
        res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        res.set('Access-Control-Max-Age', '600')
        return res.sendStatus(204)
      }
    }
    next()
  })
  app.use(express.json({ limit: '64kb' }))
  app.use('/mcp', (req, res, next) => {
    if (render) {
      const start = Date.now()
      // Log only transport health, never credentials, arguments or user content.
      res.once('close', () =>
        console.info(
          'MCP',
          req.method,
          res.writableFinished ? res.statusCode : 'interrupted',
          Date.now() - start,
          'ms',
        ),
      )
    }
    next()
  })
  if (render) app.get('/', (_req, res) => res.redirect(302, frontend))
  else app.use(express.static('dist'))
  app.get('/ping', (_req, res) => res.json({ status: 'ok' }))
  app.get('/health', async (_req, res) => {
    await db.query('SELECT 1')
    res.json({ status: 'ok' })
  })

  const authLimit = rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  })
  const evalLimit = rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
  })
  app.post('/api/eval/token', evalLimit, async (req, res) => {
    res.json(await register(db, req.body, 'evaluator'))
  })
  app.post('/api/auth/guest', authLimit, async (req, res) => {
    res.json(await register(db, req.body, 'guest'))
  })
  app.post('/api/auth/signup', authLimit, async (req, res) => {
    res.status(201).json(await register(db, req.body, 'account', req.get('authorization')))
  })
  app.post('/api/auth/login', authLimit, async (req, res) => {
    res.json(await login(db, req.body, req.get('authorization')))
  })

  app.use(['/api', '/mcp'], async (req, res, next) => {
    res.locals.user = await authenticate(db, req.get('authorization'))
    next()
  })
  app.post('/api/auth/logout', async (_req, res) => {
    await db.query('DELETE FROM sessions WHERE digest=$1', [res.locals.user.digest])
    res.sendStatus(204)
  })
  app.get('/api/profile', (_req, res) => {
    res.json(res.locals.user.profile)
  })
  app.put('/api/profile', async (req, res) => {
    res.json(await updateProfile(db, res.locals.user.id, req.body))
  })

  app.get('/api/chat', chat(db, planner, now))
  app.post(
    '/api/chat',
    rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }),
    chat(db, planner, now),
  )
  const commerce =
    (name: ToolName): RequestHandler =>
    async (req, res) => {
      res.json(await tools[name].run(db, res.locals.user, now, req.body ?? {}))
    }
  app.post('/api/restaurants/search', commerce('search_restaurants'))
  app.get('/api/restaurants/:restaurant_id/menu', async (req, res) => {
    res.json(await tools.get_menu.run(db, res.locals.user, now, req.params))
  })
  app.post('/api/cart', commerce('add_to_cart'))
  app.get('/api/cart', commerce('view_cart'))
  app.post('/api/orders/preview', commerce('preview_order'))
  app.post('/api/orders', commerce('place_order'))
  app.post('/api/orders/track', commerce('track_order'))
  app.post('/api/orders/cancel', commerce('cancel_order'))

  app.post('/mcp', async (req, res) => {
    await handleMcp(req, res, db, res.locals.user, now)
  })
  app.all('/mcp', (_req, res) => {
    res.set('Allow', 'POST').sendStatus(405)
  })
  const handleError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof ZodError) {
      res
        .status(400)
        .json({ error: 'INVALID_INPUT', fields: error.issues.map((i) => i.path.join('.')) })
    } else if (error instanceof AppError) {
      if (error.status === 401) res.set('WWW-Authenticate', 'Bearer')
      res.status(error.status).json({ error: error.code, message: error.message })
    } else if (error?.status === 400 || error?.status === 413) {
      res.status(error.status).json({ error: 'INVALID_BODY' })
    } else {
      res.status(500).json({ error: 'INTERNAL_ERROR' })
    }
  }
  app.use(handleError)
  return app
}
