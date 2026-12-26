# Twiggy Genie architecture

Twiggy Genie is a simulated food-ordering app for six Indian cities. The web agent and external MCP assistants use the same commerce operations and authorization rules.

```mermaid
flowchart LR
    Browser["Landing, Genie chat and cart<br/>React on Vercel"] -->|HTTPS and NDJSON| Web["Genie agent<br/>Express on Render"]
    Web -->|Structured intent| Model["Groq via Vercel AI SDK"]
    Web -->|In-process MCP client| MCP["Typed MCP tools<br/>Express on Render"]
    Assistant["External MCP assistant"] -->|"Streamable HTTP /mcp and bearer token"| MCP
    MCP --> Commerce["Catalogue, cart, confirmation and order functions"]
    Commerce --> DB[("Neon PostgreSQL")]
    Worker["Optional welcome email worker"] --> DB
    Worker --> Brevo["Brevo HTTPS API"]
```

## Request flow

1. The user sets their city, address, diet, allergens and budget. Genie combines the profile with explicitly stated constraints. The [structured planner](server/genie/model.ts) interprets a request. [Genie's conversation handler](server/genie/chat.ts) decides which tools to call, asks about ambiguous requests and retains the current intent across turns.
2. The [catalogue service](server/commerce/catalogue.ts) filters eligible restaurants and dishes. It estimates delivery as the longest prep time plus travel at 20 km/h using geographic distance. Without coordinates, it uses the selected city's restaurant centroid. Catalogue records are seeded from the organiser's supplied data. Description text is excluded from the imported schema.
3. The cart service checks profile eligibility and request constraints on updates. The preview returns a confirmation ID and a validated cart snapshot. The browser shows the preview and waits for explicit consent. External assistants collect consent in their own interface.
4. [Placement](server/commerce/orders.ts) locks the owner's cart and checks that the approval is unexpired, unused and bound to the current cart version. It revalidates the cart and compares the snapshot. A total above ₹2,000 requires a second confirmation. Consumption, order creation and cart clearing share one transaction. A unique constraint also prevents creating two orders from the same preview.
5. The simulator derives order status from elapsed time. Genie streams tool activity and replies in the current chat request. The browser polls active orders every ten seconds. Track and cancel calls both check ownership. Cancellation is available before preparation begins.

## Entry points and deployment

| Interface | Purpose |
| --- | --- |
| `POST /api/chat` | Stream a Genie conversation with the current browser session |
| `POST /api/eval/token` | Create an isolated evaluator identity from the required JSON profile and return an MCP bearer token |
| `POST /mcp` | Serve the eight Zod-typed tools over Streamable HTTP |
| `GET /ping`, `GET /ready` | Check process liveness and database readiness |

[Express](server/app.ts) applies request validation, origin checks and rate limits. [Authentication](server/auth/index.ts) uses Argon2id hashes and expiring sessions. Guests can build a cart, and ordering requires account sign-in in the web app. Evaluator identities and account-issued MCP tokens support the remote demo. Account-issued tokens carry the owner's MCP permissions and can be revoked. Browser sessions currently use session storage.

Vercel serves the static landing and chat UI. The landing loads scroll animation code separately and respects reduced motion. Render serves the API, model and MCP traffic. PostgreSQL persists users, carts, approvals, orders, sessions and integration state. Local development and automated tests can use PGlite with the organiser's dataset.

## Verification

[README](README.md) documents evaluator token setup, the eight tools and reported benchmark results. [Release checklist](CHECKLIST.md) tracks mandatory acceptance, deployment checks and remaining work. To rehearse, run a guest search, reorder through a compatible MCP client, and show that an expired preview or another user's token cannot place the order.
