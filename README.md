# Twiggy Genie

Order food in English or Hinglish through a web chat or an MCP client. Genie searches a six-city catalogue, checks dietary restrictions, and asks for approval before placing a simulated order.

> “Order something spicy under ₹300 within 30 minutes, no peanuts. I’m vegetarian.”

With the sample Bengaluru profile, a matching option is Mysore Masala Dosa at Sweet Corner 85 for ₹272, with an estimated delivery time of 19 minutes. “Make it two” would exceed ₹300, so Genie asks for a revised budget before changing the cart.

**AccioJob Round 2 · AI Engineer (Build)**

[Open Twiggy Genie](https://twiggy-genie-six-beta.vercel.app/) · [Service health](https://twiggy-genie-six-beta.vercel.app/health)

[Quick start](#quick-start) · [MCP setup](#connect-an-mcp-client) · [Architecture](#architecture) · [Evaluation](#evaluation)

Start with **Under ₹300** or describe a meal in chat. Compare prices, dietary labels, listed allergens and delivery estimates before adding anything. The food images are illustrations. Ingredient and allergen information comes from the supplied catalogue. Review the total, confirm, then follow the five delivery stages in **Orders**.

Vercel serves the website, API and MCP endpoint on one domain. [Routing status](https://twiggy-genie-six-beta.vercel.app/ping) checks the function without querying Neon or Groq. [Service health](https://twiggy-genie-six-beta.vercel.app/health) also checks PostgreSQL. The first request after inactivity can take longer while the function or database starts.

## Quick start

Use Node.js 24 and npm.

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

Open [Genie](http://127.0.0.1:3000/) and check [service health](http://127.0.0.1:3000/health). Startup builds the React client, creates the database schema and imports missing catalogue records. The first visit starts a guest session. Sign up from the profile icon to save preferences across logins.

| Setting | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Private server credential. Never expose it to the browser or commit it. |
| `GROQ_MODEL` | Defaults to `openai/gpt-oss-20b`. The model must support tool calling. |
| `DATABASE_URL` | Required in production. Local development defaults to PGlite in `.data/`. |
| `DATASET_DIR` | Optional path to the directory containing the three JSON files. |
| `HOST`, `PORT` | Default bind address is `127.0.0.1:3000`. |
| `PUBLIC_ORIGIN` | Exact external browser origin when hosted behind HTTPS. |

Restart after changing the environment. Groq takes priority over the optional AI Gateway settings in [.env.example](.env.example).

### Deploy the website and API to Vercel

1. Seed Neon once using the local dataset and `npm run db:seed`. Skip this for an existing, seeded Twiggy database.
2. Import the repository root as a Vite project with Node.js 24. The [Vercel configuration](vercel.json) publishes `dist` and routes `/api/*`, `/mcp`, `/health` and `/ping` to [one Express function](api/twiggy.ts). The function runs in Singapore near the current Neon database. Keep `rewriteRelativeImportExtensions` enabled in `tsconfig.json` so the compiled function loads JavaScript modules.
3. In **Settings → Environment Variables**, add the pooled Neon `DATABASE_URL` and `GROQ_API_KEY` to **Production** as sensitive values. Never prefix these with `VITE_`. Leave `PUBLIC_ORIGIN` unset for same-origin access. Redeploy after changing environment variables.
4. Verify `/ping` for routing, then `/health` for database readiness. Run `npm run smoke -- https://your-app.vercel.app` and check the website for **Groq AI**. Use the same base URL for evaluator tokens and MCP. No Render proxy is required.

### Deploy to Render with Neon

1. Create a dedicated PostgreSQL database. Put its full connection string in the local `.env` as `DATABASE_URL`. Keep the dataset on your machine.
2. Run `npm run db:seed` locally. This creates the tables, inserts missing catalogue rows and verifies 120 restaurants and 3,000 dishes in a single transaction. Rerunning it preserves existing records.
3. Create a Node web service on Render using the repository root. Build with `npm ci --include=dev && npm run build` and start with `node server/index.ts`. Use Node.js 24. Set `DATABASE_URL` to the same connection string, `NODE_ENV=production`, `HOST=0.0.0.0` and a private `GROQ_API_KEY`. Let Render assign the port. The default browser origin on Render is `RENDER_EXTERNAL_URL`.
4. Use `/ping` for the platform health check. To verify database connectivity, open `/health`. Run `npm run smoke -- https://your-service.onrender.com` for authenticated MCP discovery and a menu lookup.

Hosted startup verifies the preloaded database and skips local JSON files. If the URL is missing or the catalogue is incomplete, startup fails with a configuration error. Embedded PostgreSQL is reserved for local development and tests.

### Try a conversation

1. Ask “Show me dosa for two under ₹800”, then “cheaper please”. The shortlist keeps the quantity and spending cap.
2. Select a suggestion or say “dusra wala add karo” for the second option. Check the item count, address, total and ETA.
3. Answer “haan” in a separate message to approve, or “nahi” to decline. Use **Orders** to track or cancel.

## Connect an MCP client

The hosted **Streamable HTTP** endpoint is `https://twiggy-genie-six-beta.vercel.app/mcp`. Obtain a fresh evaluator identity with `POST /api/eval/token`. Run the following in PowerShell. To test locally, change `$base` to `http://127.0.0.1:3000`.

```powershell
$base = 'https://twiggy-genie-six-beta.vercel.app'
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
2. In Claude Desktop, open **Plugins → Add → Add custom connector**. Enter `https://twiggy-genie-six-beta.vercel.app/mcp`, then name it **Twiggy Genie**.
3. Select **API key**, paste the token, and choose **Authorization: Bearer**. Claude adds the prefix. Clear your clipboard after saving.
4. Ask “Use Twiggy Genie to find spicy vegetarian dishes in Bengaluru under ₹300 within 30 minutes, no peanuts. Only search.” Allow the search once and inspect the tool response.

This uses a separate demo user. After 24 hours, request a fresh token and update the connector credential. The new identity starts with an empty cart.

If Claude says the connector is unresponsive, open [service health](https://twiggy-genie-six-beta.vercel.app/health) and wait for `{"status":"ok"}`. Retry the search and check that the tool returned fresh results. For a timed-out cart or order change, check the current cart or order status before repeating the action.

## Architecture

```mermaid
flowchart LR
    Web[React chat] --> Genie[Genie server]
    Genie -->|Interpret request| Groq[Groq via AI SDK]
    Genie -->|In-process MCP client| MCP[MCP server]
    Client[External assistant] -->|Streamable HTTP| MCP
    MCP --> Commerce[Commerce services]
    API[Express API] --> Commerce
    Commerce --> DB[(PostgreSQL)]
```

- [Genie](server/genie/chat.ts) keeps the active shortlist, quantity, constraints and approval stage per session. It streams tool timings, reply text and updated state over `POST /api/chat`. The browser refreshes active orders every ten seconds.
- [The planner](server/genie/model.ts) extracts a structured request. Free-form messages, the previous search term, shortlist names and prices, cart item names and quantities, and the active spending limit may go to the provider. Keep personal details out of chat. Authentication tokens and checkout IDs stay server-side.
- [Commerce](server/commerce/tools.ts) owns the eight typed tools. The API and MCP handlers share the same eligibility checks, transactions and database. The server excludes restaurant descriptions from the imported schema to keep embedded instructions out of model context.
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

[The evaluation runner](tests/evaluate.ts) creates a fresh identity per case and submits the original prompt. Local runs start an isolated HTTP server. Hosted runs use the Vercel API and a separate in-memory copy of the supplied catalogue for scoring. Expected outcomes are used only by the scorer. It checks catalogue IDs, eligibility, price limits, ambiguity, approval order and simulated order state as applicable. It scripts selection and approval turns where required. A missing match remains in the denominator.

Reports are written locally to `output/eval-model.json`, `output/eval-local.json` or `output/eval-hosted.json`. Model requests are spaced by 8.5 seconds by default. Set `EVAL_INTERVAL_MS` to adjust pacing for your provider quota. Latency excludes the pause between cases.

### Vercel results on 26 December 2026

The public [Vercel app](https://twiggy-genie-six-beta.vercel.app/) ran [revision 87f09fe](https://github.com/vinnu112p/twiggy-genie/commit/87f09fee7b17cb5ac4f6e183cb49ea53442b618e) with Neon and Groq `openai/gpt-oss-20b`. These are our own evaluation results.

| Tasks passed | Detected constraint violations | Mean MCP calls | Mean latency | p95 latency | Estimated model cost |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 33/40 (82.5%) | 0 | 3.85 | 1,168 ms | 1,568 ms | US$0.00577 for 40 cases |

The cost estimate uses reported token usage and list prices. The six shared misses described below remained. In case 8, Genie asked for a spice preference instead of finding chicken biryani for two. The offline interpreter passed that case and scored 34/40 with zero detected violations.

### Earlier Render results on 23 December 2026

The public Render deployment running [revision 29b67d5](https://github.com/vinnu112p/twiggy-genie/commit/29b67d50dc2852876eb31b0f5ea6e23bcbea982a) used Neon PostgreSQL and Groq `openai/gpt-oss-20b`. This is our own benchmark, separate from the organiser’s evaluation.

| Tasks passed | Detected constraint violations | Mean MCP calls | Mean latency | p95 latency | Estimated model cost |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 34/40 (85%) | 0 | 4.05 | 1,461 ms | 2,139 ms | US$0.00584 for 40 cases |

All 40 cases returned Groq usage. The cost is a list-price estimate, about US$0.000146 per case. The same six catalogue misses described below remained in the score. Cases 18, 31 and 39 passed on this run, though model output can vary across runs.

### Local results on 22 December 2026

Both runs used the provided 40 cases, a local server, a fresh PGlite database and the same scorer. The Groq run called the live provider. These are development measurements. The organiser’s hosted evaluation is still pending.

| Interpreter | Tasks passed | Detected constraint violations | Mean MCP calls | Mean latency | p95 latency | Estimated model cost |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Groq `openai/gpt-oss-20b` | 31/40 (77.5%) | 0 | 3.95 | 659 ms | 825 ms | US$0.00538 for 37 cases with usage |
| Offline rules | 34/40 (85%) | 0 | 4.05 | 34 ms | 82 ms | US$0 |

- **Six shared misses** involved unavailable catalogue matches. Case 5 could not reach the high-value checkout, case 6 named an unavailable restaurant, cases 15 and 29 requested unavailable chicken biryani, and cases 20 and 34 lacked matching desserts. Separate automated tests cover double approval and untrusted catalogue content.
- **Three additional Groq misses** were invalid model responses on cases 18, 31 and 39. Genie left the cart unchanged. Those cases had no reported token counts, so the full run cost is unknown. The estimate uses [Groq list prices](https://console.groq.com/docs/models). A previous run hit rate limits at shorter intervals.
- **Model choice** came from a separate four-request comparison. Both GPT-OSS sizes handled all four examples. The 20B model averaged 580 ms per model request versus 683 ms with 120B, at roughly half the estimated cost. This small comparison does not predict accuracy across all requests.

### Verification status

Type checking, all 25 automated tests and the production build passed. The suite includes a shared-cart check across the web agent and remote MCP with a second user's approval rejected. The local Chrome checks covered search, add, preview, confirmation and cancellation at desktop and phone widths. The web client refreshes active orders every ten seconds while the tab is visible.

### Vercel verification on 26 December 2026

- A browser session searched for food under ₹300, reviewed a cart, confirmed a simulated order and cancelled it. After a reload the order was still cancelled. The browser contacted only the Vercel origin.
- A Streamable HTTP SDK client exercised all eight tools. The service rejected a different user's attempt to use the preview or track the order. Reusing a consumed confirmation also failed.
- A separate simulated order progressed through all five delivery stages across requests. The server rejected cancellation during preparation. The client observed delivery 154 seconds after it started tracking.
- The hosted Groq chat suggested three ₹272 dishes for a vegetarian profile excluding peanuts. Declining the preview left the order history empty. External desktop connectors need the Vercel URL above.

### Earlier Render verification on 23 December 2026

- **Budget search** returned eight restaurants with a rating sort and limit of eight, then ten with the default limit through the hosted MCP endpoint. The web prompt “suggest me under 300” returned three vegetarian dishes at ₹272 each with no listed peanuts for the test profile. The cart stayed empty. These follow-up checks used the SDK and hosted web API.
- **Hosted Genie** used Groq `openai/gpt-oss-20b` to find three spicy vegetarian options under ₹300 within 30 minutes, excluding peanuts. A test user selected Mysore Masala Dosa at ₹272 with a 19-minute ETA. The order remained pending until explicit approval. Tracking and cancellation worked, and the cancelled status persisted on refresh.
- **MCP Inspector CLI 2.13.0** discovered all eight typed tools and exercised them against Render and Neon. A second test account could neither consume the first account’s preview nor track or cancel its order. The owner successfully cancelled it. A separate SDK check verified replay rejection.
- **Delivery simulation** reached all five stages on Render. Inspector observed placement at 2 seconds, acceptance at 19, preparation at 49, dispatch at 95 and delivery at 155. The server refused cancellation during preparation. These are polling observations, so they occur slightly after each scheduled transition.
- **Claude Desktop** called `search_restaurants` on the hosted connector. Genie’s web chat and Claude returned the same three dishes, prices and delivery estimates. The Claude test was search-only. Inspector covered the order lifecycle.
