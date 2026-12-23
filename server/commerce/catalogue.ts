import { z } from 'zod'
import type { Query } from '../db/index.ts'
import type { Profile } from '../auth/index.ts'
import { AppError } from '../errors.ts'

export const restaurant = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.int(),
})
export const dish = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.enum(['veg', 'egg', 'nonveg']),
  jain_friendly: z.boolean(),
  spice_level: z.int(),
  allergens: z.array(z.string()),
  price: z.int(),
  prep_minutes: z.int(),
  rating: z.number(),
})
export type Restaurant = z.infer<typeof restaurant>
export type Dish = z.infer<typeof dish>
type Point = { lat: number; lng: number }

export async function destination(query: Query, profile: Profile): Promise<Point> {
  if (profile.location) return profile.location
  const [point] = await query<Point>(
    'SELECT avg(lat) lat, avg(lng) lng FROM restaurants WHERE city=$1',
    [profile.city],
  )
  return point
}

export function travel(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lng - b.lng) * rad) / 2) ** 2
  const km = 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
  return Math.ceil((km * 60) / 20)
}

export function blocked(r: Restaurant, d: Dish, p: Profile) {
  if (r.city !== p.city) return 'OUTSIDE_CITY'
  if (!r.is_open) return 'CLOSED'
  if (p.allergens.some((a) => d.allergens.includes(a))) return 'ALLERGEN'
  if (p.diet === 'jain' && (!d.jain_friendly || d.veg_type !== 'veg')) return 'DIET'
  if (p.diet === 'veg' && d.veg_type !== 'veg') return 'DIET'
  if (p.diet === 'eggetarian' && d.veg_type === 'nonveg') return 'DIET'
  return null
}

export const menuInput = z.strictObject({ restaurant_id: z.string().regex(/^R\d{3}$/) })
export const menuOutput = z.object({
  restaurant,
  estimated_from_city: z.boolean(),
  dishes: z.array(dish.extend({ eta_minutes: z.int(), blocked_reason: z.string().nullable() })),
})

export async function menu(query: Query, profile: Profile, id: string) {
  const [r] = await query<Restaurant>('SELECT * FROM restaurants WHERE id=$1', [id])
  if (!r) throw new AppError('NOT_FOUND', 'Restaurant not found.', 404)
  const minutes = travel(r, await destination(query, profile))
  const dishes = await query<Dish>('SELECT * FROM dishes WHERE restaurant_id=$1 ORDER BY id', [id])
  return {
    restaurant: r,
    estimated_from_city: !profile.location,
    dishes: dishes.map((d) => ({
      ...d,
      eta_minutes: d.prep_minutes + minutes,
      blocked_reason: blocked(r, d, profile),
    })),
  }
}

export const limitsSchema = z.strictObject({
  max_total: z.int().nonnegative().optional(),
  max_eta_minutes: z.int().positive().optional(),
  veg: z.boolean().optional(),
  jain: z.boolean().optional(),
  exclude_allergens: z
    .array(z.enum(['dairy', 'egg', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut']))
    .optional(),
})

export function restricted(p: Profile, limits?: z.infer<typeof limitsSchema>): Profile {
  const diet = p.diet === 'jain' || limits?.jain ? 'jain' : limits?.veg ? 'veg' : p.diet
  return { ...p, diet, allergens: [...new Set([...p.allergens, ...(limits?.exclude_allergens ?? [])])] }
}

const allergen = z.enum(['dairy', 'egg', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut'])
export const searchInput = z.strictObject({
  sort_by: z.enum(['eta', 'price', 'rating']).optional(),
  query: z.string().trim().max(100).optional(),
  cuisine: z.string().trim().max(50).optional(),
  veg: z.boolean().optional(),
  jain: z.boolean().optional(),
  restaurant_id: z
    .string()
    .regex(/^R\d{3}$/)
    .optional(),
  max_price: z.int().positive().optional(),
  min_rating: z.number().min(0).max(5).optional(),
  min_spice: z.int().min(0).max(5).optional(),
  max_spice: z.int().min(0).max(5).optional(),
  max_eta_minutes: z.int().positive().optional(),
  exclude_allergens: z
    .union([z.array(allergen), allergen])
    .transform((value) => Array.isArray(value) ? value : [value])
    .optional(),
  limit: z.int().min(1).max(20).optional(),
})
export const searchOutput = z.object({
  estimated_from_city: z.boolean(),
  restaurants: z.array(
    restaurant.extend({
      matches: z.array(dish.extend({ eta_minutes: z.int() })),
    }),
  ),
})

export async function search(query: Query, p: Profile, f: z.infer<typeof searchInput>) {
  const point = await destination(query, p)
  const rows = await query<{ r: Restaurant; d: Dish }>(
    `
    SELECT row_to_json(r) r, row_to_json(d) d FROM restaurants r JOIN dishes d ON d.restaurant_id=r.id
    WHERE r.city=$1 AND r.is_open AND r.rating >= $2 AND d.price <= $3
      AND d.spice_level BETWEEN $4 AND $5 AND (NOT $6::boolean OR d.veg_type='veg')
      AND strpos(lower(r.cuisine), lower($7))>0
      AND (strpos(lower(d.name || ' ' || r.cuisine),lower($8))>0
           OR lower(r.name)=lower($8))`,
    [
      p.city,
      f.min_rating ?? 0,
      f.max_price ?? p.budget,
      f.min_spice ?? 0,
      f.max_spice ?? 5,
      f.veg ?? false,
      f.cuisine ?? '',
      f.query ?? '',
    ],
  )
  type Match = z.infer<typeof searchOutput>['restaurants'][number]
  const grouped = new Map<string, Match>()
  const effectiveProfile = restricted(p, f)
  for (const { r, d } of rows) {
    if (f.restaurant_id && r.id !== f.restaurant_id) continue
    if (blocked(r, d, effectiveProfile)) continue
    const eta_minutes = d.prep_minutes + travel(r, point)
    if (f.max_eta_minutes !== undefined && eta_minutes > f.max_eta_minutes) continue
    const group: Match = grouped.get(r.id) ?? { ...r, matches: [] }
    group.matches.push({ ...d, eta_minutes })
    grouped.set(r.id, group)
  }
  const restaurants = [...grouped.values()]
  const compare = (a: Match['matches'][number], b: Match['matches'][number]) =>
    (f.sort_by === 'price' ? a.price - b.price : f.sort_by === 'rating' ? b.rating - a.rating : 0) ||
    a.eta_minutes - b.eta_minutes ||
    b.rating - a.rating ||
    a.id.localeCompare(b.id)
  for (const group of restaurants) {
    group.matches.sort(compare)
    group.matches = group.matches.slice(0, 3)
  }
  restaurants.sort(
    (a, b) =>
      (f.sort_by && f.sort_by !== 'eta'
        ? compare(a.matches[0], b.matches[0])
        : a.matches[0].eta_minutes - b.matches[0].eta_minutes) ||
      b.rating - a.rating ||
      a.id.localeCompare(b.id),
  )
  return { estimated_from_city: !p.location, restaurants: restaurants.slice(0, f.limit ?? 10) }
}
