import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock3,
  History,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  UserRound,
  X,
  Leaf,
  Trash2,
  SquarePen,
  Check,
  LoaderCircle,
  Utensils,
  ReceiptText,
} from 'lucide-react'
import { Genie, Sketch, Empty } from './art.tsx'
import { Account, Preferences, diets } from './account.tsx'
import { api, load, chatStream, initial } from './client.ts'
import type { Action, Chat, Trace, Turn, Cart, Order } from '../shared/chat.ts'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/bricolage-grotesque'
import './style.css'

const starters = [
  ['Something spicy', 'Show me something spicy'],
  ['Under ₹300', 'Find a meal under ₹300'],
  ['In 30 minutes', 'Find food within 30 minutes'],
]
type Panel = 'Preferences' | 'Account' | 'Your orders' | 'Your cart'
type Send = (action: Action) => void
const money = (v: number) => '₹' + v.toLocaleString('en-IN')

function Welcome({ send }: { send: Send }) {
  return (
    <div className="welcome">
      <Genie />
      <h1>
        What are you{' '}
        <em>
          craving?
          <svg aria-hidden="true" viewBox="0 0 185 13">
            <path
              d="M3 10Q78-3 181 6"
              stroke="currentColor"
              fill="none"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
        </em>
      </h1>
      <p>Tell me your mood, budget or cravings. I’ll find a match.</p>
      <div className="starters">
        {starters.map(([title, message], i) => (
          <button key={title} onClick={() => send({ message })}>
            <Sketch kind={i} />
            <ArrowUpRight size={18} />
            <span>{title}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
function ToolTrace({ calls }: { calls: Trace[] }) {
  if (!calls.length) return null
  return (
    <details>
      <summary>
        {calls.length} tool call{calls.length === 1 ? '' : 's'} <ChevronDown size={14} />
      </summary>
      {calls.map(({ name, ms, ok }, i) => (
        <div key={i}>
          {ok ? <Check size={14} /> : <X size={14} />}
          {name}
          <span>{ms} ms</span>
        </div>
      ))}
    </details>
  )
}
function OrderRow({ order, send, busy }: { order: Order; send: Send; busy: boolean }) {
  return (
    <div className="order">
      <b>
        #{order.order_id.slice(0, 8)} · {money(order.total)}
      </b>
      <p>
        {order.status.replaceAll('_', ' ')} ·{' '}
        {new Date(order.placed_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
      </p>
      <div className="row">
        <button disabled={busy} onClick={() => send({ track: order.order_id })}>
          Track order
        </button>
        {['PLACED', 'ACCEPTED'].includes(order.status) && (
          <button disabled={busy} onClick={() => send({ cancel: order.order_id })}>
            Cancel order
          </button>
        )}
      </div>
    </div>
  )
}
function Reply({
  turn,
  active,
  send,
  chat,
  busy,
}: {
  turn: Turn
  active: boolean
  send: Send
  chat: Chat
  busy: boolean
}) {
  const order = chat.orders.find((o) => o.order_id === turn.order?.order_id)
  return (
    <article>
      <div className="question">{turn.user}</div>
      <div className="answer">
        <img src="/mark.svg" alt="" width="32" height="32" />
        <div>
          <b>Genie</b>
          <ToolTrace calls={turn.calls} />
          <p>{turn.text}</p>
          {turn.options?.map((d) => (
            <div key={d.id} className="option">
              <div>
                <strong>
                  {d.name} · {money(d.price)}
                </strong>
                <small>
                  {d.restaurant} · {d.eta} min · {d.veg} · Spice {d.spice}/5
                </small>
                {!!d.allergens.length && (
                  <small>Contains {d.allergens.join(', ').replaceAll('_', ' ')}</small>
                )}
              </div>
              {active && (
                <button className="add" disabled={busy} onClick={() => send({ add: d.id })}>
                  <Plus size={16} /> Add
                </button>
              )}
            </div>
          ))}
          {turn.review && (
            <div className="review">
              {turn.review.items.map((i) => (
                <div className="line" key={i.dish_id}>
                  <span>
                    {i.quantity} × {i.name}
                  </span>
                  <b>{money(i.subtotal)}</b>
                </div>
              ))}
              <div className="line">
                <strong>Total</strong>
                <strong>{money(turn.review.total)}</strong>
              </div>
              {active && chat.approval && (
                <div className="row">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => send({ decision: 'yes', approval: chat.approval! })}
                  >
                    Yes, confirm
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => send({ decision: 'no', approval: chat.approval! })}
                  >
                    No, go back
                  </button>
                </div>
              )}
            </div>
          )}
          {order && active && <OrderRow order={order} send={send} busy={busy} />}
        </div>
      </div>
    </article>
  )
}
function Basket({
  cart,
  send,
  busy,
  close,
}: {
  cart: Cart
  send: Send
  busy: boolean
  close?: () => void
}) {
  const count = cart.items.reduce((n, i) => n + i.quantity, 0)
  return (
    <section className="basket" aria-label="Shopping cart">
      <div className="basketHead">
        <ShoppingBag size={23} />
        <h2>Your cart</h2>
        <span>{count}</span>
        {close && (
          <button className="icon" aria-label="Close cart" onClick={close}>
            <X />
          </button>
        )}
      </div>
      {count ? (
        <div className="items">
          {cart.items.map((i) => (
            <div className="item" key={i.dish_id}>
              <div className="line">
                <strong>{i.name}</strong>
                <b>{money(i.subtotal)}</b>
              </div>
              <div className="line">
                <small>{money(i.unit_price)} each</small>
                <div className="step">
                  <button
                    disabled={busy}
                    aria-label={'Decrease ' + i.name}
                    onClick={() => send({ set: i.dish_id, quantity: i.quantity - 1 })}
                  >
                    {i.quantity === 1 ? <Trash2 size={16} /> : <Minus size={16} />}
                  </button>
                  {i.quantity}
                  <button
                    disabled={busy || i.quantity >= 100}
                    aria-label={'Increase ' + i.name}
                    onClick={() => send({ set: i.dish_id, quantity: i.quantity + 1 })}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
              {i.blocked_reason && (
                <small className="danger">Remove this item · {i.blocked_reason}</small>
              )}
            </div>
          ))}
          <p className="eta">
            <Clock3 size={16} /> Estimated delivery · {cart.eta_minutes} min
          </p>
        </div>
      ) : (
        <div className="empty">
          <Empty />
          <h3>Your cart is empty</h3>
          <p>Pick something delicious with Genie to get started.</p>
        </div>
      )}
      <div className="checkout">
        <div className="line">
          <b>Estimated total</b>
          <strong>{money(cart.total)}</strong>
        </div>
        <button
          className="primary"
          disabled={!count || busy || cart.items.some((i) => i.blocked_reason)}
          onClick={() => send({ review: true })}
        >
          Review order <ArrowRight size={18} />
        </button>
      </div>
    </section>
  )
}

function App() {
  const [profile, setProfile] = useState(initial)
  const [chat, setChat] = useState<Chat>()
  const [panel, setPanel] = useState<Panel>()
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Turn>()
  const dialog = useRef<HTMLDialogElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    load()
      .then((s) => {
        setChat(s.chat)
        setProfile(s.profile)
      })
      .catch((e) => setError(e.message))
  }, [])
  const activeOrders = chat?.orders.some((o) => !['DELIVERED', 'CANCELLED'].includes(o.status))
  useEffect(() => {
    if (!activeOrders || busy) return
    let stopped = false
    const refresh = async () => {
      if (document.hidden) return
      try {
        const latest = await api<Chat>('chat')
        if (!stopped)
          setChat((current) => current && { ...current, orders: latest.orders, cart: latest.cart })
      } catch {
        /* The Track order button remains available for an explicit retry. */
      }
    }
    const timer = setInterval(refresh, 10000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [activeOrders, busy])
  useEffect(() => {
    if (panel) dialog.current?.showModal()
    else dialog.current?.close()
  }, [panel])
  useEffect(() => {
    const el = scroll.current
    if (el) el.scrollTop = el.scrollHeight
  }, [chat?.turns, draft])
  if (!chat)
    return (
      <div className="loading">
        <Genie />
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="primary" onClick={() => location.reload()}>
              Try again
            </button>
          </>
        ) : (
          <p>Opening Genie…</p>
        )}
      </div>
    )
  const send = async (action: Action) => {
    if (busy) return
    setError('')
    setBusy(true)
    setPanel(undefined)
    const partial: Turn = { user: 'message' in action ? action.message : '', text: '', calls: [] }
    setDraft(partial)
    if ('message' in action) setInput('')
    try {
      await chatStream(action, (event) => {
        if ('state' in event) setChat(event.state)
        else if ('trace' in event)
          setDraft((old) => old && { ...old, calls: [...old.calls, event.trace] })
        else if ('delta' in event) setDraft((old) => old && { ...old, text: old.text + event.delta })
      })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
      setDraft(undefined)
    }
  }
  const submit = () => {
    if (input.trim() && !busy) void send({ message: input.trim() })
  }
  const count = chat.cart.items.reduce((n, i) => n + i.quantity, 0)
  return (
    <div className="shell">
      <header>
        <nav>
          <div className="brand">
            <img src="/mark.svg" alt="" />
            <span>
              Twiggy <em>Genie</em>
            </span>
          </div>
          <button className="city" onClick={() => setPanel('Preferences')}>
            <MapPin size={18} />
            {profile.city}
            <ChevronDown size={15} />
          </button>
          <div className="grow" />
          <button className="orders" aria-label="Your orders" onClick={() => setPanel('Your orders')}>
            <History size={20} />
            <span>Orders</span>
          </button>
          <button aria-label="Account" className="avatar icon" onClick={() => setPanel('Account')}>
            <UserRound size={20} />
          </button>
        </nav>
      </header>
      <main>
        <section className="conversation" aria-label="Genie chat">
          <div className="flow" ref={scroll}>
            {!chat.turns.length && !draft ? (
              <Welcome send={send} />
            ) : (
              <div className="messages" aria-live="polite">
                {chat.turns.map((turn, i) => (
                  <Reply
                    key={i}
                    turn={turn}
                    active={i === chat.turns.length - 1}
                    busy={busy}
                    chat={chat}
                    send={send}
                  />
                ))}
                {draft && (
                  <article>
                    {draft.user && <div className="question">{draft.user}</div>}
                    <div className="answer">
                      <LoaderCircle className="spin" />
                      <div>
                        {draft.text || 'Checking your request…'}
                        <ToolTrace calls={draft.calls} />
                      </div>
                    </div>
                  </article>
                )}
              </div>
            )}
          </div>
          <div className="composeWrap">
            {error && (
              <div className="danger" role="alert">
                {error} <button onClick={() => location.reload()}>Refresh</button>
              </div>
            )}
            <div className="mobileCart">
              <button onClick={() => setPanel('Your cart')}>
                <ShoppingBag size={17} />
                Cart ({count}) · {money(chat.cart.total)}
                <ChevronRight size={16} />
              </button>
            </div>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault()
                submit()
              }}
            >
              <textarea
                aria-label="Message Genie"
                ref={editor}
                rows={2}
                maxLength={500}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    submit()
                  }
                }}
                placeholder="What would you like to eat?"
              />
              <div className="actions">
                <button type="button" className="settings" onClick={() => setPanel('Preferences')}>
                  <SlidersHorizontal size={16} />
                  Preferences
                </button>
                <span className="diet">
                  {profile.diet === 'nonveg' ? <Utensils size={15} /> : <Leaf size={15} />}
                  {diets[profile.diet]}
                </span>
                <div className="grow" />
                {chat.turns.length > 0 && (
                  <button
                    type="button"
                    className="icon"
                    disabled={busy}
                    aria-label="New chat"
                    title="New chat"
                    onClick={() => send({ reset: true })}
                  >
                    <SquarePen size={18} />
                  </button>
                )}
                <button
                  className="submit icon"
                  aria-label="Send message"
                  disabled={busy || !input.trim()}
                >
                  {busy ? <LoaderCircle className="spin" /> : <ArrowUp size={23} />}
                </button>
              </div>
            </form>
            <div className="note">
              {chat.mode === 'local' ? 'Local mode' : chat.mode === 'groq' ? 'Groq AI' : 'AI Gateway'}{' '}
              <span>·</span> Simulated orders only
            </div>
          </div>
        </section>
        <aside>
          <Basket cart={chat.cart} send={send} busy={busy} />
        </aside>
      </main>
      <dialog
        ref={dialog}
        aria-label={panel}
        onCancel={() => setPanel(undefined)}
        onClick={(e) => {
          if (e.target === dialog.current) setPanel(undefined)
        }}
      >
        {panel && (
          <div className="inside">
            {panel !== 'Your cart' && (
              <div className="line">
                <h2>{panel}</h2>
                <button className="icon" onClick={() => setPanel(undefined)} aria-label="Close">
                  <X />
                </button>
              </div>
            )}
            {panel === 'Preferences' && (
              <Preferences
                profile={profile}
                save={async (p) => {
                  if (busy) throw Error('Wait for the current reply to finish.')
                  setProfile(await api('profile', p, 'PUT'))
                  await send({ reset: true })
                }}
              />
            )}
            {panel === 'Account' && <Account profile={profile} />}
            {panel === 'Your orders' && (
              <div className="orderList">
                {chat.orders.length ? (
                  chat.orders.map((order) => (
                    <OrderRow key={order.order_id} order={order} send={send} busy={busy} />
                  ))
                ) : (
                  <>
                    <ReceiptText size={30} />
                    <p>No orders in this session yet.</p>
                  </>
                )}
              </div>
            )}
            {panel === 'Your cart' && (
              <Basket cart={chat.cart} busy={busy} send={send} close={() => setPanel(undefined)} />
            )}
          </div>
        )}
      </dialog>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
