import type { Action, Chat, Event } from '../shared/chat.ts'
import type { Profile } from '../server/auth/index.ts'

// Vercel sets the public Render origin at build time. Local builds use Express directly.
const apiRoot = (import.meta.env.VITE_API_ORIGIN?.replace(/\/+$/, '') ?? '') + '/api/'

export const initial: Profile = { city: 'Bengaluru', diet: 'veg', budget: 500, allergens: [] }
export const token = () => sessionStorage.getItem('twiggy-token')
export function remember(key: string, guest: boolean) {
  sessionStorage.setItem('twiggy-token', key)
  sessionStorage.setItem('twiggy-guest', String(guest))
}
export async function api<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  const response = await fetch(apiRoot + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    if (response.status === 401 && path === 'profile') sessionStorage.removeItem('twiggy-token')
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
  if (!token()) remember((await api<{ token: string }>('eval/token', initial)).token, true)
  let profile: Profile
  try {
    profile = await api<Profile>('profile')
  } catch (error) {
    if (token()) throw error
    throw Error('Your session expired. Reload to continue as a guest.')
  }
  return { profile, chat: await api<Chat>('chat') }
}
export async function chatStream(action: Action, onEvent: (event: Event) => void) {
  const response = await fetch(apiRoot + 'chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
    body: JSON.stringify(action),
  })
  if (!response.ok || !response.body) throw Error('Chat is unavailable. Refresh before trying again.')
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
