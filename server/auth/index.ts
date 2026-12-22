import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'
import type { Database, Query } from '../db/index.ts'
import { AppError } from '../errors.ts'

const cities = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'] as const
const tags = ['dairy', 'egg', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut'] as const
const allergen = z
  .string()
  .trim()
  .toLowerCase()
  .transform((t) => t.replace(/[ -]+/g, '_').replace(/^(peanut|tree_nut|egg)s$/, '$1'))
  .pipe(z.enum(tags))

export const profileSchema = z.strictObject({
  city: z
    .string()
    .trim()
    .toLowerCase()
    .transform((c) => (c === 'bangalore' ? 'bengaluru' : c))
    .transform((c) => cities.find((city) => city.toLowerCase() === c))
    .pipe(z.enum(cities)),
  diet: z.enum(['veg', 'eggetarian', 'jain', 'nonveg']),
  allergens: z
    .array(allergen)
    .max(20)
    .transform((list) => [...new Set(list)])
    .default([]),
  budget: z.int().positive().max(1000000).default(500),
  address: z.string().trim().min(1).max(250).optional(),
  location: z
    .strictObject({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
})
export type Profile = z.output<typeof profileSchema>

const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(8).max(128),
})
const derive = promisify(scrypt)
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

async function session(query: Query, id: string, hours: number) {
  const token = randomBytes(32).toString('base64url')
  await query('INSERT INTO sessions(digest,user_id,expires_at) VALUES ($1,$2,$3)', [
    digest(token),
    id,
    new Date(Date.now() + hours * 3600000).toISOString(),
  ])
  return { token }
}

export async function register(db: Database, body: unknown, evaluator: boolean) {
  const data = evaluator
    ? { profile: profileSchema.parse(body) }
    : credentials.extend({ profile: profileSchema }).parse(body)
  const salt = randomBytes(16).toString('hex')
  const password =
    'password' in data
      ? salt + ':' + ((await derive(data.password, salt, 64)) as Buffer).toString('hex')
      : null
  return db.transaction(async (query) => {
    const id = randomUUID()
    const inserted = await query(
      `INSERT INTO users(id,email,password_hash,profile)
      VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id`,
      [id, 'email' in data ? data.email : null, password, JSON.stringify(data.profile)],
    )
    if (!inserted.length) throw new AppError('EMAIL_IN_USE', 'This email is already registered.', 409)
    await query('INSERT INTO carts(user_id) VALUES ($1)', [id])
    return session(query, id, evaluator ? 24 : 168)
  })
}

export async function login(db: Database, body: unknown) {
  const { email, password } = credentials.parse(body)
  const [user] = await db.query<{ id: string; password_hash: string }>(
    'SELECT id, password_hash FROM users WHERE email=$1',
    [email],
  )
  const [salt, hash] = user?.password_hash.split(':') ?? ['missing', '00'.repeat(64)]
  const value = (await derive(password, salt, 64)) as Buffer
  if (!timingSafeEqual(value, Buffer.from(hash, 'hex')) || !user)
    throw new AppError('LOGIN_FAILED', 'Invalid email or password.', 401)
  return session(db.query, user.id, 168)
}

export async function authenticate(db: Database, header?: string) {
  const token = header?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1]
  if (token) {
    const [user] = await db.query<{ id: string; profile: Profile; digest: string }>(
      `SELECT id, profile, digest FROM users JOIN sessions ON users.id=sessions.user_id
       WHERE digest=$1 AND expires_at>now()`,
      [digest(token)],
    )
    if (user) return user
  }
  throw new AppError('UNAUTHORIZED', 'A valid bearer token is required.', 401)
}

export async function updateProfile(db: Database, id: string, body: unknown) {
  const profile = profileSchema.parse(body)
  await db.transaction(async (query) => {
    await query('UPDATE users SET profile=$1 WHERE id=$2', [JSON.stringify(profile), id])
    // Any profile update invalidates pending approvals, including address-only changes.
    await query('UPDATE carts SET version=version+1 WHERE user_id=$1', [id])
  })
  return profile
}
