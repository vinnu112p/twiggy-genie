import { useState } from 'react'
import type { Profile } from '../server/auth/index.ts'
import { api, CartConflict } from './client.ts'
export const diets = {
  veg: 'Vegetarian',
  nonveg: 'Non-vegetarian',
  jain: 'Jain',
  eggetarian: 'Eggetarian',
}
export function Preferences({
  profile,
  save,
}: {
  profile: Profile
  save: (profile: Profile) => Promise<void>
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        setBusy(true)
        try {
          const address = String(data.get('address')).trim() || undefined
          const city = data.get('city') as Profile['city']
          const location =
            city === profile.city && address === profile.address ? profile.location : undefined
          await save({
            city,
            address,
            location,
            diet: data.get('diet') as Profile['diet'],
            budget: Number(data.get('budget')),
            allergens: data.getAll('allergen') as Profile['allergens'],
          })
        } catch (e) {
          setError((e as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <label>
        Delivery city
        <select name="city" defaultValue={profile.city}>
          {['Bengaluru', 'Chennai', 'Delhi', 'Hyderabad', 'Mumbai', 'Pune'].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Address (optional)
        <input
          name="address"
          maxLength={250}
          placeholder="Street, building, apartment"
          defaultValue={profile.address}
        />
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
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        Save preferences
      </button>
    </form>
  )
}

export function Account({
  profile,
  guest,
  checkout,
}: {
  profile: Profile
  guest: boolean
  checkout: boolean
}) {
  const [signup, setSignup] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!guest)
    return (
      <div className="fields">
        <p>Signed in · {profile.city}</p>
        <button
          className="primary"
          onClick={async () => {
            try {
              await api('auth/logout', {})
              sessionStorage.removeItem('twiggy-token')
              location.reload()
            } catch (e) {
              setError((e as Error).message)
            }
          }}
        >
          Log out
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    )
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const form = new FormData(e.currentTarget)
        const data = { email: form.get('email'), password: form.get('password') }
        try {
          const result = await api<{ token: string; transferred?: boolean }>(
            'auth/' + (signup ? 'signup' : 'login'),
            signup ? { ...data, profile } : data,
            'POST',
            form.has('skipCart') ? null : undefined,
          )
          sessionStorage.setItem('twiggy-token', result.token)
          if (result.transferred) sessionStorage.setItem('twiggy-review', 'true')
          location.reload()
        } catch (e) {
          setConflict(e instanceof CartConflict)
          setError((e as Error).message)
          setBusy(false)
        }
      }}
    >
      <p>
        {checkout
          ? 'We’ll bring your cart with you. Review and confirm it after signing in.'
          : signup
            ? 'Your current preferences will carry over.'
            : 'Sign in to use your saved preferences.'}
      </p>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          minLength={8}
          maxLength={128}
          placeholder="At least 8 characters"
          autoComplete={signup ? 'new-password' : 'current-password'}
          required
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {conflict && !signup && (
        <label>
          <input type="checkbox" name="skipCart" /> Sign in without my guest cart
        </label>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
      </button>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => {
          setSignup(!signup)
          setConflict(false)
          setError('')
        }}
      >
        {signup ? 'Already registered? Sign in' : 'Create an account'}
      </button>
    </form>
  )
}
