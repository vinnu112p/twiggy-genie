import type { z } from 'zod'
import type { cartOutput, orderOutput } from '../server/commerce/orders.ts'
import type { limitsSchema } from '../server/commerce/catalogue.ts'
import type { ToolName } from '../server/commerce/tools.ts'
export type Cart = z.infer<typeof cartOutput>
export type Order = z.infer<typeof orderOutput>
export type Limits = z.infer<typeof limitsSchema>
export type Pick = {
  id: string
  name: string
  restaurant: string
  price: number
  eta: number
  rating?: number
  spice: number
  veg: string
  allergens: string[]
}
export type Trace = { name: ToolName; ms: number; ok: boolean }
export type ModelUsage = {
  provider: 'groq'
  model: string
  ms: number
  inputTokens?: number
  outputTokens?: number
  estimatedUsd?: number
  error?: 'authentication' | 'rate_limit' | 'timeout' | 'unavailable' | 'invalid_response'
}
export type Turn = {
  user: string
  text: string
  calls: Trace[]
  options?: Pick[]
  review?: Cart
  signInRequired?: boolean
  order?: Order
  usage?: ModelUsage
}
export type Chat = {
  guest: boolean
  turns: Turn[]
  cart: Cart
  orders: Order[]
  approval?: string
  mode: 'local' | 'groq'
  limits: Limits
}
export type Event = { trace: Trace } | { delta: string } | { state: Chat } | { error: string }
export type Action =
  | { message: string }
  | { add: string }
  | { set: string; quantity: number }
  | { review: true }
  | { reset: true }
  | { decision: 'yes' | 'no'; approval: string }
  | { track: string }
  | { cancel: string }
