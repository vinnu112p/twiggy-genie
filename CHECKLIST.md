# Twiggy Genie release checklist

**Tier T1 · Launch safeguards apply** because sign-in, address, dietary and order data are personal. Use synthetic details for this hackathon. T2 work needs evidence first. This checklist adapts Ship Standards to the AccioJob brief. A checked implementation item records a capability in the project. A checked verification item records an actual test. Unchecked items are open.

## Round 2 demo

- [x] **M1** Guest exploration, separate registration and login, saved preferences and per-user carts. A signed-in customer reviews the transferred cart before approving it.
- [x] **M2** Seed the supplied 120 restaurants and 3,000 dishes. Exercise filters, distance plus prep time, menus, cart, cancellation and the five-stage simulator.
- [x] **M3** Keep the exact evaluator token contract, Streamable HTTP endpoint and eight typed MCP tools. Exercise an independent SDK client and cross-user rejection. See [the client guide](README.md#connect-an-mcp-client).
- [x] **M4** Chat through the same tools, clarify ambiguous input, support follow-ups, show the live cart and request explicit confirmation.
- [x] **M5** Enforce eligibility, ownership, restaurant availability, approval expiry, single use and double confirmation above ₹2,000 in commerce. Exclude untrusted catalogue descriptions.
- [x] **M6** Run all 40 supplied intents offline and publish success, violations, average calls, latency and cost. Current offline result is **34/40** with **zero detected violations**. [Benchmark and misses](README.md#benchmark-results).
- [x] Publish [ARCHITECTURE.md](ARCHITECTURE.md) with the deployment and confirmation flow. Verify the GitHub repository is public. It was created at 13:37 IST on 22 December 2026.
- [ ] Compare the repository timestamp with the unlock time shown in the participant portal.
- [x] Repeat the 40-case hosted benchmark against the current backend. It scored 32/40 with zero detected violations. The README records the provider failure, all misses and partial cost coverage.
- [ ] Rehearse the twenty-minute walkthrough, confirm the portal checklist and deadline, then submit the public repository, live web and Render endpoints. Keep the receipt.

## Optional scoring

- [x] **G1** Stream Genie replies and show tool calls in the chat.
- [ ] **G2** Use past orders to recommend a customer's usual dishes. Order history is available for reference.
- [ ] **G3** Push delivery updates into chat over SSE or WebSocket. The current tracking view refreshes by polling.
- [x] **Bonus** Interpret common Hinglish prompts. Voice, group ordering and time- or weather-based suggestions remain outside this release.

## Before inviting real users

### Authentication, access and privacy

- [x] Keep database, AI and email credentials on Render. Ignore local configuration, provide empty examples and use server-side validation. Require PostgreSQL in production. Reject partial mail configuration.
- [x] Use Node Argon2id with a fresh salt, 19 MiB, two passes and one lane. Upgrade earlier scrypt hashes after successful login. Return a common bad-credentials response. Rotate guest sessions on login.
- [x] Separate web guests, accounts, evaluator users and account-issued MCP tokens. Check owner and expiry on the server. Show the raw MCP token only at creation. Revoke by owner and test with a second account.
- [x] Accept only allowed fields, use SQL parameters, escape email personalization and render chat as text. Filter error responses and keep private data out of request logs.
- [x] Limit authentication and evaluator creation by IP. Limit chat by both IP and user. Keep model calls and tool permissions server-side. Limit generated tokens and tool calls.
- [x] Use exact browser origins, HTTPS deployment URLs, CSP, HSTS, frame protection, nosniff and a restrictive referrer policy. Run the production npm audit and configure dependency updates.
- [ ] Replace browser-readable session storage with an audited session solution. For cookies, plan a same-site route, HttpOnly, Secure, explicit SameSite, expiry and CSRF checks. Preserve external MCP bearer auth.
- [ ] Verify control of email and optional mobile numbers before treating them as verified contacts. Add single-use, expiring recovery links, optional passkeys or TOTP and recovery codes. No admin accounts exist.
- [ ] Add account-based authentication throttling, per-user model spend limits, abuse monitoring and provider budget alerts. Recheck signup abuse before enabling public outbound email.
- [ ] Review least-privilege Neon roles and owner policies before exposing any database tables directly. Today only the backend accesses SQL. Do not give clients a database role or service key.
- [ ] Define retention and cleanup of old guests, tokens, conversations and orders. Add authenticated account deletion, formal privacy information and any applicable consent. The landing page has a short data-use notice only.
- [ ] Complete a repository history and deployment-secret review. Rotate any exposed keys at their provider.

### Reliability and scaling

- [x] Keep the Express service and pooled Postgres database. Store sessions, carts, previews, orders, connections and email jobs outside process memory. Use an additive migration transaction for new account features.
- [x] Lock and validate the cart in a transaction. Bind confirmations to owner and snapshot. Enforce unique order per preview. Do not automatically retry order placement.
- [x] Bound model, MCP, browser and mail waits. Keep signup independent from notification delivery. Queue welcome messages with a provider idempotency key, bounded retries and a failed-job state.
- [ ] Configure the verified sender and API key, verify one real inbox delivery and inspect failures. Add operator alerting and safe recovery of failed jobs.
- [x] Serve process liveness at `/ping` and database readiness at `/ready` and `/health`. Attach request IDs, duration, route and status to Render logs.
- [x] Run type checks, production dependency audit and frontend build in CI. Local integration tests use disposable databases and the excluded organiser dataset.
- [ ] Provide an approved CI test fixture or private dataset source, run the complete integration suite on pull requests and require passing checks to merge. Add a lint rule set.
- [ ] Set up independent staging, versioned error tracking, uptime and p95/error alerts. Verify rollback against a previous compatible revision. Free hosting may cold-start.
- [ ] Schedule separate encrypted backups, test a restore and record the recovery time. Verify plan limits before relying on hosted backups.
- [ ] Replace process-local concurrency and rate limits with coordinated limits before adding backend instances. Review preview races under realistic load.

### Performance and APIs

- [x] Split landing and chat code, serve WebP artwork and two self-hosted font families, cache hashed assets and use the Vercel CDN. Load chat data only when opening the app.
- [x] Bound search results, conversation history, recent orders and assistant listings. Index menu, mobile, session ownership, preview ownership, recent orders, active connections and pending mail. Pool Neon connections.
- [ ] Measure field LCP below 2.5 s, INP below 200 ms, CLS below 0.1 and ordinary API p95 below 500 ms. Separate cold starts and generative calls. Local intent timings are not these metrics.
- [ ] Review query plans with EXPLAIN ANALYZE and narrow broad column selections. Add cursor pagination if history or menus become unbounded. Cancel stale browser work on navigation.
- [ ] Document API evolution, error fields and a compatibility strategy. Keep organiser paths, tool names and INR values stable. Existing prices are whole rupees and times are absolute instants formatted locally. Revisit minor units before accepting any payments.

### UI and accessibility

A first-time diner should be able to start a food search without creating an account. The illustrated noodle bowl and example dosa result connect the landing page to the chat. Signup collects identity first and delivery constraints second. The MCP panel explains the access granted and shows observed activity.

- [x] Provide guest entry, separate sign-in and two-step signup, visible labels, inline checks, retained values, disabled pending actions, form focus and a cart conflict choice.
- [x] Include a shareable MCP settings entry, server URL, one-time token, reported client name, last access, expiry and revocation. No claim that an assistant is currently online.
- [x] Support system/light/dark themes, keyboard focus, reduced motion, responsive layouts, food image disclosure, loading, empty, failed and successful states, and a React error boundary.
- [x] Check the landing page at 375, 768 and 1440 px in both themes. Exercise keyboard entry and invalid-form focus. Test guest checkout, login, history and connector revocation in Chrome.
- [x] Add the landing-page MCP walkthrough and responsive app skeleton. Verify anchor navigation, moving and paused marquee states, reduced motion, mobile widths and the path from food shortcuts to chat.
- [ ] Complete a screen-reader and keyboard audit of every dialog. Measure text contrast, 44 px touch targets, type scale, zoom and safe areas. Test offline, slow and failed states across browsers and real phones.

## Conditional work

- No real payments, outlet administration, file uploads, incoming webhooks or user-selected server fetch URLs. Add the relevant audit, validation, replay and network controls if that scope changes.
- Search is submitted explicitly. Debounce only if search-as-you-type is introduced. Current lists are short.
- Avoid Redis, horizontal scaling, microservices, Kubernetes, distributed tracing, circuit breakers and automatic rollback until measurements justify them. Keep any new service within the approved budget.
