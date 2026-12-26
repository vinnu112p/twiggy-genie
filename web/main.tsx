import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  Flame,
  Wallet,
  MessageCircle,
  Shuffle,
  Sparkles,
  Star,
  Bike,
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
import { AppSkeleton } from './skeleton.tsx'
import { FoodPhoto } from './art.tsx'
import { Account, Preferences, diets } from './account.tsx'
import { api, load, chatStream, initial } from './client.ts'
import type { Action, Chat, Trace, Turn, Cart, Order } from '../shared/chat.ts'
import { Connections } from './connections.tsx'
import { ThemeButton } from './theme.tsx'
import { AccountProfile } from './profile.tsx'
import './app.css'

const starters = [
  ['Under ₹300', 'Suggest me something under ₹300', Wallet],
  ['Something spicy', 'Show me something spicy', Flame],
  ['In 30 minutes', 'Find food within 30 minutes', Clock3],
  ['Sweet treats', 'Show me desserts', Sparkles],
  ['Biryani', 'Show me biryani', Utensils],
  ['Street food', 'Suggest street food', Utensils],
  ['South Indian', 'Show me South Indian food', Leaf],
  ['North Indian', 'Show me North Indian food', Utensils],
] as const
type Panel =
  | 'MCP connections'
  | 'Create account'
  | 'Preferences'
  | 'Account'
  | 'Profile'
  | 'Help'
  | 'Your orders'
  | 'Your cart'
type Send = (action: Action) => void
const money = (v: number) => '₹' + v.toLocaleString('en-IN')

function Welcome() {
  return (
    <div className="welcome">
      <div className="intro">
        <p className="appEyebrow">
          <Sparkles size={17} /> Ask Genie
        </p>
        <h1>
          What sounds <em>good?</em>
        </h1>
        <p>Tell Genie what you’re craving. Add a budget, delivery time or ingredients to avoid.</p>
      </div>
    </div>
  )
}

function QuickPicks({ send }: { send: Send }) {
  const [offset, setOffset] = useState(0)
  return (
    <section className="picks" aria-label="Quick picks">
      <div className="line">
        <h2>Try asking</h2>
        <button onClick={() => setOffset(offset ? 0 : 4)}>
          <Shuffle size={16} /> More ideas
        </button>
      </div>
      <div className="starters">
        {starters.slice(offset, offset + 4).map(([title, message, Icon]) => (
          <button key={title} onClick={() => send({ message })}>
            <span className="starterIcon">
              <Icon size={20} />
            </span>
            <span>{title}</span>
            <ArrowRight size={16} className="starterArrow" />
          </button>
        ))}
      </div>
    </section>
  )
}

const stages = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']
const stageNames = ['Placed', 'Accepted', 'Preparing', 'On the way', 'Delivered']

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
        {new Date(order.placed_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} ·{' '}
        {stageNames[stages.indexOf(order.status)] ?? 'Cancelled'}
      </p>
      {order.status !== 'CANCELLED' && (
        <ol className="timeline" aria-label="Delivery progress">
          {stages.map((stage, i) => (
            <li
              key={stage}
              className={i <= stages.indexOf(order.status) ? 'done' : ''}
              aria-current={stage === order.status ? 'step' : undefined}
            >
              <span>{i <= stages.indexOf(order.status) ? <Check size={12} /> : null}</span>
              {stageNames[i]}
            </li>
          ))}
        </ol>
      )}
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
  signIn,
  active,
  send,
  chat,
  busy,
}: {
  turn: Turn
  signIn: () => void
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
          {turn.options?.length ? (
            <div className="choices">
              {turn.options.map((d) => (
                <div key={d.id} className="option">
                  <FoodPhoto name={d.name} />
                  <div className="optionInfo">
                    <strong>{d.name}</strong>
                    <small>
                      {d.restaurant}
                      {d.rating && (
                        <span className="rating">
                          <Star size={12} fill="currentColor" /> {d.rating}
                        </span>
                      )}
                    </small>
                    <small className="meta">
                      <Clock3 size={13} />
                      {d.eta} min · {d.veg} · Spice {d.spice}/5
                    </small>
                    {!!d.allergens.length && (
                      <small className="allergen">
                        Contains {d.allergens.join(', ').replaceAll('_', ' ')}
                      </small>
                    )}
                  </div>
                  <div className="optionAction">
                    <b>{money(d.price)}</b>
                    {active && (
                      <button className="add" disabled={busy} onClick={() => send({ add: d.id })}>
                        <Plus size={16} /> Add
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <small className="illustrative">Images are for illustration.</small>
            </div>
          ) : null}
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
              {active && chat.guest && (
                <div className="row">
                  <button className="primary" disabled={busy} onClick={signIn}>
                    Sign in to order <ArrowRight size={16} />
                  </button>
                </div>
              )}
              {active && !chat.guest && chat.approval && (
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
              <FoodPhoto name={i.name} />
              <div>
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
          <img src="/bag.webp" alt="" />
          <h3>Your cart is empty</h3>
          <p>Choose a dish from Genie’s suggestions to get started.</p>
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

export default function App() {
  const [connectAfterLogin, setConnectAfterLogin] = useState(false)
  const [slow, setSlow] = useState(false)
  const [profile, setProfile] = useState(initial)
  const [chat, setChat] = useState<Chat>()
  const [panel, setPanel] = useState<Panel>()
  const [input, setInput] = useState(() => sessionStorage.getItem('twiggy-prompt') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Turn>()
  const dialog = useRef<HTMLDialogElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4500)
    load()
      .then((s) => {
        setChat(s.chat)
        setProfile(s.profile)
        sessionStorage.removeItem('twiggy-prompt')
        if (location.hash === '#mcp') setPanel('MCP connections')
        if (location.hash === '#signin') setPanel('Account')
        if (location.hash === '#signup') setPanel(s.chat.guest ? 'Create account' : 'Account')
        history.replaceState(null, '', '#chat')
      })
      .catch((e) => setError(e.message))
      .finally(() => clearTimeout(timer))
    return () => clearTimeout(timer)
  }, [])
  const activeOrders = chat?.orders.some((o) => !['DELIVERED', 'CANCELLED'].includes(o.status))
  useEffect(() => {
    if (!chat || busy) return
    let stopped = false
    const refresh = async () => {
      if (document.hidden) return
      try {
        const latest = await api<Chat>('chat')
        if (!stopped)
          setChat((current) => current && { ...current, orders: latest.orders, cart: latest.cart })
      } catch {
        if (!stopped) setError('Couldn’t sync your cart. Refresh to see the latest changes.')
      }
    }
    const timer = activeOrders ? setInterval(refresh, 10000) : undefined
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      stopped = true
      clearInterval(timer)
    }
  }, [activeOrders, busy, !!chat])
  useEffect(() => {
    const modal = dialog.current
    if (!modal) return
    if (!panel) modal.close()
    else if (!modal.open) modal.showModal()
    else modal.querySelector<HTMLElement>('[data-panel-title]')?.focus()
  }, [panel, !!chat])
  useEffect(() => {
    const el = scroll.current
    const latest = el?.querySelector('article:last-child')
    if (!el || !latest) return
    // Keep the start of a long list readable and leave shorter replies above the input.
    const top = latest.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop
    el.scrollTop = Math.max(0, top - 8)
  }, [chat?.turns, draft])
  if (!chat) {
    if (!error) return <AppSkeleton slow={slow} />
    return (
      <div className="loading">
        <img alt="" width="768" height="512" src="/genie.webp" className="genie" />
        <p role="alert">{error}</p>
        <button className="primary" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    )
  }
  const send = async (action: Action, keepPanel = false) => {
    if (busy) return
    setError('')
    setBusy(true)
    if (!keepPanel) setPanel(undefined)
    const partial: Turn = { user: 'message' in action ? action.message : '', text: '', calls: [] }
    setDraft(partial)
    if ('message' in action) setInput('')
    try {
      await chatStream(action, (event) => {
        if ('state' in event) {
          setChat(event.state)
          if (event.state.guest && event.state.turns.at(-1)?.signInRequired) setPanel('Account')
        } else if ('trace' in event)
          setDraft((old) => old && { ...old, calls: [...old.calls, event.trace] })
        else if ('delta' in event)
          setDraft((old) => old && { ...old, text: old.text + event.delta })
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
  const savePreferences = async (value: typeof profile) => {
    if (busy) throw Error('Wait for the current reply to finish.')
    setProfile(await api('profile', value, 'PUT'))
    await send({ reset: true }, true)
  }
  const welcome = !chat.turns.length && !draft
  const count = chat.cart.items.reduce((n, i) => n + i.quantity, 0)
  const accountTitle = chat.guest ? (count ? 'Sign in to order' : 'Sign in') : 'Account'
  return (
    <div className="shell genieApp">
      <header>
        <nav aria-label="Genie navigation">
          <a href="#" className="brand" aria-label="Twiggy Genie home">
            <img src="/mark.svg" alt="" />
            <span>
              Twiggy <em>Genie</em>
            </span>
          </a>
          <button className="city" onClick={() => setPanel(chat.guest ? 'Preferences' : 'Profile')}>
            <MapPin size={18} />
            {profile.city}
            <ChevronDown size={15} />
          </button>
          <div className="grow" />
          <button
            className="cartShortcut"
            aria-label={'Your cart, ' + count + ' items'}
            onClick={() => setPanel('Your cart')}
          >
            <ShoppingBag size={19} />
            <span>{count}</span>
          </button>
          <button
            className="orders"
            aria-label="Your orders"
            onClick={() => setPanel('Your orders')}
          >
            {activeOrders ? <Bike size={20} /> : <History size={20} />}
            <span>Orders</span>
          </button>
          <ThemeButton />
          <button
            aria-label={chat.guest ? 'Sign in' : 'Account'}
            className={chat.guest ? 'avatar login' : 'avatar icon'}
            disabled={busy}
            onClick={() => setPanel('Account')}
          >
            <UserRound size={20} />
            {chat.guest && <span>Sign in</span>}
          </button>
        </nav>
      </header>
      <main className={welcome ? 'home' : 'chatting'}>
        <section className="conversation" aria-label="Genie chat">
          <div className="flow" ref={scroll}>
            {welcome ? (
              <Welcome />
            ) : (
              <div className="messages" aria-live="polite">
                {chat.turns.map((turn, i) => (
                  <Reply
                    key={i}
                    turn={turn}
                    signIn={() => setPanel('Account')}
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
                        {draft.text || (
                          <div className="skReply">
                            <span role="status">Checking your request…</span>
                            <div className="skeleton skLine skMedium" aria-hidden="true" />
                            <div className="skeleton skLine skShort" aria-hidden="true" />
                          </div>
                        )}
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
            {count > 0 && (
              <div className="mobileCart">
                <button onClick={() => setPanel('Your cart')}>
                  <ShoppingBag size={17} />
                  Cart ({count}) · {money(chat.cart.total)}
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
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
                placeholder={welcome ? 'Ask for something spicy under ₹300…' : 'Message Genie…'}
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
          </div>
          {welcome && <QuickPicks send={send} />}
          <div className="note">
            {chat.mode === 'groq' ? 'Groq AI' : 'Local mode'} <span>·</span> Simulated orders only
          </div>
        </section>
        <aside>
          <Basket cart={chat.cart} send={send} busy={busy} />
        </aside>
      </main>
      <dialog
        ref={dialog}
        aria-label={panel === 'Account' ? accountTitle : panel}
        onClose={() => setConnectAfterLogin(false)}
        onCancel={() => setPanel(undefined)}
        onClick={(e) => {
          if (e.target === dialog.current) setPanel(undefined)
        }}
      >
        {panel && (
          <div className="inside">
            {panel !== 'Your cart' && (
              <div className="line">
                <h2 tabIndex={-1} data-panel-title>
                  {panel === 'Account' ? accountTitle : panel}
                </h2>
                <button className="icon" onClick={() => setPanel(undefined)} aria-label="Close">
                  <X />
                </button>
              </div>
            )}
            {panel === 'Preferences' && <Preferences profile={profile} save={savePreferences} />}
            {panel === 'Profile' && <AccountProfile profile={profile} save={savePreferences} />}
            {panel === 'Help' && (
              <div className="fields helpPanel">
                <section>
                  <h3>Ordering with Genie</h3>
                  <p>
                    Try “Something spicy and vegetarian under ₹300.” Review your cart before
                    confirming. Orders in this demo are simulated.
                  </p>
                </section>
                <section>
                  <h3>Tracking and cancellation</h3>
                  <p>Open Orders to track a delivery or cancel before preparation begins.</p>
                </section>
                <section>
                  <h3>Using your assistant</h3>
                  <p>
                    Open MCP connections to set up a compatible client, see connected agents or
                    revoke their access.
                  </p>
                </section>
                <button className="outlined" onClick={() => setPanel('MCP connections')}>
                  <MessageCircle size={18} /> Open MCP connections
                </button>
              </div>
            )}
            {(panel === 'Account' || panel === 'Create account') && (
              <Account
                profile={profile}
                guest={chat.guest}
                checkout={count > 0}
                signup={panel === 'Create account'}
                switchMode={() => setPanel(panel === 'Account' ? 'Create account' : 'Account')}
                openMcp={() => setPanel('MCP connections')}
                openProfile={() => setPanel('Profile')}
                openOrders={() => setPanel('Your orders')}
                openHelp={() => setPanel('Help')}
                connectAfterLogin={connectAfterLogin}
              />
            )}
            {panel === 'MCP connections' && (
              <Connections
                guest={chat.guest}
                login={() => {
                  setConnectAfterLogin(true)
                  setPanel('Account')
                }}
              />
            )}
            {panel === 'Your orders' && (
              <div className="orderList">
                {chat.orders.length ? (
                  chat.orders.map((order) => (
                    <OrderRow key={order.order_id} order={order} send={send} busy={busy} />
                  ))
                ) : (
                  <>
                    <ReceiptText size={30} />
                    <p>{chat.guest ? 'Sign in to see your orders.' : 'No orders yet.'}</p>
                    {chat.guest && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => setPanel('Account')}
                      >
                        Sign in
                      </button>
                    )}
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
