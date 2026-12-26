import { argon2, createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'
import type { Database, Query } from '../db/index.ts'
import { AppError } from '../errors.ts'
import { recentOrders, transferGuestCart } from '../commerce/orders.ts'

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

const mobileNumber = z
  .string()
  .trim()
  .max(24)
  .transform((s) => s.replace(/[ ()-]/g, '').replace(/^(?:\+91|91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/))
const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(8).max(128),
})
const accountName = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[\p{L}\p{M} .'’-]+$/u)
const signup = credentials.extend({
  name: accountName,
  mobile: mobileNumber.optional(),
  profile: profileSchema.extend({ address: z.string().trim().min(3).max(250) }),
})
const signIn = z.union([
  credentials,
  credentials.omit({ email: true }).extend({ mobile: mobileNumber }),
])
const signupContact = signup.pick({ email: true, mobile: true })

// The first screen gives early feedback. The unique constraints still settle concurrent signups.
export async function checkSignupContact(query: Query, body: unknown) {
  const { email, mobile } = signupContact.parse(body)
  const [used] = await query<{ email: boolean; mobile: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM users WHERE email=$1) AS email,
            EXISTS (SELECT 1 FROM users WHERE mobile=$2) AS mobile`,
    [email, mobile ?? null],
  )
  if (used.email)
    throw new AppError(
      'EMAIL_REGISTERED',
      'This email is already registered. Sign in or use a different email.',
      409,
    )
  if (used.mobile)
    throw new AppError(
      'MOBILE_REGISTERED',
      'This mobile number is already registered. Sign in or use a different number.',
      409,
    )
}

const legacyHash = promisify(scrypt)
const derive = promisify(argon2)
function passwordKey(message: string, nonce: string) {
  return derive('argon2id', {
    message,
    nonce,
    memory: 19456,
    passes: 2,
    parallelism: 1,
    tagLength: 32,
  })
}
async function passwordHash(password: string) {
  const salt = randomBytes(16).toString('hex')
  return 'argon2id:' + salt + ':' + (await passwordKey(password, salt)).toString('hex')
}
export const digest = (token: string) => createHash('sha256').update(token).digest('hex')

type Kind = 'guest' | 'account' | 'evaluator'
export type Identity = { id: string; guest: boolean }

// Only the server sets the session class. The bearer stays opaque to callers.
async function session(query: Query, id: string, kind: Kind, guestHeader?: string) {
  const token = randomBytes(32).toString('base64url')
  const key = (kind === 'guest' ? 'guest:' : '') + digest(token)
  const hours = kind === 'account' ? 168 : 24
  await query('INSERT INTO sessions(digest,user_id,expires_at) VALUES ($1,$2,$3)', [
    key,
    id,
    new Date(Date.now() + hours * 3600000).toISOString(),
  ])
  if (kind !== 'account') return { token }
  const limits = guestHeader ? await claimGuest(query, id, guestHeader) : undefined
  const orders = await recentOrders(query, id)
  if (limits || orders.length) {
    // Restore only the account's own orders. Guest approvals never cross sessions.
    await query('INSERT INTO conversations(session_digest,state) VALUES ($1,$2)', [
      key,
      JSON.stringify({ turns: [], orders, limits: limits ?? {} }),
    ])
  }
  return { token, transferred: !!limits }
}

async function claimGuest(query: Query, id: string, guestHeader: string) {
  const guest = await authenticate({ query }, guestHeader)
  if (!guest.guest) throw new AppError('INVALID_GUEST', 'Only guest carts can transfer.', 403)
  const [saved] = await query<{ limits: unknown }>(
    "SELECT state->'limits' AS limits FROM conversations WHERE session_digest=$1",
    [guest.digest],
  )
  const removed = await query('DELETE FROM sessions WHERE digest=$1 RETURNING user_id', [
    guest.digest,
  ])
  if (!removed.length) throw new AppError('UNAUTHORIZED', 'Guest session expired.', 401)
  const limits = saved?.limits ?? {}
  return (await transferGuestCart(query, guest.id, id, limits)) ? limits : undefined
}

export async function register(
  db: Database,
  body: unknown,
  kind: Kind,
  guestHeader?: string,
  welcome = false,
) {
  const account = kind === 'account' ? signup.parse(body) : undefined
  const profile = account?.profile ?? profileSchema.parse(body)
  const password = account ? await passwordHash(account.password) : null
  return db.transaction(async (query) => {
    const id = randomUUID()
    const inserted = await query(
      `INSERT INTO users(id,email,password_hash,profile,full_name,mobile)
      VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`,
      [
        id,
        account?.email ?? null,
        password,
        JSON.stringify(profile),
        account?.name ?? null,
        account?.mobile ?? null,
      ],
    )
    if (!inserted.length) {
      if (account) await checkSignupContact(query, { email: account.email, mobile: account.mobile })
      throw new AppError('ACCOUNT_CONFLICT', 'Registration changed. Please try again.', 409)
    }
    if (account && welcome) await query('INSERT INTO welcome_emails(user_id) VALUES ($1)', [id])
    await query('INSERT INTO carts(user_id) VALUES ($1)', [id])
    return session(query, id, kind, guestHeader)
  })
}

export async function login(db: Database, body: unknown, guestHeader?: string) {
  const input = signIn.parse(body)
  const [user] = await db.query<{ id: string; password_hash: string }>(
    'SELECT id,password_hash FROM users WHERE email=$1 OR mobile=$2',
    ['email' in input ? input.email : null, 'mobile' in input ? input.mobile : null],
  )
  const { matches, legacy } = await checkPassword(input.password, user?.password_hash)
  if (!matches || !user)
    throw new AppError('LOGIN_FAILED', 'Invalid email, mobile number or password.', 401)
  const upgrade = legacy ? await passwordHash(input.password) : null
  return db.transaction(async (query) => {
    if (upgrade)
      await query('UPDATE users SET password_hash=$1 WHERE id=$2 AND password_hash=$3', [
        upgrade,
        user.id,
        user.password_hash,
      ])
    return session(query, user.id, 'account', guestHeader)
  })
}

async function checkPassword(password: string, hash?: string) {
  const parts = hash?.split(':') ?? ['argon2id', 'unused-salt-0000', '00'.repeat(32)]
  const legacy = parts.length === 2
  const value = legacy
    ? ((await legacyHash(password, parts[0], 64)) as Buffer)
    : await passwordKey(password, parts[1])
  return { matches: timingSafeEqual(value, Buffer.from(parts.at(-1)!, 'hex')), legacy }
}

export type AccountDetails = { name: string | null; email: string; mobile: string | null }

export async function getAccount(db: Database, id: string) {
  const [account] = await db.query<AccountDetails>(
    'SELECT full_name AS name,email,mobile FROM users WHERE id=$1 AND email IS NOT NULL',
    [id],
  )
  if (!account) throw new AppError('SIGN_IN_REQUIRED', 'Sign in to manage your profile.', 403)
  return account
}

const accountUpdate = z.strictObject({
  name: accountName,
  email: credentials.shape.email,
  mobile: mobileNumber.nullable(),
  password: credentials.shape.password.optional(),
})

export async function updateAccount(db: Database, id: string, body: unknown) {
  const details = accountUpdate.parse(body)
  const [current] = await db.query<AccountDetails & { password_hash: string }>(
    'SELECT full_name AS name,email,mobile,password_hash FROM users WHERE id=$1 AND email IS NOT NULL',
    [id],
  )
  if (!current) throw new AppError('SIGN_IN_REQUIRED', 'Sign in to manage your profile.', 403)

  if (details.email !== current.email || details.mobile !== current.mobile) {
    if (
      !details.password ||
      !(await checkPassword(details.password, current.password_hash)).matches
    )
      throw new AppError(
        'PASSWORD_REQUIRED',
        'Enter your current password to change sign-in details.',
        403,
      )
  }
  try {
    const [updated] = await db.query<AccountDetails>(
      `UPDATE users SET full_name=$1, email=$2, mobile=$3
       WHERE id=$4 AND email=$5 AND mobile IS NOT DISTINCT FROM $6 AND password_hash=$7
       RETURNING full_name AS name,email,mobile`,
      [
        details.name,
        details.email,
        details.mobile,
        id,
        current.email,
        current.mobile,
        current.password_hash,
      ],
    )
    if (!updated)
      throw new AppError('ACCOUNT_CHANGED', 'Your profile changed. Reopen it and try again.', 409)
    return updated
  } catch (error) {
    if ((error as { code?: string }).code === '23505')
      throw new AppError(
        'ACCOUNT_CONFLICT',
        'This email or mobile number is already registered.',
        409,
      )
    throw error
  }
}

export async function authenticate(db: Pick<Database, 'query'>, header?: string) {
  const token = header?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1]
  if (token) {
    const [user] = await db.query<{
      id: string
      profile: Profile
      digest: string
      registered: boolean
    }>(
      `SELECT id, profile, digest, email IS NOT NULL AS registered FROM users JOIN sessions ON users.id=sessions.user_id
       WHERE digest IN ($1, 'guest:' || $1) AND expires_at>now()`,
      [digest(token)],
    )
    if (user) return { ...user, guest: user.digest.startsWith('guest:') }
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
