import type { Limits, Turn } from '../../shared/chat.ts'
import type { Memory, Plan, Planner } from './model.ts'

export const hinglish =
  /\b(?:mujhe|kuch|wala|waala|wali|waali|tak|andar|dikhao|batao|karo|karna|kardo|kar do|chahiye|teekha|tikha|meetha|sasta|nahi|haan|bina|jaldi|kam|bhook|mangao|mangwao|zyada|pehla|dusra|do kar|mein|hai|mat|mirch|kya|ghante)\b/i
const numbers: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  ek: 1,
  do: 2,
  teen: 3,
  chaar: 4,
  paanch: 5,
}

export function normalize(message: string) {
  return message
    .toLowerCase()
    .trim()
    .replace(/[.!]+$/, '')
    .replace(/(?<=\d),(?=\d{3}\b)/g, '')
    .replace(/\b(?:moongphali|mungfali|moongfali)\b/g, 'peanut')
    .replace(/\b(?:doodh|dudh)\b/g, 'milk')
    .replace(/\b(?:anda|ande)\b/g, 'egg')
    .replace(/\b(?:aadhe|aadha|adhe) ghante?(?: mein)?\b/g, '30 minutes')
    .replace(/\b(?:kam (?:teekha|tikha|mirch)|spice kam)\b/g, 'less spicy')
    .replace(/\b(?:teekha|tikha|chatpata)\b/g, 'spicy')
    .replace(/\b(?:meetha|sweet|sweets)\b/g, 'dessert')
    .replace(
      /\b(peanuts?|egg|milk|soy|gluten|dairy|tree nuts?|shellfish)\s+(?:ke bina|nahi|mat daalna|mat dalna|se allergy|ki allergy)\b/g,
      'without $1',
    )
    .replace(/\b(?:bina|mat daalna|without any)\b/g, 'without')
    .replace(/\b(?:pehla|pehli|first) (?:wala|wali|waala)\b/g, 'first')
    .replace(/\b(?:dusra|doosra|dusri|second) (?:wala|wali|waala)\b/g, 'second')
    .replace(/\b(?:teesra|teesri|third) (?:wala|wali|waala)\b/g, 'third')
    .replace(/\b(?:order|add|confirm|cancel) (?:kar do|kardo|karo|karna)\b/g, (m) => m.split(' ')[0])
    .replace(/\b(?:mangao|mangwao)\b/g, 'order')
    .replace(
      /^(?:isko |ise |quantity )?(ek|do|teen|chaar|paanch|\d+)\s+(?:kar do|kardo|karo)$/,
      'make it $1',
    )
    .replace(/\b(?:sasta|sasti|sabse sasta)\b/g, 'cheapest')
    .replace(/\b(?:jaldi|fatafat)\b/g, 'fastest')
    .replace(/\b(?:aur kuch|aur dikhao|kuch aur)\b/g, 'other options')
    .replace(/^(?:mera )?order (?:kahan hai|track karo|track kar do|status)$/, 'track my order')
    .replace(/^(?:mera )?order cancel$/, 'cancel my order')
    .replace(/\s+/g, ' ')
    .trim()
}

function local(s: string): Plan {
  const limits: Limits = {}
  const priceText = s.replace(/\b\d+\s*(?:min(?:ute)?s?|mins?)\b/g, '')
  const price = priceText.match(
    /(?:\b(under|below|less than|up to|within|budget(?: of)?|max(?:imum)?|limit(?: to)?|upto)\s*(?:₹|rs\.?)?\s*(\d+)|(?:₹|rs\.?)?\s*(\d+)\s*(?:rupees|rs\.?|rupaye)?\s*(ke andar|se kam|tak|mein|ke niche))/,
  )
  if (price)
    limits.max_total = Math.max(
      0,
      Number(price[2] ?? price[3]) -
        Number(['under', 'below', 'less than', 'se kam', 'ke niche'].includes(price[1] ?? price[4])),
    )
  const eta = s.match(/(\d+)\s*min(?:ute)?s?\b/)
  if (eta) limits.max_eta_minutes = Number(eta[1])
  if (/\b(?:vegetarian|veg)\b/.test(s.replace(/non[- ]?veg(etarian)?/g, ''))) limits.veg = true
  if (/\bjain\b/.test(s)) limits.jain = true
  const exclude: NonNullable<Limits['exclude_allergens']> = []
  const restrictions =
    s.match(/\b(?:no\b|without|avoid|allerg\w*\s*(?:to)?|free of|exclude)\s+[^.!?]*/g)?.join(' ') ?? ''
  const tags = {
    peanut: 'peanuts?',
    tree_nut: 'tree[ _-]?nuts?',
    egg: 'eggs?',
    shellfish: 'shellfish',
    gluten: 'gluten',
    dairy: 'dairy|milk',
    soy: 'soy(?:a)?',
  }
  for (const [tag, pattern] of Object.entries(tags)) {
    if (
      new RegExp('\\b(' + pattern + ')\\b').test(restrictions) ||
      new RegExp('\\b(' + pattern + ')[ -]free').test(s)
    )
      exclude.push(tag as (typeof exclude)[number])
  }
  if (exclude.length) limits.exclude_allergens = exclude
  const unsafeUnknown = Boolean(
    (restrictions && !exclude.length && !/no (spice|chilli)/.test(restrictions)) ||
    /\b(?:vegan|nut[- ]free|no nuts|sesame|cashew|almond|mustard|lactose|onion|garlic)\b/.test(s),
  )

  const count =
    s.match(
      /(?:make (?:it|that)|change (?:it )?to|for|order|add|get me|set to)\s+(\d+|one|two|three|four|five|ek|do|teen|chaar|paanch)\b(?!\s*(?:min|tak|ke |rs))/,
    )?.[1] ??
    s.match(
      /^(?:mujhe )?(ek|do|teen|chaar|paanch|one|two|three|\d+)\s+(?=paneer|dosa|masala|chicken|egg|idli|biryani)/,
    )?.[1]
  const quantity = count ? (numbers[count] ?? Number(count)) : undefined
  const query = s
    .replaceAll('biryanis', 'biryani')
    .match(
      /\b(?:[a-z]+ (?:house|cafe|hub|co|corner|junction|point|express|darbar|palace) \d+|chicken biryani|paneer biryani|egg fried rice|prawn curry|masala dosa|ice cream|south indian|north indian|chinese|biryani|paneer|dosa|prawn|chicken|mutton|idli|noodles|rice|dessert|healthy|chaat|chole|pizza|burger|sushi|pasta|curry|sandwich|tikka|paratha|pav bhaji|gulab jamun|samosa|street food|seafood)/,
    )?.[0]

  const spicy = /\b(spicy|hot|fiery)\b/.test(s) && !/less spicy|not spicy/.test(s)
  const mild = /less spicy|not spicy|mild|no spice/.test(s)
  const sort = /\b(cheapest|cheaper|low cost|affordable|lowest price)\b/.test(s)
    ? 'price'
    : /\b(highest rated|top rated|best rated)\b/.test(s)
      ? 'rating'
      : /\b(quick|fast|faster|fastest|soonest)\b/.test(s)
        ? 'eta'
        : undefined
  let action: Plan['action'] = 'search'
  if (/\b(swap|replace)\b/.test(s)) action = 'swap'
  else if (/\b(make (?:it|that)|change (?:it )?to|set to)\b/.test(s)) action = 'quantity'
  else if (
    !query &&
    !spicy &&
    !mild &&
    !sort &&
    !Object.keys(limits).length &&
    !/\b(food|lunch|dinner|breakfast|hungry|suggest|options|recommend|surprise|bhook|khana)\b/.test(s)
  )
    action = 'clarify'
  else if (/\b(order|add|buy|get me|bring me)\b/.test(s)) action = 'order'
  return { action, query, sort, spicy, mild, limits, quantity, unsafeUnknown }
}

export async function interpret(
  message: string,
  memory: Memory,
  turn: Turn,
  planner?: Planner,
): Promise<Plan> {
  const s = normalize(message)
  const parsed = local(s)
  if (
    memory.cart.items.length &&
    /less spicy/.test(s) &&
    !/\b(show|options|find|suggest|dikhao)\b/.test(s)
  )
    parsed.action = 'swap'
  if (!planner || parsed.unsafeUnknown) return parsed
  const { intent: extra, usage } = await planner.run(message, memory)
  turn.usage = usage
  if (!extra) return { ...parsed, action: 'clarify' }
  // A vague adjective alone does not identify a dish or a filter to search for.
  if (parsed.action === 'clarify' && !memory.search &&
    /^(?:please |i want |get me |give me |suggest )*(?:something|anything|kuch)(?: (?:good|great|nice|yummy|tasty|delicious|special|acha|achha|badiya))?$/.test(s))
    return parsed
  // Interpret model suggestions as filters. Only explicit text can relax a prior limit.
  const limits = mergeLimits(extra.limits, parsed.limits)
  if (parsed.limits.max_total === undefined && limits.max_total !== undefined)
    limits.max_total = Math.min(memory.limits.max_total ?? Infinity, limits.max_total)
  if (parsed.limits.max_eta_minutes === undefined && limits.max_eta_minutes !== undefined)
    limits.max_eta_minutes = Math.min(memory.limits.max_eta_minutes ?? Infinity, limits.max_eta_minutes)
  const explicitEdit = parsed.action === 'quantity' || parsed.action === 'swap'
  const action =
    explicitEdit ||
    (parsed.action === 'order' &&
      extra.action === 'search' &&
      /^(please )?(order|add|buy|bring me|get me)\b/.test(s))
      ? parsed.action
      : extra.action === 'quantity' || extra.action === 'swap'
        ? 'clarify'
        : extra.action
  const term = extra.query?.trim().toLowerCase()
  const descriptors = new Set(
    'a something some light spicy mild hot veg vegetarian jain veggie food dish dishes meal dinner breakfast lunch options option'.split(
      ' ',
    ),
  )
  const generic = !term || term.split(/\s+/).every((word) => descriptors.has(word))
  return {
    action,
    query: parsed.query ?? (generic ? undefined : term),
    quantity: parsed.quantity ?? extra.quantity,
    sort: parsed.sort ?? extra.sort,
    limits,
    spicy: parsed.spicy || (!parsed.mild && extra.spicy),
    mild: parsed.mild || (!parsed.spicy && extra.mild),
    unsafeUnknown: extra.unsafeUnknown,
  }
}
export function mergeLimits(before: Limits, next: Limits): Limits {
  return {
    ...before,
    ...next,
    veg: before.veg || next.veg,
    jain: before.jain || next.jain,
    exclude_allergens: [
      ...new Set([...(before.exclude_allergens ?? []), ...(next.exclude_allergens ?? [])]),
    ],
  }
}
