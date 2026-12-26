import type { Action, Chat, Event } from '../shared/chat.ts'
import type { Profile } from '../server/auth/index.ts'

// Vercel sets the public Render origin at build time. Local builds use Express directly.
const apiRoot = (import.meta.env.VITE_API_ORIGIN?.replace(/\/+$/, '') ?? '') + '/api/'

export const mcpEndpoint = new URL('/mcp', new URL(apiRoot, location.origin)).href
export const initial: Profile = { city: 'Bengaluru', diet: 'veg', budget: 500, allergens: [] }
const token = () => sessionStorage.getItem('twiggy-token')
export class CartConflict extends Error {}
export class DuplicateContact extends Error {
  field: 'email' | 'mobile'
  constructor(field: 'email' | 'mobile', message: string) {
    super(message)
    this.field = field
  }
}
class ExpiredSession extends Error {}
export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? 'POST' : 'GET',
  bearer = token(),
): Promise<T> {
  const response = await fetch(apiRoot + path, {
    signal: AbortSignal.timeout(75000),
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(bearer && { Authorization: 'Bearer ' + bearer }),
    },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    if (data.error === 'EMAIL_REGISTERED') throw new DuplicateContact('email', data.message)
    if (data.error === 'MOBILE_REGISTERED') throw new DuplicateContact('mobile', data.message)
    if (data.error === 'CART_CONFLICT') throw new CartConflict(data.message)
    if (data.error === 'UNAUTHORIZED') {
      sessionStorage.removeItem('twiggy-token')
      sessionStorage.removeItem('twiggy-member')
      sessionStorage.removeItem('twiggy-review')
      throw new ExpiredSession('Your session expired. Reload to continue as a guest.')
    }
    throw Error(
      data.message ??
        (response.status === 429
          ? 'Too many requests. Wait a minute and try again.'
          : 'Check your details and try again.'),
    )
  }
  return response.status === 204 ? (undefined as T) : response.json()
}
export async function load() {
  // Older guest tabs used evaluator credentials. Never reuse them for browser checkout.
  if (sessionStorage.getItem('twiggy-guest') === 'true') sessionStorage.removeItem('twiggy-token')
  sessionStorage.removeItem('twiggy-guest')
  let profile: Profile | undefined
  if (token()) {
    try {
      profile = await api<Profile>('profile')
    } catch (error) {
      // Recover only on initial load, never replay a write or an approval.
      if (!(error instanceof ExpiredSession)) throw error
    }
  }
  if (!profile) {
    const guest = await api<{ token: string }>('auth/guest', initial)
    sessionStorage.setItem('twiggy-token', guest.token)
    profile = await api<Profile>('profile')
  }
  let chat = await api<Chat>('chat')
  if (sessionStorage.getItem('twiggy-review')) {
    sessionStorage.removeItem('twiggy-review')
    if (!chat.guest && chat.cart.items.length)
      await chatStream({ review: true }, (event) => {
        if ('state' in event) chat = event.state
      })
  }
  sessionStorage.setItem('twiggy-member', String(!chat.guest))
  return { profile, chat }
}
export async function chatStream(action: Action, onEvent: (event: Event) => void) {
  const response = await fetch(apiRoot + 'chat', {
    signal: AbortSignal.timeout(75000),
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
    body: JSON.stringify(action),
  })
  if (!response.ok || !response.body)
    throw Error('Chat is unavailable. Refresh before trying again.')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let leftover = '',
    done = false
  while (true) {
    const chunk = await reader.read()
    if (chunk.done) break
    const lines = (leftover + chunk.value).split('\n')
    leftover = lines.pop()!
    for (const line of lines) {
      const event: Event = JSON.parse(line)
      if ('error' in event) throw Error(event.error)
      if ('state' in event) done = true
      onEvent(event)
    }
  }
  if (!done) throw Error('The reply was interrupted. Refresh to check your cart.')
}
