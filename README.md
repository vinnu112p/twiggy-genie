# Twiggy Genie

**Food ordering by conversation, on the web and over MCP.**

Tell Genie what you want to eat, what you avoid and how much you want to spend. It searches 3,000 dishes from 120 restaurants across six Indian cities, checks your constraints and asks you to review a simulated order before placing it.

[Live demo](https://eatwithtwiggy.vercel.app/) · [Architecture](ARCHITECTURE.md) · [MCP setup](#connect-an-mcp-client) · [Evaluation](#evaluation)

> Find something spicy and vegetarian in Bengaluru under ₹300, in 30 minutes, without peanuts.

With the sample profile, Genie can find Mysore Masala Dosa at Sweet Corner 85 for **₹272** with an estimated **19-minute** delivery time. Asking for two would put the total above ₹300, so Genie asks before changing the cart.

Built for **AccioJob Round 2 · AI Engineer**. Orders and delivery are simulated. Food photos illustrate the dishes.

## Try the live demo

1. Open [Twiggy Genie](https://eatwithtwiggy.vercel.app/) and choose **Chat with Genie**. Use **Under ₹300** or type the sample prompt above. Guest browsing needs no login.
2. Add an eligible dish and select **Review order**. Sign in or create a test account at checkout. Genie rechecks the cart against the account’s preferences.
3. Review the items, ETA and total, then confirm in a separate message. Open **Orders** to track or cancel the simulated order.

### Test login

Create your own disposable test account from the [sign-up page](https://eatwithtwiggy.vercel.app/#signup). Use the name **Demo Diner**, a unique test email such as `twiggy-review-<your-unique-suffix>@example.com`, and a new password of at least eight characters. Choose **Bengaluru**, set a sample address such as **12 Demo Lane, Bengaluru**, choose **Vegetarian**, and add **peanut** as an exclusion. The demo does not require inbox verification. Sign back in with that email and password to test returning-user behavior. Each reviewer gets a separate cart and order history.

For automated or MCP testing, use the [evaluator token route](#evaluator-access). It creates an isolated identity immediately without browser registration.

## Feature status

| Capability | Status |
| --- | --- |
| Guest browsing, signup, sign-in, profile preferences and order history | Live |
| Streaming English and Hinglish chat, visible tool activity and live cart | Live |
| Catalogue search by budget, ETA, spice, diet and allergens | Live |
| Order preview, confirmation, double approval above ₹2,000, tracking and cancellation | Live |
| Authenticated Streamable HTTP with eight tools | Live. Deployed SDK and MCP Inspector exercised all eight. A Claude search was verified. |
| Optional welcome email | Implemented. Live inbox delivery is unverified. |
| In-chat dish cards for compatible MCP hosts | Verified locally. Hosted rollout and live client checks are pending. |
| ChatGPT web account linking and Gemini web setup in India | ChatGPT OAuth is pending. Gemini custom apps depend on Google’s regional availability. |

## Quick start

Use Node.js **24.7+** and npm. Download the organiser’s **Twiggy Genie v1** dataset from the challenge portal. Extract it as `twiggy_genie_v1/` at the repository root. Keep the original `restaurants.json`, `dishes.json` and `intents.json` files. The supplied dataset is distributed separately.

```bash
git clone https://github.com/vinnu112p/twiggy-genie.git
cd twiggy-genie
npm ci
npm start
```

Open [the local app](http://127.0.0.1:3000/). Startup builds the web client and seeds an embedded PostgreSQL database using PGlite. The rule-based interpreter works with no provider credentials.

Copy [`.env.example`](.env.example) to `.env` to enable Groq or override the defaults.

| Variable | Used for |
| --- | --- |
| `GROQ_API_KEY`, `GROQ_MODEL` | Optional model interpretation. The default model is `openai/gpt-oss-20b`. |
| `DATABASE_URL` | Pooled PostgreSQL connection for production. Local development uses PGlite by default. |
| `DATASET_DIR` | Optional catalogue directory override. |
| `HOST`, `PORT` | Bind address. Local defaults are `127.0.0.1:3000`. |
| `PUBLIC_ORIGIN`, `VITE_API_ORIGIN` | Render’s allowed browser origin and Vercel’s public API origin. |
| `BREVO_API_KEY`, `MAIL_FROM` | Optional welcome mail. Both values are needed for sending. |

Keep the database, Groq and mail credentials on the server.

## Connect an MCP client

The **Streamable HTTP** endpoint is `https://twiggy-genie-zco9.onrender.com/mcp`.

For your own cart, sign into Twiggy and open [Account → MCP connections](https://eatwithtwiggy.vercel.app/#mcp). Create a 24-hour token for each assistant. In Claude, open **Plugins → Add → Add custom connector** and enter the endpoint. Choose **API key → Authorization: Bearer** and paste only the token. Enable Twiggy in the conversation. The Connections panel shows usage and lets you revoke access. Keep the token in the client’s connection settings. [Claude connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

### Evaluator access

`POST /api/eval/token` accepts a profile and returns `{"token":"..."}`. Send that token as `Authorization: Bearer <token>` in MCP Inspector or another compatible client. Each request creates an isolated identity with an empty cart. Use the same token throughout a scenario.

```powershell
$base = 'https://twiggy-genie-zco9.onrender.com'
$profile = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$session = Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body $profile
Set-Clipboard -Value $session.token
```

| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Find eligible dishes. Sample input `{"min_spice":4,"max_price":299,"max_eta_minutes":30}`. |
| `get_menu` | Read a restaurant’s menu and reasons for ineligibility. Sample restaurant ID `R085`. |
| `add_to_cart` | Add, update, remove or swap a dish by ID. Sample dish ID `D2114`. |
| `view_cart` | Read current items, total and ETA. |
| `preview_order` | Return a validated cart summary and a five-minute `confirmation_id`. |
| `place_order` | Place the approved preview. Orders above ₹2,000 require a separate second confirmation. |
| `track_order` | Read an owned order’s simulated status. |
| `cancel_order` | Cancel an owned order before preparation begins. |

External assistants should show the preview and wait for a separate approval before placement.

## Architecture and deployment

**React and Vite** serve the UI from Vercel. **Express and the MCP TypeScript SDK** on Render expose the commerce tools. Genie uses **Groq through the Vercel AI SDK** to interpret requests. Commerce checks eligibility and applies changes in **Neon PostgreSQL**. See the [deployment diagram, data model and trade-offs](ARCHITECTURE.md).

- **Render** uses `npm ci --omit=dev` and `node server/index.ts`. Set `NODE_ENV=production`, `HOST=0.0.0.0`, the private `DATABASE_URL` and optional Groq settings. Seed a fresh database from the local dataset with `npm run db:seed`. Use `/ping` for liveness and `/health` for readiness.
- **Vercel** builds a static site from [vercel.json](vercel.json). `VITE_API_ORIGIN` points to Render. The repo supplies the live default. For a different deployment, update the browser origin allowlist on Render and the API origin in the site’s content security policy.
- The first request after inactivity can take longer while the free service wakes. Check [process status](https://twiggy-genie-zco9.onrender.com/ping) or [backend readiness](https://twiggy-genie-zco9.onrender.com/health) if an assistant times out.

## Evaluation

Run these commands after local setup and once the supplied dataset is available.

| Command | Coverage |
| --- | --- |
| `npm run check` | TypeScript and integration tests with disposable databases. |
| `npm run build` | Production frontend bundle. |
| `npm run smoke -- https://twiggy-genie-zco9.onrender.com` | Live MCP discovery and a menu lookup with a fresh evaluator identity. |
| `npm run eval -- --local` | All 40 sample intents with the offline interpreter. |
| `npm run eval` | The same cases with the configured model. |
| `npm run eval -- --hosted` | The same cases against Render. Uses the deployment’s Groq quota. |

The [evaluation runner](tests/evaluate.ts) gives each case a fresh identity and checks the expected catalogue, constraints, approval flow and simulated order state. Expected answers are used by the scorer only. Reports go to `output/eval-*.json`.

| Run | Success | Detected constraint violations | Mean tool calls | Mean latency | p95 | Estimated cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hosted Groq, 27 Dec 2026 IST | 32/40 | 0 | 3.85 | 1,021 ms | 1,477 ms | US$0.00561 for 39 cases with usage |
| Offline rules, 27 Dec 2026 IST | 34/40 | 0 | 4.05 | 20 ms | 43 ms | US$0 |
| Hosted Groq, 23 Dec 2026 | 34/40 | 0 | 4.05 | 1,461 ms | 2,139 ms | US$0.00584 |

All 40 cases count toward success. Six cases failed in both recent runs because the catalogue or starting state could not reach the expected outcome. The hosted run also had one invalid model response and one additional search miss. Tests separately cover dietary rejection, cross-user access, expired previews, duplicate placement, double confirmation and late cancellation.

## AI usage log

| Tool | Use |
| --- | --- |
| OpenAI Codex | Assisted with interpreting the brief, implementation, debugging, documentation and verification. |
| OpenAI ImageGen | Created illustrative food artwork for the landing page and visual ordering flow. |
| Groq `openai/gpt-oss-20b` | Interprets diner requests at runtime. Typed tools and commerce rules enforce eligibility and checkout. |
| Claude | Used as an external MCP client for a live search demonstration. |
