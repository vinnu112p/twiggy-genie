import { z } from 'zod'
import type { Database } from '../db/index.ts'
import type { Identity, Profile } from '../auth/index.ts'
import { menu, menuInput, menuOutput, search, searchInput, searchOutput } from './catalogue.ts'
import {
  cartOutput,
  editCart,
  editInput,
  order,
  orderInput,
  orderOutput,
  place,
  placeInput,
  placeOutput,
  preview,
  previewInput,
  previewOutput,
  viewCart,
  type Context,
} from './orders.ts'

function tool<I extends z.ZodObject, O extends z.ZodObject>(
  description: string,
  readOnly: boolean,
  inputSchema: I,
  outputSchema: O,
  execute: (c: Context, input: z.output<I>) => Promise<z.output<O>>,
) {
  return {
    description,
    readOnly,
    inputSchema,
    outputSchema,
    async run(db: Database, { id: userId, guest }: Identity, now: () => number, args: unknown) {
      const input = inputSchema.parse(args)
      return db.transaction(async (query) => {
        // Read the latest profile under a shared lock before touching the cart.
        const [{ profile }] = await query<{ profile: Profile }>(
          'SELECT profile FROM users WHERE id=$1 FOR SHARE',
          [userId],
        )
        const result = await execute({ query, userId, profile, now, guest }, input)
        return outputSchema.parse(result)
      })
    },
  }
}

const empty = z.strictObject({})
export const tools = {
  search_restaurants: tool(
    'Find open restaurants in the profile city with matching eligible dishes. Prices in INR. Defaults to the profile budget.',
    true,
    searchInput,
    searchOutput,
    (c, f) => search(c.query, c.profile, f),
  ),
  get_menu: tool(
    'List menu items with prices, ETA and reasons for ineligibility. Example restaurant_id R001.',
    true,
    menuInput,
    menuOutput,
    (c, f) => menu(c.query, c.profile, f.restaurant_id),
  ),
  add_to_cart: tool(
    'Add a dish by ID, set its quantity, remove it or swap an existing line. Changes invalidate approvals.',
    false,
    editInput,
    cartOutput,
    editCart,
  ),
  view_cart: tool(
    'Read the current cart with INR totals, eligibility and estimated delivery minutes.',
    true,
    empty,
    cartOutput,
    viewCart,
  ),
  preview_order: tool(
    'Check the cart and return a five-minute confirmation_id and summary for user review. No order is placed.',
    false,
    previewInput,
    previewOutput,
    preview,
  ),
  place_order: tool(
    'Place the approved preview. Totals over ₹2,000 return a challenge for separate user approval before a second call.',
    false,
    placeInput,
    placeOutput,
    place,
  ),
  track_order: tool(
    'Get current status for an order belonging to this account.',
    true,
    orderInput,
    orderOutput,
    (c, f) => order(c, f.order_id, false),
  ),
  cancel_order: tool(
    'Cancel an owned order before preparation starts.',
    false,
    orderInput,
    orderOutput,
    (c, f) => order(c, f.order_id, true),
  ),
}
export type ToolName = keyof typeof tools
