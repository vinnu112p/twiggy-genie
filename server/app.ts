import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import { ZodError } from 'zod'
import {
  authenticate,
  checkSignupContact,
  login,
  register,
  updateProfile,
  getAccount,
  updateAccount,
} from './auth/index.ts'
import { tools, type ToolName } from './commerce/tools.ts'
import type { Database } from './db/index.ts'
import { AppError } from './errors.ts'
import { handleMcp } from './mcp.ts'
import { chat } from './genie/chat.ts'
import type { Planner } from './genie/model.ts'
import { connectionOwner, connections } from './auth/connections.ts'
import { randomUUID } from 'node:crypto'

export function createApp(
  db: Database,
  now = Date.now,
  planner?: Planner,
  env = process.env,
  notify?: () => Promise<void>,
) {
  const app = express()
  app.disable('x-powered-by')
  const render = env.RENDER === 'true'
  const frontend =
    env.PUBLIC_ORIGIN?.trim().replace(/\/+$/, '') ||
    (render ? 'https://eatwithtwiggy.vercel.app' : '')
  if (render) app.set('trust proxy', 1)
  app.use((req, res, next) => {
    const requestId = randomUUID()
    const start = Date.now()
    res.set({
      'X-Request-ID': requestId,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    })
    if (render) {
      res.set('Strict-Transport-Security', 'max-age=31536000')
      res.once('close', () =>
        console.info(
          JSON.stringify({
            requestId,
            method: req.method,
            route: req.route?.path ?? 'other',
            status: res.writableFinished ? res.statusCode : 499,
            ms: Date.now() - start,
          }),
        ),
      )
    }
    res.set('Cache-Control', 'no-store')
    res.vary('Origin')
    const origin = req.get('origin')
    const allowed = frontend || 'http://' + req.get('host')
    if (origin && origin !== allowed) throw new AppError('ORIGIN', 'Origin is not allowed.', 403)
    // Browser preflights carry no bearer token. Actual requests still require authentication.
    if (origin && req.path.startsWith('/api/')) {
      res.set('Access-Control-Allow-Origin', allowed)
      if (req.method === 'OPTIONS') {
        res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE')
        res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        res.set('Access-Control-Max-Age', '600')
        return res.sendStatus(204)
      }
    }
    next()
  })
  app.use(express.json({ limit: '64kb' }))
  if (render) app.get('/', (_req, res) => res.redirect(302, frontend))
  else app.use(express.static('dist'))
  app.get('/ping', (_req, res) => res.json({ status: 'ok' }))
  app.get(['/health', '/ready'], async (_req, res) => {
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
    res
      .status(201)
      .json(await register(db, req.body, 'account', req.get('authorization'), !!notify))
    void notify?.()
  })
  app.post('/api/auth/login', authLimit, async (req, res) => {
    res.json(await login(db, req.body, req.get('authorization')))
  })

  app.use(['/api', '/mcp'], async (req, res, next) => {
    const header = req.get('authorization')
    const connector = req.baseUrl === '/mcp' && header?.match(/^Bearer (mcp_[A-Za-z0-9_-]{43})$/i)
    res.locals.user = connector
      ? await connectionOwner(db, connector[1], req.body)
      : await authenticate(db, header)
    next()
  })
  app.post(
    '/api/auth/signup/check',
    authLimit,
    rateLimit({
      windowMs: 60_000,
      limit: 6,
      keyGenerator: (_req, res) => res.locals.user.id,
      legacyHeaders: false,
    }),
    async (req, res) => {
      if (!res.locals.user.guest)
        throw new AppError('INVALID_GUEST', 'Start a guest session to register.', 403)
      await checkSignupContact(db.query, req.body)
      res.sendStatus(204)
    },
  )
  connections(app, db)
  app.post('/api/auth/logout', async (_req, res) => {
    await db.query('DELETE FROM sessions WHERE digest=$1', [res.locals.user.digest])
    res.sendStatus(204)
  })
  app.get('/api/account', async (_req, res) => {
    res.json(await getAccount(db, res.locals.user.id))
  })
  app.put('/api/account', authLimit, async (req, res) => {
    res.json(await updateAccount(db, res.locals.user.id, req.body))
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
    rateLimit({
      windowMs: 60_000,
      limit: 45,
      keyGenerator: (_req, res) => res.locals.user.id,
      legacyHeaders: false,
    }),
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
