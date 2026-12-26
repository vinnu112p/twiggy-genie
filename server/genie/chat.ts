import { randomUUID } from 'node:crypto'
import type { RequestHandler } from 'express'
import { z } from 'zod'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createMcpServer } from '../mcp.ts'
import type { Profile } from '../auth/index.ts'
import type { Database } from '../db/index.ts'
import { tools, type ToolName } from '../commerce/tools.ts'
import { recentOrders } from '../commerce/orders.ts'
import { AppError } from '../errors.ts'
import { interpret, mergeLimits, normalize, hinglish } from './intent.ts'
import type { Planner, Plan } from './model.ts'
import type { Chat, Turn, Trace, Pick, Cart, Event, Action } from '../../shared/chat.ts'

const id = z.string().regex(/^D\d{4}$/)
const action = z.union([
  z.strictObject({ message: z.string().trim().min(1).max(500) }),
  z.strictObject({ add: id }),
  z.strictObject({ set: id, quantity: z.int().min(0).max(100) }),
  z.strictObject({ review: z.literal(true) }),
  z.strictObject({ reset: z.literal(true) }),
  z.strictObject({ decision: z.enum(['yes', 'no']), approval: z.uuid() }),
  z.strictObject({ track: z.uuid() }),
  z.strictObject({ cancel: z.uuid() }),
])
type Context = Omit<Chat, 'cart' | 'approval' | 'mode' | 'guest'> & {
  pending?: { key: string; confirmation_id: string; challenge?: string; total: number }
  choices?: Pick[]
  search?: Partial<Plan>
  language?: 'hi' | 'en'
  servings?: number
  overBudget?: { edit: Record<string, unknown>; cart: Cart }
}
type Call = <K extends ToolName>(
  name: K,
  args?: Record<string, unknown>,
) => Promise<z.output<(typeof tools)[K]['outputSchema']>>
const busy = new Set<string>()
const failures: Record<string, string> = {
  OVER_LIMIT: 'That would go over your limit. Your cart is unchanged. What budget should I use?',
  ETA_LIMIT: 'That would take longer than your delivery window. Would you like a different dish?',
  ALLERGEN: 'That conflicts with an allergy. Would you like another option?',
  DIET: 'That conflicts with your diet. Would you like a different dish?',
  TOO_LATE: 'Preparation has started, so this order can no longer be cancelled.',
  EMPTY_CART: 'Your cart is empty. What would you like to eat?',
  MIXED_CART:
    'Your cart already contains food from another restaurant. Remove those items before switching.',
  INVALID_PREVIEW: 'This review has expired or changed. Please review the cart again.',
  CART_CHANGED: 'The price or ETA changed. Please review your cart again.',
  CLOSED: 'That restaurant is closed. Try another restaurant.',
  INVALID_SWAP: 'I couldn’t swap those dishes. Your cart is unchanged.',
}

function connect(trace: (t: Trace) => void) {
  const client = new Client({ name: 'genie-web', version: '0.1.0' })
  // Use the same authenticated tools as remote clients without a second HTTP hop.
  const [transport, serverTransport] = InMemoryTransport.createLinkedPair()
  let count = 0
  const call: Call = async <K extends ToolName>(name: K, args: Record<string, unknown> = {}) => {
    if (++count > 12) throw new Error('Call limit')
    const start = Date.now()
    let ok = false
    try {
      const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 6000 })
      if (result.isError) {
        const code = Array.isArray(result.content)
          ? String(result.content[0]?.text).split(':')[0]
          : ''
        throw new AppError(
          code,
          failures[code] ?? 'That action was unavailable. Check the cart before trying again.',
        )
      }
      const data = tools[name].outputSchema.parse(result.structuredContent)
      ok = true
      return data as z.output<(typeof tools)[K]['outputSchema']>
    } finally {
      trace({ name, ms: Date.now() - start, ok })
    }
  }
  return { client, transport, serverTransport, call }
}

async function respond(
  input: Action,
  state: Context,
  turn: Turn,
  profile: Profile,
  call: Call,
  cart: Cart,
  guest: boolean,
  planner?: Planner,
): Promise<string> {
  const pending = state.pending
  delete state.pending
  const overBudget = state.overBudget
  delete state.overBudget
  const msg = 'message' in input ? input.message : ''
  const say = normalize(msg)
  if (msg && hinglish.test(msg)) state.language = 'hi'
  else if (msg && /\b(show|find|please|order something|where|give me)\b/i.test(msg))
    state.language = 'en'
  const hi = state.language === 'hi'
  turn.user = msg
  if ('reset' in input) {
    state.turns = []
    delete state.choices
    delete state.search
    delete state.language
    if (!cart.items.length) state.limits = {}
    return ''
  }
  if (
    'decision' in input ||
    /^(yes|yes please|yes,? confirm|confirm|confirm order|haan|haan[ ,]+confirm|no|no thanks|decline|nahi|nahin)$/.test(
      say,
    )
  ) {
    const approve = 'decision' in input ? input.decision === 'yes' : !/^(no|nahi|decline)/.test(say)
    turn.user = msg || (approve ? 'Yes, confirm' : 'No, go back')
    if (guest && state.turns.at(-1)?.review) {
      if (!approve) return 'Checkout stopped. Your items are still in the cart.'
      turn.signInRequired = true
      turn.review = cart
      return 'Sign in or create an account, then review your order again.'
    }
    if (!pending || ('decision' in input && pending.key !== input.approval))
      return 'There’s no current approval request. Review your cart before ordering.'
    if (!approve)
      return hi
        ? 'Order nahi kiya. Items cart mein hain.'
        : 'I’ve stopped checkout. Your items are still in the cart.'
    const result = await call('place_order', {
      confirmation_id: pending.confirmation_id,
      challenge: pending.challenge,
    })
    if (result.status === 'SECOND_CONFIRMATION_REQUIRED') {
      state.pending = { ...pending, key: randomUUID(), challenge: result.challenge }
      turn.review = cart
      if (hi)
        return 'Total ₹2,000 se zyada hai. ₹' + result.total + ' ka order dobara confirm karein?'
      return (
        'The total is above ₹2,000. Please confirm again to place this ₹' + result.total + ' order.'
      )
    }
    const order = {
      order_id: result.order_id!,
      status: 'PLACED' as const,
      total: result.total,
      placed_at: new Date().toISOString(),
    }
    state.orders = [order, ...state.orders].slice(0, 10)
    turn.order = order
    state.limits = {}
    delete state.choices
    delete state.search
    if (hi) return 'Simulated order place ho gaya! Orders mein track kar sakte hain.'
    return 'Your simulated order is placed! You can track it in Orders.'
  }
  if (
    'track' in input ||
    'cancel' in input ||
    /^(track|cancel|where is) (my |the )?(last )?order(?: please|\?)?$/.test(say)
  ) {
    const cancel = 'cancel' in input || say.startsWith('cancel')
    const order_id =
      'track' in input ? input.track : 'cancel' in input ? input.cancel : state.orders[0]?.order_id
    turn.user = msg || (cancel ? 'Cancel order' : 'Track order')
    if (!order_id) return 'There are no orders in this conversation yet.'
    const order = await call(cancel ? 'cancel_order' : 'track_order', { order_id })
    state.orders = state.orders.map((o) => (o.order_id === order_id ? order : o))
    turn.order = order
    if (hi) {
      const status = {
        PLACED: 'Order place ho gaya',
        ACCEPTED: 'Restaurant ne order accept kar liya',
        PREPARING: 'Khana ban raha hai',
        OUT_FOR_DELIVERY: 'Order delivery ke liye nikal gaya',
        DELIVERED: 'Order deliver ho gaya',
        CANCELLED: 'Order cancel ho gaya',
      }
      return status[order.status] + ' · #' + order_id.slice(0, 8)
    }
    return (
      'Order ' +
      order_id.slice(0, 8) +
      ' is ' +
      order.status.toLowerCase().replaceAll('_', ' ') +
      '.'
    )
  }
  async function review() {
    const { confirmation_id, expires_at, address, city, ...summary } = await call('preview_order', {
      limits: state.limits,
    })
    turn.review = summary
    if (guest)
      return hi
        ? city +
            ' mein delivery lagbhag ' +
            summary.eta_minutes +
            ' min mein hogi. Order ke liye sign in karein.'
        : 'Delivery to ' +
            city +
            ' in about ' +
            summary.eta_minutes +
            ' minutes. Sign in or create an account to continue.'
    state.pending = { key: randomUUID(), confirmation_id, total: summary.total }
    if (hi)
      return (
        (summary.above_budget ? 'Yeh aapke ₹' + profile.budget + ' ke budget se zyada hai. ' : '') +
        (address ? address + ', ' : '') +
        city +
        ' mein delivery lagbhag ' +
        summary.eta_minutes +
        ' min mein hogi. ₹' +
        summary.total +
        ' ka simulated order confirm karein?'
      )
    return (
      (summary.above_budget
        ? 'This exceeds your default budget of ₹' + profile.budget + '. '
        : '') +
      'Deliver to ' +
      (address ? address + ', ' : '') +
      city +
      ' in about ' +
      summary.eta_minutes +
      ' minutes. Place this simulated order for ₹' +
      summary.total +
      '?'
    )
  }
  if (
    'review' in input ||
    /^(review|checkout|check out|preview|place (my |the )?order|order now)( cart| order| my cart)?$/.test(
      say,
    )
  ) {
    turn.user = msg || 'Review my order'
    return review()
  }
  if (/^(view|show)( my)? cart$/.test(say))
    return cart.items.length ? 'Your cart total is ₹' + cart.total + '.' : 'Your cart is empty.'
  async function edit(args: Record<string, unknown>) {
    let next: Cart
    try {
      next = await call('add_to_cart', {
        ...args,
        limits: { ...state.limits, max_total: state.limits.max_total ?? profile.budget },
      })
    } catch (e) {
      if (e instanceof AppError && e.code === 'OVER_LIMIT') state.overBudget = { edit: args, cart }
      throw e
    }
    delete state.choices
    if (!next.items.length) {
      state.limits = {}
      return 'Your cart is empty.'
    }
    if (args.action === 'remove') return 'Item removed. Your new total is ₹' + next.total + '.'
    return review()
  }
  if ('set' in input) {
    const line = cart.items.find((i) => i.dish_id === input.set)
    turn.user = input.quantity ? 'Set quantity to ' + input.quantity : 'Remove item'
    if (!line) return 'That item is no longer in the cart.'
    return edit({
      action: input.quantity ? 'set' : 'remove',
      dish_id: input.set,
      quantity: input.quantity || undefined,
    })
  }
  const revised =
    overBudget &&
    say.match(
      /^(?:(?:set |change )?(?:my )?(?:budget|limit|up)(?: to| is| of)?\s*)?(?:₹|rs\.?)?\s*(\d{1,7})(?: rupees)?$/,
    )
  if (revised) {
    if (
      cart.total !== overBudget.cart.total ||
      cart.items.length !== overBudget.cart.items.length ||
      cart.items.some(
        (line, i) =>
          line.dish_id !== overBudget.cart.items[i].dish_id ||
          line.quantity !== overBudget.cart.items[i].quantity,
      )
    )
      return 'Your cart has changed. Which item would you like to update?'
    state.limits.max_total = Number(revised[1])
    return edit(overBudget.edit)
  }
  const choice =
    /^(?:add |order )?(?:the )?(first|second|third|1|2|3)(?: one)?(?: add| order)?$/.exec(say)
  if (choice || 'add' in input) {
    const number = choice?.[1] ?? ''
    const ordinals: Record<string, number> = { first: 1, second: 2, third: 3 }
    const item =
      'add' in input
        ? state.choices?.find((i) => i.id === input.add)
        : state.choices?.[(ordinals[number] ?? Number(number)) - 1]
    turn.user = msg || 'Add ' + (item?.name ?? 'dish')
    if (!item) return 'Please choose a dish from the latest results.'
    return edit({ dish_id: item.id, quantity: state.servings ?? 1 })
  }

  if (
    /\b(?:do not|don't|never|don’t)\s+(?:order|buy|add|place|cancel)\b|\b(?:mat|nahi|nahin)\s+(?:order|kar|karo|karna|add|kardo)\b/.test(
      say,
    )
  )
    return 'I left your cart unchanged. What would you like to browse?'
  const intent = await interpret(
    msg,
    {
      cart,
      limits: { max_total: profile.budget, ...state.limits },
      choices: state.choices,
      search: state.search,
    },
    turn,
    planner,
  )
  if (turn.usage?.error) {
    const cause =
      turn.usage.error === 'rate_limit'
        ? 'The AI service is busy.'
        : turn.usage.error === 'authentication'
          ? 'The AI provider could not authenticate.'
          : 'I couldn’t interpret that request.'
    return cause + ' Your cart is unchanged. Please retry or use the cart controls.'
  }
  if (intent.unsafeUnknown)
    return 'I can’t verify that ingredient restriction against this menu. Which listed allergen should I exclude?'
  state.limits = mergeLimits(state.limits, intent.limits)
  const { max_total, ...restrictions } = state.limits
  const budget = max_total ?? profile.budget
  const qty = intent.quantity ?? 1
  if (qty < 1 || qty > 100) return 'How many would you like, from 1 to 100?'
  if (intent.action === 'clarify')
    return hi
      ? 'Aapko teekha, halka ya meetha kya pasand hai?'
      : 'What would you prefer, something spicy, mild or sweet?'
  if (intent.action === 'quantity' || intent.action === 'swap') {
    const lines = cart.items.filter(
      (item) => !intent.query || item.name.toLowerCase().includes(intent.query),
    )
    const line = lines.length === 1 ? lines[0] : undefined
    if (!line)
      return hi
        ? 'Kaunsi dish ki quantity ya choice badalni hai?'
        : 'Which dish would you like me to change?'
    if (intent.action === 'quantity') {
      if (!intent.quantity) return 'What quantity should I set?'
      return edit({ dish_id: line.dish_id, quantity: qty, action: 'set' })
    }
    const current = await call('get_menu', { restaurant_id: cart.restaurant_id })
    const previous = current.dishes.find((d) => d.id === line.dish_id)!
    const cap = Math.floor((budget - cart.total + line.subtotal) / line.quantity)
    if (cap < 1 || previous.spice_level === 0)
      return 'I couldn’t find a milder swap within your limits. Keep this dish?'
    const results = await call('search_restaurants', {
      ...restrictions,
      restaurant_id: cart.restaurant_id,
      max_spice: previous.spice_level - 1,
      max_price: cap,
    })
    const next = results.restaurants[0]?.matches.find(
      (d) => !cart.items.some((i) => i.dish_id === d.id),
    )
    if (!next)
      return 'Nothing milder fits at this restaurant. Would you like to keep the current dish?'
    return edit({ action: 'swap', dish_id: next.id, replace_dish_id: line.dish_id })
  }

  const followUp = Boolean(
    state.search &&
    !intent.query &&
    (intent.sort ||
      intent.spicy ||
      intent.mild ||
      Object.keys(intent.limits).length ||
      /\b(other|more|instead|also|those|these|another|same|options)\b/.test(say)),
  )
  const previous = followUp ? state.search : undefined
  const more = /\b(other options|show more|anything else|something else|another option)\b/.test(say)
  const servings = intent.quantity ?? previous?.quantity ?? 1
  const query = intent.query ?? previous?.query
  const sort = intent.sort ?? previous?.sort ?? 'eta'
  const spicy = intent.spicy || (!intent.mild && previous?.spicy)
  const mild = intent.mild || (!intent.spicy && previous?.mild)
  const cap = Math.floor((budget - cart.total) / servings)
  if (cap < 1) return 'Your cart already uses the budget. What new spending limit should I use?'
  const args = {
    ...restrictions,
    max_price: cap,
    min_spice: spicy ? 4 : undefined,
    max_spice: mild ? 2 : undefined,
    restaurant_id: cart.restaurant_id ?? undefined,
    sort_by: sort,
    limit: 20,
  }
  const unavailable = hi
    ? 'Aapki preferences ke hisaab se ' + (query ?? 'koi dish') + ' nahi mili.'
    : 'I couldn’t find ' +
      (query ?? 'a dish') +
      ' matching your limits in ' +
      profile.city +
      (cart.restaurant_id ? ' at your current restaurant' : '') +
      '.'
  const seen = new Set(more ? state.choices?.map((d) => d.name) : [])
  const find = async (term?: string) => {
    const found = await call('search_restaurants', { ...args, query: term })
    const matches = found.restaurants.flatMap((r) =>
      r.matches.map((d) => ({
        id: d.id,
        name: d.name,
        restaurant: r.name,
        price: d.price,
        eta: d.eta_minutes,
        spice: d.spice_level,
        veg: d.veg_type,
        allergens: d.allergens,
        rating: d.rating,
      })),
    )
    matches.sort(
      (a, b) =>
        (sort === 'price' ? a.price - b.price : sort === 'rating' ? b.rating - a.rating : 0) ||
        a.eta - b.eta ||
        b.rating - a.rating ||
        a.id.localeCompare(b.id),
    )
    const shortlist: Pick[] = []
    for (const d of matches) {
      if (seen.has(d.name)) continue
      seen.add(d.name)
      shortlist.push(d)
      if (shortlist.length === 3) break
    }
    return shortlist
  }
  let choices = await find(query)
  const alternative = !choices.length && Boolean(query) && !more
  // Only loosen the dish name. Never loosen a time, price, dietary or allergy limit.
  if (alternative) choices = await find()
  state.choices = choices
  state.servings = servings
  state.search = { query: alternative ? undefined : query, sort, quantity: servings, spicy, mild }
  if (!choices.length)
    return unavailable + (hi ? ' Koi aur dish dekhein?' : ' Would you like a different dish?')
  if (
    !alternative &&
    !more &&
    intent.action === 'order' &&
    /\b(order|add|buy|bring me|get me|i want|i would like)\b/.test(say)
  )
    return edit({ dish_id: choices[0].id, quantity: servings })

  turn.options = choices
  const first = choices[0]
  const label =
    sort === 'price'
      ? hi
        ? 'Sabse sasta'
        : 'Lowest price'
      : sort === 'rating'
        ? hi
          ? 'Sabse achhi rating'
          : 'Top rated'
        : hi
          ? 'Sabse jaldi'
          : 'Fastest match'
  const portion = servings > 1 ? ' × ' + servings : ''
  const intro = alternative
    ? unavailable + (hi ? ' Yeh doosre options hain. ' : ' Here are alternatives. ')
    : ''
  const rating = sort === 'rating' ? ' · ' + first.rating + '/5' : ''
  return (
    intro +
    label +
    ' — ' +
    first.name +
    portion +
    ' · ₹' +
    first.price * servings +
    ' · ' +
    first.eta +
    ' min' +
    rating +
    '. ' +
    (hi ? 'Kaunsa option cart mein daalun?' : 'Which would you like to add?')
  )
}

export function chat(db: Database, planner?: Planner, now = Date.now): RequestHandler {
  return async (req, res) => {
    const input = req.method === 'POST' ? action.parse(req.body) : undefined
    const { digest, profile, id, guest } = res.locals.user
    if (busy.has(id)) throw new AppError('BUSY', 'Another request is in progress.', 409)
    busy.add(id)
    const turn: Turn = { user: '', text: '', calls: [] }
    const emit = (event: Event) => {
      if (input && !res.destroyed) res.write(JSON.stringify(event) + '\n')
    }
    const { client, transport, serverTransport, call } = connect((trace) => {
      if (input) {
        turn.calls.push(trace)
        emit({ trace })
      }
    })
    try {
      const server = createMcpServer(db, res.locals.user, now)
      await server.connect(serverTransport)
      const [saved] = await db.query<{ state: Context }>(
        'SELECT state FROM conversations WHERE session_digest=$1',
        [digest],
      )
      const state: Context = saved?.state ?? { turns: [], limits: {}, orders: [] }
      await client.connect(transport)
      if (input) res.type('application/x-ndjson')
      let cart = await call('view_cart')
      if (!input && res.locals.user.registered) {
        state.orders = await recentOrders(db.query, id, now())
      } else if (!input) {
        for (const [index, order] of state.orders.entries()) {
          if (!['CANCELLED', 'DELIVERED'].includes(order.status))
            state.orders[index] = await call('track_order', { order_id: order.order_id })
        }
      }
      if (input) {
        try {
          turn.text = await respond(input, state, turn, profile, call, cart, guest, planner)
        } catch (error) {
          delete state.pending
          turn.text =
            error instanceof AppError
              ? error.message
              : 'I couldn’t finish that request. Check your cart before trying again.'
        }
        cart = await call('view_cart')
        if (turn.text) state.turns = [...state.turns, turn].slice(-24)
        await db.query(
          'INSERT INTO conversations(session_digest,state) VALUES ($1,$2) ON CONFLICT(session_digest) DO UPDATE SET state=excluded.state',
          [digest, JSON.stringify(state)],
        )
        for (const delta of turn.text.match(/\S+\s*/g) ?? []) emit({ delta })
      }
      const result: Chat = {
        guest,
        cart,
        turns: state.turns,
        orders: state.orders,
        limits: state.limits,
        approval: state.pending?.key,
        mode: planner?.provider ?? 'local',
      }
      if (input) {
        emit({ state: result })
        res.end()
      } else res.json(result)
    } catch (error) {
      if (!res.headersSent) throw error
      emit({ error: 'Connection interrupted. Refresh before retrying.' })
      res.end()
    } finally {
      busy.delete(id)
      await client.close()
    }
  }
}
