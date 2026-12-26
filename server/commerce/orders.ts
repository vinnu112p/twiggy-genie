import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Profile } from '../auth/index.ts'
import type { Query } from '../db/index.ts'
import { AppError } from '../errors.ts'
import {
  blocked,
  destination,
  travel,
  limitsSchema,
  restricted,
  type Dish,
  type Restaurant,
} from './catalogue.ts'

type Basket = { version: number; quantities: Record<string, number> }
export type Context = {
  query: Query
  userId: string
  profile: Profile
  now: () => number
  guest: boolean
}
const dishId = z.string().regex(/^D\d{4}$/)
export const editInput = z.strictObject({
  limits: limitsSchema.optional(),
  dish_id: dishId,
  quantity: z.int().min(1).max(100).optional(),
  action: z.enum(['add', 'set', 'remove', 'swap']).optional(),
  replace_dish_id: dishId.optional().describe('For swap, the existing item to replace.'),
})
export const cartOutput = z.object({
  restaurant_id: z.string().nullable(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.int(),
      unit_price: z.int(),
      subtotal: z.int(),
      blocked_reason: z.string().nullable(),
    }),
  ),
  total: z.int(),
  eta_minutes: z.int(),
  estimated_from_city: z.boolean(),
  above_budget: z.boolean(),
  requires_second_confirmation: z.boolean(),
})
type Cart = z.infer<typeof cartOutput>
export const previewInput = z.strictObject({ limits: limitsSchema.optional() })
export const previewOutput = cartOutput.extend({
  confirmation_id: z.uuid(),
  expires_at: z.string(),
  city: z.string(),
  address: z.string().nullable(),
})
export const placeInput = z.strictObject({
  confirmation_id: z.uuid(),
  challenge: z
    .uuid()
    .optional()
    .describe('One-use code returned for totals over ₹2,000 after first approval.'),
})
export const orderInput = z.strictObject({ order_id: z.uuid() })
export const orderOutput = z.object({
  order_id: z.uuid(),
  total: z.int(),
  placed_at: z.string(),
  status: z.enum(['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']),
})
export const placeOutput = z.object({
  status: z.enum(['PLACED', 'SECOND_CONFIRMATION_REQUIRED']),
  total: z.int(),
  order_id: z.uuid().optional(),
  challenge: z.uuid().optional(),
})

async function lockCart(c: Context) {
  const [basket] = await c.query<Basket>('SELECT * FROM carts WHERE user_id=$1 FOR UPDATE', [
    c.userId,
  ])
  return basket
}

async function summarize(
  c: Context,
  basket: Basket,
  validate: boolean,
  limits?: z.infer<typeof limitsSchema>,
): Promise<Cart> {
  const ids = Object.keys(basket.quantities)
  const rows = ids.length
    ? await c.query<{ r: Restaurant; d: Dish }>(
        `
    SELECT row_to_json(r) r, row_to_json(d) d FROM restaurants r JOIN dishes d ON d.restaurant_id=r.id
    WHERE d.id IN (SELECT jsonb_array_elements_text($1::jsonb)) ORDER BY d.id FOR SHARE OF r,d`,
        [JSON.stringify(ids)],
      )
    : []
  if (rows.length !== ids.length) throw new AppError('NOT_FOUND', 'Dish not found.', 404)
  const restaurant = rows[0]?.r
  let prep = 0
  const items = rows.map(({ r, d }) => {
    const blocked_reason = blocked(r, d, restricted(c.profile, limits))
    if (validate && blocked_reason)
      throw new AppError(blocked_reason, 'This dish is unavailable or conflicts with the profile.')
    if (r.id !== restaurant.id)
      throw new AppError('MIXED_CART', 'Choose a single restaurant for delivery.')
    const quantity = basket.quantities[d.id]
    prep = Math.max(prep, d.prep_minutes)
    return {
      dish_id: d.id,
      name: d.name,
      quantity,
      unit_price: d.price,
      subtotal: d.price * quantity,
      blocked_reason,
    }
  })
  const total = items.reduce((sum, item) => sum + item.subtotal, 0)
  const eta_minutes = restaurant
    ? prep + travel(restaurant, await destination(c.query, c.profile))
    : 0
  if (validate && limits?.max_total !== undefined && total > limits.max_total)
    throw new AppError('OVER_LIMIT', 'This edit exceeds your spending limit.')
  if (validate && limits?.max_eta_minutes && eta_minutes > limits.max_eta_minutes)
    throw new AppError('ETA_LIMIT', 'This edit exceeds your delivery time.')
  return {
    restaurant_id: restaurant?.id ?? null,
    items,
    total,
    eta_minutes,
    estimated_from_city: !c.profile.location,
    above_budget: total > c.profile.budget,
    requires_second_confirmation: total > 2000,
  }
}

export async function viewCart(c: Context) {
  return summarize(c, await lockCart(c), false)
}

export async function transferGuestCart(
  query: Query,
  guestId: string,
  userId: string,
  limits: unknown,
) {
  const [{ profile }] = await query<{ profile: Profile }>(
    'SELECT profile FROM users WHERE id=$1 FOR SHARE',
    [userId],
  )
  const [source] = await query<Basket>('SELECT * FROM carts WHERE user_id=$1 FOR UPDATE', [guestId])
  if (!Object.keys(source.quantities).length) return false
  const account = { query, userId, profile, guest: false, now: Date.now }
  const cart = await lockCart(account)
  if (Object.keys(cart.quantities).length)
    throw new AppError(
      'CART_CONFLICT',
      'Your account already has a cart. Both carts are unchanged.',
      409,
    )
  try {
    await summarize(account, source, true, limitsSchema.parse(limits))
  } catch (error) {
    if (!(error instanceof AppError)) throw error
    throw new AppError(
      'CART_CONFLICT',
      'These items no longer match your delivery or food preferences. Edit your guest cart to continue.',
      409,
    )
  }
  await query('UPDATE carts SET quantities=$1, version=version+1 WHERE user_id=$2', [
    JSON.stringify(source.quantities),
    userId,
  ])
  await query("UPDATE carts SET quantities='{}', version=version+1 WHERE user_id=$1", [guestId])
  return true
}

export async function editCart(c: Context, input: z.infer<typeof editInput>) {
  const basket = await lockCart(c)
  const lines = basket.quantities
  const { action = 'add', dish_id: id, quantity, replace_dish_id: old } = input
  if (action !== 'swap' && old)
    throw new AppError('INVALID_EDIT', 'Only swaps take a replacement ID.')
  if (action === 'remove') {
    if (!lines[id]) throw new AppError('NOT_IN_CART', 'The item is not in your cart.')
    delete lines[id]
  } else if (action === 'swap') {
    if (!old || !lines[old] || lines[id])
      throw new AppError('INVALID_SWAP', 'Choose an existing item and a new dish.')
    lines[id] = quantity ?? lines[old]
    delete lines[old]
  } else {
    lines[id] = (action === 'set' ? 0 : (lines[id] ?? 0)) + (quantity ?? 1)
    if (lines[id] > 100) throw new AppError('QUANTITY', 'Maximum quantity per dish is 100.')
  }
  // Removing a blocked item must remain possible even if another line is also blocked.
  const cart = await summarize(c, basket, action !== 'remove', input.limits)
  await c.query('UPDATE carts SET quantities=$1, version=version+1 WHERE user_id=$2', [
    JSON.stringify(lines),
    c.userId,
  ])
  return cart
}

export async function preview(c: Context, input: z.infer<typeof previewInput>) {
  const basket = await lockCart(c)
  const cart = await summarize(c, basket, true, input.limits)
  if (!cart.items.length) throw new AppError('EMPTY_CART', 'Add something first.')
  const id = randomUUID()
  const expires = c.now() + 300000
  await c.query(
    `INSERT INTO previews(id,user_id,version,snapshot,expires_ms) VALUES ($1,$2,$3,$4,$5)`,
    [id, c.userId, basket.version, JSON.stringify(cart), expires],
  )
  return {
    ...cart,
    confirmation_id: id,
    expires_at: new Date(expires).toISOString(),
    city: c.profile.city,
    address: c.profile.address ?? null,
  }
}

type PreviewRow = {
  version: number
  consumed: boolean
  expires_ms: number
  challenge: string | null
}
export async function place(
  c: Context,
  input: z.infer<typeof placeInput>,
): Promise<z.infer<typeof placeOutput>> {
  if (c.guest)
    throw new AppError('SIGN_IN_REQUIRED', 'Sign in or create an account to place an order.', 403)
  const basket = await lockCart(c)
  const id = input.confirmation_id
  const [record] = await c.query<PreviewRow>(
    'SELECT * FROM previews WHERE user_id=$1 AND id=$2 FOR UPDATE',
    [c.userId, id],
  )
  if (
    !record ||
    record.consumed ||
    record.version !== basket.version ||
    record.expires_ms <= c.now()
  )
    throw new AppError('INVALID_PREVIEW', 'Preview is unavailable. Review the cart again.', 409)
  const cart = await summarize(c, basket, true)
  // Compare by value using jsonb so object key ordering cannot invalidate a valid preview.
  const [check] = await c.query<{ same: boolean }>(
    'SELECT snapshot=$1::jsonb AS same FROM previews WHERE id=$2',
    [JSON.stringify(cart), id],
  )
  if (!check.same)
    throw new AppError('CART_CHANGED', 'Prices or delivery details have changed.', 409)
  if (cart.requires_second_confirmation) {
    if (!record.challenge) {
      const challenge = randomUUID()
      await c.query('UPDATE previews SET challenge=$1 WHERE id=$2', [challenge, id])
      return { status: 'SECOND_CONFIRMATION_REQUIRED', total: cart.total, challenge }
    }
    if (input.challenge !== record.challenge)
      throw new AppError('APPROVAL_REQUIRED', 'Confirm the high total separately.', 409)
  }
  const order_id = randomUUID()
  const now = c.now()
  if (record.expires_ms <= now) throw new AppError('INVALID_PREVIEW', 'Preview expired.', 409)
  await c.query('UPDATE previews SET consumed=true WHERE id=$1', [id])
  const snapshot = {
    ...cart,
    city: c.profile.city,
    address: c.profile.address,
    location: c.profile.location,
  }
  await c.query(
    'INSERT INTO orders(id,user_id,preview_id,snapshot,placed_ms) VALUES ($1,$2,$3,$4,$5)',
    [order_id, c.userId, id, JSON.stringify(snapshot), now],
  )
  await c.query("UPDATE carts SET quantities='{}', version=version+1 WHERE user_id=$1", [c.userId])
  return { status: 'PLACED', total: cart.total, order_id }
}

type StoredOrder = { id: string; snapshot: Cart; placed_ms: number; cancelled: boolean }

export async function recentOrders(query: Query, userId: string, now = Date.now()) {
  const orders = await query<StoredOrder>(
    'SELECT * FROM orders WHERE user_id=$1 ORDER BY placed_ms DESC LIMIT 10',
    [userId],
  )
  return orders.map((row) => orderSummary(row, now))
}

export async function order(
  c: Context,
  id: string,
  cancel: boolean,
): Promise<z.infer<typeof orderOutput>> {
  const [row] = await c.query<StoredOrder>(
    'SELECT * FROM orders WHERE id=$1 AND user_id=$2 FOR UPDATE',
    [id, c.userId],
  )
  if (!row) throw new AppError('NOT_FOUND', 'Order not found.', 404)
  const now = c.now()
  if (cancel && !row.cancelled) {
    if (now - row.placed_ms >= 45000)
      throw new AppError('TOO_LATE', 'Preparation has already started.', 409)
    await c.query('UPDATE orders SET cancelled=true WHERE id=$1', [id])
    row.cancelled = true
  }
  return orderSummary(row, now)
}

function orderSummary(row: StoredOrder, now: number): z.infer<typeof orderOutput> {
  const seconds = (now - row.placed_ms) / 1000
  const status = row.cancelled
    ? 'CANCELLED'
    : seconds < 15
      ? 'PLACED'
      : seconds < 45
        ? 'ACCEPTED'
        : seconds < 90
          ? 'PREPARING'
          : seconds < 150
            ? 'OUT_FOR_DELIVERY'
            : 'DELIVERED'
  return {
    order_id: row.id,
    status,
    total: row.snapshot.total,
    placed_at: new Date(row.placed_ms).toISOString(),
  }
}
