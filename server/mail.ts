import { z } from 'zod'
import type { Database } from './db/index.ts'

export function mailSettings(env: NodeJS.ProcessEnv) {
  const key = env.BREVO_API_KEY?.trim()
  const from = env.MAIL_FROM?.trim()
  if (!key && !from) return
  if (!key || !from || !z.email().safeParse(from).success)
    throw new Error('Set both BREVO_API_KEY and a verified MAIL_FROM address, or leave both unset.')
  const origin = env.PUBLIC_ORIGIN?.trim() || 'https://eatwithtwiggy.vercel.app'
  if (!/^https:\/\/[a-z0-9.-]+\/?$/i.test(origin))
    throw new Error('Mail requires an HTTPS PUBLIC_ORIGIN.')
  return { key, from, link: new URL('/#chat', origin).href }
}

export function welcomeMessage(name: string, link: string) {
  const first = name.trim().split(/\s+/)[0]
  const safe = first.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return {
    subject: 'Welcome to Twiggy Genie! What are you craving?',
    textContent: `Welcome, ${first}! Try asking Genie for something spicy under ₹300. Check the total, delivery estimate and ingredients before confirming. Orders are simulated. Open Genie at ${link}`,
    htmlContent: `<!doctype html><html lang="en"><body style="margin:0;background:#faf4e9;color:#30251f;font:16px/1.6 Arial,sans-serif">
    <div style="max-width:540px;margin:28px auto;background:white;border:1px solid #eddac9;border-radius:24px;overflow:hidden">
    <div style="padding:32px;background:#ffebcb">
      <b style="font-size:20px">Twiggy <span style="color:#bc3812">Genie</span></b>
      <h1 style="font-size:38px;line-height:1.12;letter-spacing:-1px;margin:28px 0 12px">Welcome, ${safe}!<br>Let’s find <span style="color:#b83510">your first bite.</span></h1>
    </div>
    <div style="padding:32px"><p style="margin:0">Your account is ready. Tell Genie what sounds good, how much you want to spend and what to avoid.</p>
    <div style="padding:20px;margin:24px 0;border-radius:16px;background:#fff6e9"><b style="color:#92310e">Try asking</b><br>“Something spicy and vegetarian under ₹300, ready in 30 minutes.”</div>
    <a href="${link}" style="display:inline-block;font-weight:bold;background:#bc3812;color:white;padding:13px 25px;border-radius:12px;text-decoration:none">Open Genie &rarr;</a>
    <p style="margin:24px 0 0">Review your cart before confirming. You can change your preferences or connect an assistant from your account.</p></div>
    <div style="padding:18px 32px;border-top:1px solid #eee1d2;color:#695849;font-size:13px">Twiggy Genie · Hackathon demo<br>Orders are simulated. No payment or delivery will take place. If you didn’t sign up, you can ignore this email.</div></div></body></html>`,
  }
}

// Claim one job with a lease. A restart can retry with the same provider idempotency key.
export async function deliverNext(
  db: Database,
  config: NonNullable<ReturnType<typeof mailSettings>>,
  send = fetch,
) {
  const [job] = await db.query<{
    user_id: string
    email: string
    full_name: string
    attempts: number
  }>(`
    WITH next AS (
      SELECT user_id FROM welcome_emails WHERE status='pending' AND due_at<=now()
      ORDER BY due_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE welcome_emails w SET due_at=now()+interval '60 seconds', attempts=attempts+1
    FROM users u, next WHERE w.user_id=next.user_id AND u.id=w.user_id
    RETURNING w.user_id,w.attempts,u.email,u.full_name`)
  if (!job) return false
  let status = 'failed'
  try {
    const response = await send('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
      headers: { 'api-key': config.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Twiggy Genie', email: config.from },
        to: [{ email: job.email }],
        headers: { IdempotencyKey: job.user_id },
        ...welcomeMessage(job.full_name, config.link),
      }),
    })
    if (response.ok) status = 'sent'
    else if (response.status === 429 || response.status >= 500) status = 'pending'
    else if (
      response.status === 400 &&
      (await response.json().catch(() => ({}))).code === 'duplicate_parameter'
    )
      status = 'sent'
  } catch {
    status = 'pending'
  }
  if (status === 'pending' && job.attempts >= 3) status = 'failed'
  if (status === 'failed') console.error(JSON.stringify({ event: 'welcome_delivery_failed' }))
  await db.query(
    "UPDATE welcome_emails SET status=$1,due_at=now()+interval '1 minute' * attempts WHERE user_id=$2",
    [status, job.user_id],
  )
  return true
}

export function startMailWorker(db: Database, env: NodeJS.ProcessEnv) {
  const config = mailSettings(env)
  if (!config) return
  let running = false
  let timer: NodeJS.Timeout | undefined
  let again = false
  const poll = async () => {
    if (running) {
      again = true
      return
    }
    clearTimeout(timer)
    running = true
    try {
      for (let i = 0; i < 8; i++) if (!(await deliverNext(db, config))) break
      const next = await db.query("SELECT 1 FROM welcome_emails WHERE status='pending' LIMIT 1")
      if (next.length) timer = setTimeout(poll, 30000).unref()
    } catch {
      console.error(JSON.stringify({ event: 'mail_queue_error' }))
      timer = setTimeout(poll, 60000).unref()
    } finally {
      running = false
      if (again) {
        again = false
        void poll()
      }
    }
  }
  void poll()
  return poll
}
