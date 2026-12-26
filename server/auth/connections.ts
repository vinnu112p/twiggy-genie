import { randomBytes, randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Express, RequestHandler } from 'express'
import type { Database } from '../db/index.ts'
import { AppError } from '../errors.ts'
import { digest } from './index.ts'

// These credentials are scoped to /mcp. They are never web sessions.
export async function connectionOwner(db: Database, bearer: string, body: unknown) {
  const init = z
    .object({
      method: z.literal('initialize'),
      params: z.object({
        clientInfo: z.object({ name: z.string().trim().min(1).max(80) }),
      }),
    })
    .safeParse(body)
  const client = init.success ? init.data.params.clientInfo.name : null
  const [row] = await db.query<{ id: string }>(
    `UPDATE mcp_connections SET last_used=now(), client_name=coalesce($2,client_name)
     WHERE digest=$1 AND expires_at>now() RETURNING user_id AS id`,
    [digest(bearer), client],
  )
  if (!row) throw new AppError('UNAUTHORIZED', 'Connection expired or revoked.', 401)
  return { id: row.id, guest: false }
}

const accountOnly: RequestHandler = (_req, res, next) => {
  if (!res.locals.user.registered)
    throw new AppError('SIGN_IN_REQUIRED', 'Sign in to manage assistants.', 403)
  next()
}
export function connections(app: Express, db: Database) {
  const path = '/api/connections'
  app.use(path, accountOnly)
  app.get(path, async (_req, res) => {
    const rows = await db.query(
      `SELECT id,label,client_name,created_at,expires_at,last_used FROM mcp_connections
       WHERE user_id=$1 AND expires_at>now() ORDER BY created_at DESC LIMIT 5`,
      [res.locals.user.id],
    )
    res.json(rows)
  })
  app.post(path, async (req, res) => {
    const { label } = z
      .strictObject({
        label: z
          .string()
          .trim()
          .min(1)
          .max(48)
          .regex(/^[\p{L}\p{M}\p{N} ._()-]+$/u),
      })
      .parse(req.body)
    const owner = res.locals.user.id
    const token = 'mcp_' + randomBytes(32).toString('base64url')
    const id = randomUUID()
    await db.transaction(async (query) => {
      await query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [owner])
      const active = await query(
        'SELECT id FROM mcp_connections WHERE user_id=$1 AND expires_at>now() LIMIT 5',
        [owner],
      )
      if (active.length >= 5)
        throw new AppError('LIMIT', 'Revoke a connection before adding another.', 409)
      await query('INSERT INTO mcp_connections(id,user_id,digest,label) VALUES ($1,$2,$3,$4)', [
        id,
        owner,
        digest(token),
        label,
      ])
    })
    res.status(201).json({ id, token })
  })
  app.delete(path + '/:id', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const deleted = await db.query(
      'DELETE FROM mcp_connections WHERE user_id=$1 AND id=$2 RETURNING id',
      [res.locals.user.id, id],
    )
    if (!deleted.length) throw new AppError('NOT_FOUND', 'Connection not found.', 404)
    res.sendStatus(204)
  })
}
