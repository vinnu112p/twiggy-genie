import { useEffect, useState } from 'react'
import { Copy, Plug, RefreshCw } from 'lucide-react'
import { api, mcpEndpoint } from './client.ts'

type Agent = {
  id: string
  label: string
  client_name: string | null
  last_used: string | null
  expires_at: string
}
const time = (v: string) =>
  new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export function Connections({ guest, login }: { guest: boolean; login: () => void }) {
  const [agents, setAgents] = useState<Agent[]>()
  const [secret, setSecret] = useState<{ id: string; token: string }>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState('')
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function refresh() {
    setAgents(await api<Agent[]>('connections'))
  }
  useEffect(() => {
    if (!guest) void run(refresh)
  }, [guest])
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setMessage('Copied to clipboard.')
    } catch {
      setError('Clipboard unavailable. Select the text and copy it manually.')
    }
  }
  return (
    <div className="fields">
      <p>
        Connect a trusted assistant to your Twiggy cart using Streamable HTTP. It can view your
        delivery details, edit the cart and place or cancel simulated orders.
      </p>
      <details className="connectionHelp">
        <summary>How to connect an assistant</summary>
        <ol>
          <li>Create a separate token for your assistant.</li>
          <li>In its connection settings, add the server URL below as a remote MCP server.</li>
          <li>
            Use the token as the bearer credential. Return here to review status or revoke access.
          </li>
        </ol>
        <p>Your client must support remote MCP with a bearer token.</p>
      </details>
      <div className="connection">
        <strong>MCP server URL</strong>
        <code>{mcpEndpoint}</code>
        <button onClick={() => copy(mcpEndpoint)}>
          <Copy size={16} /> Copy URL
        </button>
      </div>
      {guest ? (
        <button className="primary" onClick={login}>
          Sign in to connect
        </button>
      ) : (
        <>
          {secret ? (
            <div className="key">
              <label>
                Private bearer token
                <textarea
                  readOnly
                  rows={3}
                  value={secret.token}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <small>
                Shown once. Add the URL to your assistant’s MCP settings and paste this token in its
                bearer field. Never paste it into chat. Access expires in 24 hours.
              </small>
              <button className="outlined" onClick={() => copy(secret.token)}>
                <Copy size={16} />
                Copy token
              </button>
              <button
                className="primary"
                onClick={() => {
                  setSecret(undefined)
                  void run(refresh)
                }}
              >
                Done
              </button>
            </div>
          ) : (
            <form
              className="group"
              onSubmit={(e) => {
                e.preventDefault()
                const form = e.currentTarget
                const label = new FormData(form).get('label')
                void run(async () => {
                  setSecret(await api<{ id: string; token: string }>('connections', { label }))
                  await refresh()
                })
              }}
            >
              <label>
                Assistant name
                <input name="label" maxLength={48} placeholder="e.g. Claude Desktop" required />
              </label>
              <button className="primary" disabled={busy || !agents || agents.length >= 5}>
                <Plug size={18} /> Create 24-hour token
              </button>
              <small>Use a separate token for each assistant. You can have up to five.</small>
            </form>
          )}
          <div className="line">
            <strong>Your assistants</strong>
            <button
              disabled={busy}
              aria-label="Refresh connections"
              onClick={() => void run(refresh)}
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>
          {busy && <p role="status">Updating connections…</p>}
          {agents?.length === 0 && <p>No assistants yet. Create a token to get started.</p>}
          {agents?.map((a) => (
            <div className="connection" key={a.id}>
              <strong>{a.label}</strong>
              <small>
                {a.last_used ? 'Last access · ' + time(a.last_used) : 'Waiting for first use'}
              </small>
              {a.client_name && <small>Reported client · {a.client_name}</small>}
              <small>Expires · {time(a.expires_at)}</small>
              {confirm === a.id ? (
                <div className="advance">
                  <button disabled={busy} onClick={() => setConfirm('')}>
                    Keep
                  </button>
                  <button
                    className="danger"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await api('connections/' + a.id, undefined, 'DELETE')
                        if (secret?.id === a.id) setSecret(undefined)
                        setConfirm('')
                        setMessage('Access revoked.')
                        await refresh()
                      })
                    }
                  >
                    Confirm revocation
                  </button>
                </div>
              ) : (
                <button disabled={busy} onClick={() => setConfirm(a.id)}>
                  Revoke access
                </button>
              )}
            </div>
          ))}
        </>
      )}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
