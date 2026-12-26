# Twiggy Genie

Order food in English or Hinglish through a web chat or an MCP client. Genie searches a six-city catalogue, checks dietary restrictions, and asks for approval before placing a simulated order.

> “Order something spicy under ₹300 within 30 minutes, no peanuts. I’m vegetarian.”

With the sample Bengaluru profile, a matching option is Mysore Masala Dosa at Sweet Corner 85 for ₹272, with an estimated delivery time of 19 minutes. “Make it two” would exceed ₹300, so Genie asks for a revised budget before changing the cart.

**AccioJob Round 2 · AI Engineer (Build)**

[Open Twiggy Genie](https://eatwithtwiggy.vercel.app/) · [Service health](https://twiggy-genie-zco9.onrender.com/health)

[Quick start](#quick-start) · [MCP setup](#connect-an-mcp-client) · [Architecture](#architecture) · [Evaluation](#evaluation)

Select **Chat with Genie**, then **Under ₹300** or describe a meal in chat. Compare prices, dietary labels, listed allergens and delivery estimates before adding anything. The food images are illustrations. Ingredient and allergen information comes from the supplied catalogue. You can search, change preferences, edit your cart and review the total as a guest. Choose **Sign in to order** or **Create an account** to finish checkout.

Vercel hosts the static website. The browser calls the Render API directly. [Backend status](https://twiggy-genie-zco9.onrender.com/ping) checks Express without querying Neon or Groq. [Service health](https://twiggy-genie-zco9.onrender.com/health) also checks PostgreSQL. The first request after inactivity can take longer while Render or Neon wakes up.

## Quick start

Use Node.js 24.7 or newer and npm. [Release checklist](CHECKLIST.md) covers demo readiness and remaining launch work.

```bash
git clone https://github.com/vinnu112p/twiggy-genie.git
cd twiggy-genie
npm ci
```

Extract the organiser’s **Twiggy Genie v1** archive from the Round 2 challenge portal. The dataset is a separate input and is excluded from this repository. Keep the original IDs and place the extracted folder in the project root.

```text
twiggy_genie_v1/
  restaurants.json
  dishes.json
  intents.json
```

Copy `.env.example` to `.env` and add a [Groq API key](https://console.groq.com/keys) for model-assisted interpretation. With no credentials, a local rule-based interpreter handles common requests. Both modes call the same MCP server.

```bash
npm run check
npm start
```

Open [Genie](http://127.0.0.1:3000/) and check [service health](http://127.0.0.1:3000/health). Startup builds the React client, creates the database schema and imports missing catalogue records. Opening chat starts a guest session. You can also sign in from the header before choosing food.

| Setting | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Private server credential. Never expose it to the browser or commit it. |
| `GROQ_MODEL` | Defaults to `openai/gpt-oss-20b`. The model must support tool calling. |
| `DATABASE_URL` | Required in production. Local development defaults to PGlite in `.data/`. |
| `DATASET_DIR` | Optional path to the directory containing the three JSON files. |
| `HOST`, `PORT` | Default bind address is `127.0.0.1:3000`. |
| `PUBLIC_ORIGIN` | Render only. Exact allowed browser origin, default `https://eatwithtwiggy.vercel.app` on Render. |
| `VITE_API_ORIGIN` | Vercel only. Public API origin, default `https://twiggy-genie-zco9.onrender.com` in `vercel.json`. |
| `BREVO_API_KEY` | Optional server-only Brevo API key for welcome messages. |
| `MAIL_FROM` | Verified Brevo sender address. Set both mail variables together or leave both unset. |

Restart after changing the environment. Without a Groq key, Genie uses the offline interpreter.

### Deploy the backend to Render

1. Use Node.js 24 and a pooled Neon PostgreSQL connection. For a new database, set `DATABASE_URL` privately in the local `.env` and run `npm run db:seed` once with the dataset. An already seeded database needs no reimport.
2. Create a Node web service from the repository root. Use `npm ci --omit=dev` for the build and `node server/index.ts` to start. Render serves the API only and redirects the homepage to the configured frontend.
3. Set `NODE_ENV=production`, `HOST=0.0.0.0` and the private `DATABASE_URL` and `GROQ_API_KEY` on Render. Let Render set `PORT`. Set `PUBLIC_ORIGIN` if your website differs from the default above. Use `/ping` for the platform health check.
4. Check `/health`, then run `npm run smoke -- https://your-service.onrender.com` for authenticated MCP discovery and menu lookup.

### Deploy the frontend to Vercel

1. Import the repository root as a Vite project with Node.js 24.7 or newer. [vercel.json](vercel.json) builds the static site into `dist`. Set `VITE_API_ORIGIN` only to override the default Render URL. Use the HTTPS origin without `/api` and update the `connect-src` allowlist in `vercel.json` when changing API hosts.
2. Keep database and model secrets on Render. The Vercel frontend needs neither. Redeploy after changing any build variables.
3. Open the production domain and try a search. Browser calls to `/api/*` go directly to Render. For a different frontend domain, change `PUBLIC_ORIGIN` on Render to match it exactly. For automated evaluation and external assistants, use the Render base URL.

### Account setup and welcome email

[Create an account](https://eatwithtwiggy.vercel.app/#signup) with a name, email and password, then choose the city, a sample delivery address, diet, budget and allergens. An optional Indian mobile number can also be used to sign in. It is a login identifier, with no SMS or ownership verification. Use demo details. Earlier accounts can still sign in by email.

On **Continue**, the guest session checks for an existing email or mobile number before asking for delivery details. Registration checks uniqueness again at insertion. A conflict highlights the field and lets the user switch to sign-in without losing the cart. The check is rate-limited because it discloses whether a contact is registered. Login errors remain generic.

On startup [the migration](server/db/migrations/001_accounts.sql) adds nullable account fields, indexes, assistant credentials and a welcome email queue in a transaction. Existing data stays in place. The database role must be able to apply schema changes.

For optional welcome messages, [verify a sender in Brevo](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email) named **Twiggy Genie** and [create an API key](https://help.brevo.com/hc/en-us/articles/40159485019794-Create-and-manage-your-API-keys). Add the two mail values to Render and redeploy. Use the verified email alone as `MAIL_FROM`. The [HTML and plain-text template](server/mail.ts) links back to the frontend. Test with a new address you control. Check transaction logs in Brevo for delivery. Account creation queues one message only when both settings are present. Transient failures are retried up to three total attempts. The database retains failed jobs. With a sleeping service, retries may wait until its next start.

### Try a conversation

1. Ask “Show me dosa for two under ₹800”, then “cheaper please”. The shortlist keeps the quantity and spending cap.
2. Select a suggestion or say “dusra wala add karo” for the second option. Check the item count, address, total and ETA.
3. Sign in with email and password, or choose **Create an account**. Genie checks the cart against the account’s saved preferences and shows a fresh review. If the account already has items or the guest cart conflicts with the profile, you can edit the guest cart or sign in without transferring it.
4. Answer “haan” in a separate message to approve, or “nahi” to decline. Use **Orders** to track or cancel. Your ten most recent orders appear when you sign back in.

## Connect an MCP client

**For your own cart** open [MCP connections](https://eatwithtwiggy.vercel.app/#mcp) or choose **Account → MCP connections** in Genie. Sign in and enter an assistant name. Create a 24-hour token and copy it once. Use the displayed URL and the bearer token field in a compatible client. Keep the token out of chat and source control. Give each client a separate token. Refresh to see the client-reported name, last access and expiry. Revoke to deny future requests immediately. The panel lists only tokens issued through that account. Evaluator sessions are separate. Token holders can read delivery details and perform simulated cart and order actions.

**For automated evaluation** use the following contract. The hosted **Streamable HTTP** endpoint is `https://twiggy-genie-zco9.onrender.com/mcp`. Obtain a fresh evaluator identity with `POST /api/eval/token`. Run the following in PowerShell. To test locally, change `$base` to `http://127.0.0.1:3000`.

```powershell
$base = 'https://twiggy-genie-zco9.onrender.com'
$body = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$session = Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body $body
$headers = @{ Authorization = "Bearer $($session.token)" }
Invoke-RestMethod -Uri "$base/api/restaurants/R001/menu" -Headers $headers
```

The response from the token endpoint is `{"token":"..."}`. Configure MCP Inspector or an equivalent client with the chosen base URL followed by `/mcp` and the header `Authorization: Bearer <token>`. Use the same token throughout a scenario. Each new request for a token creates an isolated user and empty cart. Evaluator tokens expire after 24 hours.

| Tool | Example input | Behaviour |
| --- | --- | --- |
| `search_restaurants` | `{"min_spice":4,"max_price":299,"max_eta_minutes":30}` | Returns eligible dishes grouped by restaurant. Sort by ETA, price or rating. |
| `get_menu` | `{"restaurant_id":"R085"}` | Lists dish IDs, prices, allergens, ETA and reasons an item may be unavailable. |
| `add_to_cart` | `{"dish_id":"D2114","quantity":1}` | Supports add, set, remove and atomic swap in a single-restaurant cart. |
| `view_cart` | `{}` | Shows items, quantities, warnings, total and ETA. |
| `preview_order` | `{}` | Returns the summary and a five-minute confirmation ID. |
| `place_order` | `{"confirmation_id":"<from preview>"}` | Creates an order after approval or requests a second confirmation. |
| `track_order` | `{"order_id":"<from placement>"}` | Returns the current simulated status. |
| `cancel_order` | `{"order_id":"<from placement>"}` | Cancels the caller’s order before preparation begins. |

An external client must show the preview and collect a separate user approval. Above ₹2,000 the first placement call returns `SECOND_CONFIRMATION_REQUIRED` and a challenge. Ask the user to approve the amount again, then send the same `confirmation_id` and the returned `challenge`.

### Try a search in Claude Desktop

1. Run the PowerShell example above, then run `Set-Clipboard -Value $session.token` to copy only the temporary Twiggy token. Keep the Groq key and database credentials on the server.
2. In Claude Desktop, open **Plugins → Add → Add custom connector**. Enter `https://twiggy-genie-zco9.onrender.com/mcp`, then name it **Twiggy Genie**.
3. Select **API key**, paste the token, and choose **Authorization: Bearer**. Claude adds the prefix. Clear your clipboard after saving.
4. Ask “Use Twiggy Genie to find spicy vegetarian dishes in Bengaluru under ₹300 within 30 minutes, no peanuts. Only search.” Allow the search once and inspect the tool response.

This uses a separate demo user. After 24 hours, request a fresh token and update the connector credential. The new identity starts with an empty cart.

If Claude says the connector is unresponsive, open [service health](https://twiggy-genie-zco9.onrender.com/health) and wait for `{"status":"ok"}`. Retry the search and check that the tool returned fresh results. For a timed-out cart or order change, check the current cart or order status before repeating the action.

## Architecture

See [ARCHITECTURE.md](ARCHITECTURE.md) for deployment, request flow and checkout enforcement.

```mermaid
flowchart LR
    Web[Vercel React chat] --> Genie[Render Genie server]
    Genie -->|Interpret request| Groq[Groq via AI SDK]
    Genie -->|In-process MCP client| MCP[MCP server]
    Client[External assistant] -->|Streamable HTTP| MCP
    MCP --> Commerce[Commerce services]
    API[Express API] --> Commerce
    Commerce --> DB[(PostgreSQL)]
```

- [Genie](server/genie/chat.ts) keeps the active shortlist, quantity, constraints and approval stage per session. It streams tool timings, reply text and updated state over `POST /api/chat`. The browser refreshes active orders every ten seconds.
- [The planner](server/genie/model.ts) extracts a structured request. Free-form messages, the previous search term, shortlist names and prices, cart item names and quantities, and the active spending limit may go to the provider. Keep personal details out of chat. The planner never receives bearer tokens or checkout IDs.
- [Commerce](server/commerce/tools.ts) owns the eight typed tools. The API and MCP handlers share the same eligibility checks, transactions and database. The server excludes restaurant descriptions from the imported schema to keep embedded instructions out of model context.
- [Authentication](server/auth/index.ts) issues separate web guest, registered and evaluator sessions. The website starts at `POST /api/auth/guest`. Guest credentials cannot place orders through HTTP, chat or MCP. Signup and login issue a new token and transfer compatible items to an empty cart in one transaction. The evaluator route remains available for isolated simulated orders.
- [Checkout](server/commerce/orders.ts) binds a preview to the user, cart version and validated snapshot. Cart and profile changes invalidate old approvals. A transaction consumes a preview once, records the order and clears the cart. A duplicate request cannot create another order.

### Ordering rules

The dataset covers **120 restaurants and 3,000 dishes** in Bengaluru, Chennai, Delhi, Hyderabad, Mumbai and Pune. Diets include `veg`, `jain`, `eggetarian` and `nonveg`. Eligibility uses catalogue labels, which cannot establish real-world allergen safety.

Travel time uses Haversine distance at an assumed 20 km/h, rounded up to whole minutes. The longest preparation time in the cart is added once. Without saved coordinates, the estimate uses the mean restaurant location for the chosen city.

The simulator progresses from `PLACED` at 0 seconds to `ACCEPTED` at 15, `PREPARING` at 45, `OUT_FOR_DELIVERY` at 90 and `DELIVERED` at 150. Cancellation is available before 45 seconds. There are no real payments or courier dispatches.

## Evaluation

| Command | What it verifies |
| --- | --- |
| `npm run check` | TypeScript and automated integration tests using disposable databases and simulated provider responses. |
| `npm run smoke` | A real MCP SDK client discovers all eight tools and reads the R001 menu from a running server. |
| `npm run smoke:groq` | One live Groq request through Genie and MCP in a temporary database. |
| `npm run eval -- --local` | All supplied intents with the offline interpreter. |
| `npm run eval` | All supplied intents through the configured model. Provider usage and rate limits apply. |
| `npm run eval -- --hosted` | Runs the 40 cases against the public Twiggy deployment. Creates isolated demo identities and simulated orders, and consumes the deployment’s model quota. |

[The evaluation runner](tests/evaluate.ts) creates a fresh identity per case and submits the original prompt. Local runs start an isolated HTTP server. Hosted runs use the Render API and a separate in-memory copy of the supplied catalogue for scoring. Expected outcomes are used only by the scorer. It checks catalogue IDs, eligibility, price limits, ambiguity, approval order and simulated order state as applicable. It scripts selection and approval turns where required. A missing match remains in the denominator.

Reports are written locally to `output/eval-model.json`, `output/eval-local.json` or `output/eval-hosted.json`. Model requests are spaced by 8.5 seconds by default. Set `EVAL_INTERVAL_MS` to adjust pacing for your provider quota. Latency excludes the pause between cases.

### Benchmark results

These are project measurements using all 40 supplied intents. The two most recent runs use the commerce and chat code deployed at [revision d338fdd](https://github.com/vinnu112p/twiggy-genie/commit/d338fdd24335fe08f694981eb7cd0249f77bdf90). Browser signup is tested separately.

| Run | Tasks passed | Detected constraint violations | Mean MCP calls | Mean latency | p95 latency | Estimated model cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Render + Neon + Groq `openai/gpt-oss-20b`, 23 Dec 2026 | 34/40 (85%) | 0 | 4.05 | 1,461 ms | 2,139 ms | US$0.00584 |
| Render + Neon + Groq `openai/gpt-oss-20b`, 27 Dec 2026 IST | 32/40 (80%) | 0 | 3.85 | 1,021 ms | 1,477 ms | US$0.00561 estimated for 39 cases with usage |
| Offline rules, 27 Dec 2026 IST | 34/40 (85%) | 0 | 4.05 | 20 ms | 43 ms | US$0 |

Groq cost is estimated from token usage and list prices. Six cases failed in both recent runs. Case 5 could not reach high-value checkout, case 6 named an unavailable restaurant, cases 15 and 29 requested unavailable chicken biryani, and cases 20 and 34 lacked matching desserts. The hosted run also got an invalid model response on case 25 and returned no matching items on case 36. Separate tests exercise double approval and untrusted catalogue text.

### Verification

- [Integration tests](tests/integration.test.ts) cover guest order rejection, cart transfer, allergy conflicts, approval expiry, account isolation, cancellation and delivery. [Genie tests](tests/genie.test.ts) cover conversation behavior and model failures.
- MCP Inspector and the TypeScript SDK have exercised all eight tools on Render. Claude Desktop has been checked for a search only. The simulated lifecycle reached delivery and rejected late cancellation.
