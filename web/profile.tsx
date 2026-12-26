import { useEffect, useState } from 'react'
import type { AccountDetails, Profile } from '../server/auth/index.ts'
import { Preferences } from './account.tsx'
import { api } from './client.ts'

export function AccountProfile({
  profile,
  save,
}: {
  profile: Profile
  save: (value: Profile) => Promise<void>
}) {
  const [account, setAccount] = useState<AccountDetails>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [mobile, setMobile] = useState('')

  async function loadDetails() {
    setLoading(true)
    setError('')
    try {
      const details = await api<AccountDetails>('account')
      setAccount(details)
      setEmail(details.email)
      setMobile(details.mobile ?? '')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadDetails()
  }, [])
  const contactChanged =
    !!account &&
    (email.trim().toLowerCase() !== account.email || mobile.trim() !== (account.mobile ?? ''))

  return (
    <div className="profileSections">
      <section aria-labelledby="account-details">
        <h3 id="account-details">Account details</h3>
        {loading && <p role="status">Loading your details…</p>}
        {!loading && !account && (
          <div className="fields">
            <p role="alert">{error}</p>
            <button className="outlined" onClick={() => void loadDetails()}>
              Try again
            </button>
          </div>
        )}
        {account && (
          <form
            className="fields"
            onSubmit={async (event) => {
              event.preventDefault()
              if (busy) return
              const form = event.currentTarget
              const values = new FormData(form)
              setError('')
              setNote('')
              setBusy(true)
              try {
                const updated = await api<AccountDetails>(
                  'account',
                  {
                    name: values.get('name'),
                    email,
                    mobile: mobile.trim() || null,
                    password: contactChanged ? values.get('password') : undefined,
                  },
                  'PUT',
                )
                setAccount(updated)
                setEmail(updated.email)
                setMobile(updated.mobile ?? '')
                setNote('Account details saved.')
              } catch (err) {
                setError((err as Error).message)
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              Full name
              <input
                name="name"
                defaultValue={account.name ?? ''}
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                maxLength={254}
                autoComplete="email"
              />
            </label>
            <label>
              Mobile number (optional)
              <input
                type="tel"
                value={mobile}
                onChange={(event) => setMobile(event.target.value)}
                maxLength={24}
                autoComplete="tel"
              />
            </label>
            {contactChanged && (
              <label>
                Current password
                <input
                  name="password"
                  type="password"
                  required
                  maxLength={128}
                  autoComplete="current-password"
                />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            {note && <p role="status">{note}</p>}
            <button className="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save account details'}
            </button>
          </form>
        )}
      </section>
      <section aria-labelledby="delivery-details">
        <h3 id="delivery-details">Delivery and food preferences</h3>
        <Preferences profile={profile} save={save} />
      </section>
    </div>
  )
}
