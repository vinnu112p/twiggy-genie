import { useState } from 'react'
import type { Profile } from '../server/auth/index.ts'
import { api, CartConflict, DuplicateContact } from './client.ts'
import { ArrowRight, CircleHelp, History, Plug, UserRound } from 'lucide-react'
export const diets = {
  veg: 'Vegetarian',
  nonveg: 'Non-vegetarian',
  jain: 'Jain',
  eggetarian: 'Eggetarian',
}

function delivery(data: FormData, profile: Profile): Profile {
  const address = String(data.get('address')).trim() || undefined
  const city = data.get('city') as Profile['city']
  return {
    address,
    city,
    location: city === profile.city && address === profile.address ? profile.location : undefined,
    diet: data.get('diet') as Profile['diet'],
    budget: Number(data.get('budget')),
    allergens: data.getAll('allergen') as Profile['allergens'],
  }
}
function Delivery({ profile, required = false }: { profile: Profile; required?: boolean }) {
  return (
    <>
      <label>
        Delivery city
        <select name="city" defaultValue={profile.city}>
          {['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune'].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        {required ? 'Delivery address or landmark' : 'Address (optional)'}
        <input
          name="address"
          required={required}
          minLength={required ? 3 : 1}
          autoComplete="street-address"
          maxLength={250}
          placeholder="Use a sample address for this demo"
          defaultValue={profile.address}
        />
        <span className="fieldError" aria-live="polite" />
      </label>
      <small>Delivery estimates use your city’s centre unless coordinates are saved.</small>
      <div className="row">
        <label>
          Diet
          <select name="diet" defaultValue={profile.diet}>
            {Object.entries(diets).map(([v, d]) => (
              <option key={v} value={v}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label>
          Budget (₹)
          <input
            type="number"
            name="budget"
            defaultValue={profile.budget}
            required
            min="1"
            max="1000000"
          />
        </label>
      </div>
      <fieldset>
        <legend>Allergens to avoid</legend>
        {(['peanut', 'dairy', 'egg', 'soy', 'tree_nut', 'shellfish', 'gluten'] as const).map(
          (a) => (
            <label key={a}>
              <input
                type="checkbox"
                name="allergen"
                value={a}
                defaultChecked={profile.allergens.includes(a)}
              />
              {a.replace('_', ' ')}
            </label>
          ),
        )}
      </fieldset>
    </>
  )
}
export function Preferences({
  profile,
  save,
}: {
  profile: Profile
  save: (p: Profile) => Promise<void>
}) {
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        setBusy(true)
        setError('')
        setSaved(false)
        try {
          await save(delivery(new FormData(e.currentTarget), profile))
          setSaved(true)
        } catch (e) {
          setError((e as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <Delivery profile={profile} />
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Preferences saved.</p>}
      <button className="primary" disabled={busy}>
        {busy ? 'Saving…' : 'Save preferences'}
      </button>
    </form>
  )
}

function validate(input: HTMLInputElement) {
  const value = input.value.trim()
  const mobile = /^(?:\+?91|0)?[6-9]\d{9}$/.test(value.replace(/[ ()-]/g, ''))
  let message = ''
  if (input.name === 'name' && !/^[\p{L}\p{M} .'’-]{2,80}$/u.test(value))
    message = 'Enter your name using at least two characters.'
  if (input.name === 'identifier' && !mobile && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))
    message = 'Enter an email or an Indian mobile number.'
  if (input.name === 'mobile' && value && !mobile)
    message = 'Enter a 10-digit Indian mobile number.'
  if (input.name === 'password' && input.value.length < 8) message = 'Use at least 8 characters.'
  if (input.name === 'email' && (!value || input.validity.typeMismatch))
    message = 'Enter a valid email address.'
  if (input.name === 'address' && value.length < 3)
    message = 'Enter a delivery landmark or sample address.'
  input.setCustomValidity(message)
  input.setAttribute('aria-invalid', String(!!message))
  const hint = input.parentElement?.querySelector('.fieldError')
  if (hint) hint.textContent = message
  return !message
}

export function Account({
  profile,
  guest,
  checkout,
  signup,
  switchMode,
  openMcp,
  openProfile,
  openOrders,
  openHelp,
  connectAfterLogin,
}: {
  profile: Profile
  guest: boolean
  checkout: boolean
  signup: boolean
  switchMode: () => void
  openMcp: () => void
  openProfile: () => void
  openOrders: () => void
  openHelp: () => void
  connectAfterLogin: boolean
}) {
  const [details, setDetails] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [duplicate, setDuplicate] = useState<DuplicateContact>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [identifier, setIdentifier] = useState('')
  const [mobile, setMobile] = useState('')
  if (!guest)
    return (
      <div className="fields">
        <p>Signed in · {profile.city}</p>
        <div className="accountOptions">
          <button onClick={openProfile}>
            <UserRound size={20} />
            <span>Profile</span>
            <ArrowRight size={16} />
          </button>
          <button onClick={openOrders}>
            <History size={20} />
            <span>Orders</span>
            <ArrowRight size={16} />
          </button>
          <button onClick={openMcp}>
            <Plug size={20} />
            <span>MCP connections</span>
            <ArrowRight size={16} />
          </button>
          <button onClick={openHelp}>
            <CircleHelp size={20} />
            <span>Help</span>
            <ArrowRight size={16} />
          </button>
        </div>
        <button
          className="outlined"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await api('auth/logout', {})
              sessionStorage.removeItem('twiggy-token')
              sessionStorage.removeItem('twiggy-member')
              location.reload()
            } catch (e) {
              setBusy(false)
              setError((e as Error).message)
            }
          }}
        >
          Log out
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    )
  function reset() {
    setError('')
    setDuplicate(undefined)
    setConflict(false)
    setDetails(false)
    setReveal(false)
  }
  return (
    <form
      className="fields"
      noValidate
      onBlur={(e) => {
        if (e.target instanceof HTMLInputElement && e.target.name !== duplicate?.field)
          validate(e.target)
      }}
      onInput={(e) => {
        if (e.target instanceof HTMLInputElement) {
          if (duplicate?.field === e.target.name) setDuplicate(undefined)
          validate(e.target)
        }
      }}
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const node = e.currentTarget
        for (const field of node.querySelectorAll('input')) {
          if (field.closest('[hidden]')) continue
          if (!validate(field) || !field.checkValidity()) {
            field.focus()
            field.reportValidity()
            return
          }
        }
        setBusy(true)
        setError('')
        setDuplicate(undefined)
        const data = new FormData(node)
        const handle = identifier.trim()
        const contact = { email: handle, mobile: mobile.trim() || undefined }
        const body = signup
          ? {
              ...contact,
              name: data.get('name'),
              profile: delivery(data, profile),
            }
          : handle.includes('@')
            ? { email: handle }
            : { mobile: handle }
        try {
          if (signup && !details) {
            await api('auth/signup/check', contact)
            setDetails(true)
            setReveal(false)
            setBusy(false)
            requestAnimationFrame(() => node.querySelector('select')?.focus())
            return
          }
          const result = await api<{ token: string; transferred?: boolean }>(
            'auth/' + (signup ? 'signup' : 'login'),
            { ...body, password: data.get('password') },
            'POST',
            data.has('skipCart') ? null : undefined,
          )
          sessionStorage.setItem('twiggy-token', result.token)
          if (result.transferred) sessionStorage.setItem('twiggy-review', 'true')
          history.replaceState(null, '', connectAfterLogin ? '#mcp' : '#chat')
          location.reload()
        } catch (e) {
          if (e instanceof DuplicateContact) {
            setDetails(false)
            setDuplicate(e)
            setBusy(false)
            requestAnimationFrame(() =>
              node.querySelector<HTMLInputElement>('input[name=' + e.field + ']')?.focus(),
            )
            return
          }
          setConflict(e instanceof CartConflict)
          setError((e as Error).message)
          if (signup && !(e instanceof CartConflict)) setDetails(false)
          setBusy(false)
        }
      }}
    >
      {signup ? (
        <p className="sectionLabel">
          {details ? '2 of 2 · Delivery & food preferences' : '1 of 2 · Your details'}
        </p>
      ) : (
        <p>
          {connectAfterLogin
            ? 'Sign in to manage your assistant connections.'
            : checkout
              ? 'We’ll check your cart against your saved preferences. You’ll confirm the order after signing in.'
              : 'Welcome back. Sign in to access your cart and recent orders.'}
        </p>
      )}
      <div className="group" hidden={details} inert={busy}>
        {signup && (
          <label>
            Full name
            <input name="name" required maxLength={80} autoComplete="name" />
            <span className="fieldError" aria-live="polite" />
          </label>
        )}
        <label>
          {signup ? 'Email' : 'Email or mobile number'}
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
            name={signup ? 'email' : 'identifier'}
            aria-describedby={duplicate?.field === 'email' ? 'email-conflict' : undefined}
            aria-invalid={duplicate?.field === 'email' || undefined}
            maxLength={254}
            type={signup ? 'email' : 'text'}
            autoCapitalize="none"
            autoComplete={signup ? 'email' : 'username'}
          />
          <span className="fieldError" aria-live="polite" />
          {duplicate?.field === 'email' && (
            <span className="fieldError" id="email-conflict" role="alert">
              {duplicate.message}
            </span>
          )}
        </label>
        {signup && (
          <label>
            Mobile number (optional)
            <input
              type="tel"
              name="mobile"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              aria-describedby={duplicate?.field === 'mobile' ? 'mobile-conflict' : undefined}
              aria-invalid={duplicate?.field === 'mobile' || undefined}
              inputMode="tel"
              maxLength={24}
              placeholder="+91"
              autoComplete="tel"
            />
            <span className="fieldError" aria-live="polite" />
            {duplicate?.field === 'mobile' && (
              <span className="fieldError" id="mobile-conflict" role="alert">
                {duplicate.message}
              </span>
            )}
            <small>Use your Indian number to sign in with a password.</small>
          </label>
        )}
        <label>
          Password
          <input
            name="password"
            key={signup ? 'new' : 'current'}
            type={reveal ? 'text' : 'password'}
            required
            minLength={8}
            maxLength={128}
            placeholder="At least 8 characters"
            autoComplete={signup ? 'new-password' : 'current-password'}
          />
          <span className="fieldError" aria-live="polite" />
        </label>
        <label className="reveal">
          <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} />
          Show password
        </label>
      </div>
      {signup && (
        <div hidden={!details} className="group">
          <Delivery required profile={profile} />
          <small>
            Use a sample address. No real deliveries or payments. Your account saves these
            preferences for future orders.
          </small>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {conflict && !signup && (
        <label>
          <input type="checkbox" name="skipCart" /> Sign in without my guest cart
        </label>
      )}
      <div className="advance">
        {details && (
          <button disabled={busy} type="button" onClick={reset}>
            Back
          </button>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Please wait…' : signup ? (details ? 'Create account' : 'Continue') : 'Sign in'}
        </button>
      </div>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => {
          if (duplicate?.field === 'mobile') setIdentifier(mobile.trim())
          if (!signup && !identifier.includes('@')) {
            setMobile(identifier)
            setIdentifier('')
          }
          reset()
          switchMode()
        }}
      >
        {signup ? 'Already registered? Sign in' : 'Create an account'}
      </button>
      {!signup && !connectAfterLogin && (
        <button type="button" className="outlined" onClick={openMcp}>
          <Plug size={18} />
          MCP connections
        </button>
      )}
    </form>
  )
}
