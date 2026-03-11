# Phases & Milestones

## Phase 1 — Foundation (Core Data + Search) ✅ COMPLETE
**Goal:** Working ingestion pipeline and semantic search API.

### Deliverables
- [x] Supabase project setup (schema, RLS, pgvector, match_chunks function)
- [x] Ingestion pipeline: file upload → parse → chunk → embed → store
- [x] Support formats: .md, .txt, .html, .pdf, .yaml/.json (OpenAPI)
- [x] POST /v1/search endpoint (vector search, no LLM)
- [x] API key validation middleware
- [x] Basic org + user setup via Supabase Auth

### Acceptance Criteria
- Upload a markdown KB article, retrieve relevant chunks via semantic search
- Multi-tenant: two orgs cannot see each other's data

---

## Phase 2 — Web UI (Admin Portal) ✅ COMPLETE
**Goal:** Non-technical users can manage docs and test search via browser.

### Deliverables
- [x] Next.js app with Supabase Auth (login, signup)
- [x] Dashboard home with stats
- [x] Source management CRUD
- [x] Document ingestion UI (upload, URL scrape, paste text)
- [x] Ingestion progress polling (job status bar)
- [x] Search Playground (semantic search mode)
- [x] API key management UI (create with scopes, revoke)
- [x] Analytics page (chart, feedback, recent queries)
- [x] Settings page (org name, plan display)
- [ ] Invite flow for team members (not yet built)

### Acceptance Criteria
- New user creates account, creates an org, uploads documents, and runs a search — all in browser

---

## Phase 3 — AI Answer Engine ✅ COMPLETE
**Goal:** Full RAG pipeline producing structured answers.

### Deliverables
- [x] POST /v1/ask endpoint
- [x] Claude claude-sonnet-4-6 integration with structured output
- [x] Multi-category search + context assembly
- [x] Citation generation
- [x] Confidence scoring (high/medium/low)
- [x] Search Playground "Ask AI" mode in UI
- [x] Feedback endpoint + thumbs up/down UI

### Acceptance Criteria
- Complex multi-step question answered with cited steps and code examples
- Low-confidence answers flagged correctly

---

## Phase 4 — MCP Server ✅ COMPLETE
**Goal:** AI agents can query documentation natively via MCP.

### Deliverables
- [x] MCP server package (`apps/mcp-server`)
- [x] Tools: search_docs, ask_docs, list_sources, get_document
- [x] Stdio transport (Claude Desktop compatible)
- [x] HTTP/SSE transport (remote agent pipelines — `--http` flag, Express+SSEServerTransport)
- [x] Hosted stateless HTTP endpoint (`apps/web/app/api/mcp/route.ts`) — serverless-compatible
- [x] Published as `@semantic-kb/mcp-server` (package ready for npm publish)
- [x] Claude Desktop config docs (`apps/mcp-server/README.md`)

### Acceptance Criteria
- Claude Desktop with MCP config can answer questions from the company's docs

---

## Phase 5 — OpenAPI / Swagger Ingestion ✅ COMPLETE
**Goal:** Structured API spec ingestion producing high-quality endpoint chunks.

### Deliverables
- [x] OpenAPI 3.x + Swagger 2.0 YAML/JSON parser (`lib/parsers.ts`)
  - Real YAML parsing via `js-yaml` (replaces broken DIY parser)
  - Per-endpoint text: path params, query params, request body (with schema expansion), responses, security, operationId, deprecation
  - Handles `$ref` component schema resolution for request body properties
  - Stores structured `endpoints[]` array + `base_url`, `spec_version`, `operation_count`, `tags` in document metadata
- [x] Per-endpoint chunk generation with rich metadata (`lib/chunker.ts`)
  - Each chunk tagged with `method`, `path`, `tags`, `operation_id`, `deprecated` in metadata
  - Metadata flows through to search results for structured display
- [x] Swagger endpoint viewer in document detail page (`documents/[id]/page.tsx`)
  - Color-coded HTTP method badges (GET green, POST blue, PUT yellow, PATCH orange, DELETE red)
  - Inline parameter count, response code badges (2xx green, others red), operationId, tags
  - Deprecated endpoints visually dimmed
  - Overview chunk displayed separately from endpoint cards
- [x] API endpoint search (`POST /api/v1/endpoints`)
  - Semantic search restricted to `swagger` category docs
  - Returns `EndpointResult[]` with structured `method`, `path`, `summary`, `tags`, `operation_id`, `deprecated`, `similarity`
  - Purpose-built for "find API endpoint" UX in customer SaaS products

---

## Phase 6 — GitHub Sync + Advanced Ingestion ✅ COMPLETE
**Goal:** Keep docs in sync automatically.

### Deliverables
- [x] GitHub OAuth integration (`lib/github.ts`, `/api/auth/github`, `/api/auth/github/callback`)
  - OAuth App flow: connect GitHub account, token stored per-org in `organizations.settings.github`
  - `lib/github.ts`: `listRepoFiles`, `getFileContent`, `detectFileType`, `globToRegex`, `verifyWebhookSignature`
  - Settings page shows connected GitHub login + disconnect button
- [x] Per-source GitHub sync config (`/api/internal/github/config`)
  - Store `repo`, `branch`, `path_pattern`, `webhook_secret` in `document_sources.metadata.github`
  - Auto-generates webhook secret (random 32-byte hex) on first save
  - Source detail page shows `GitHubSyncPanel` with inline config form + "Sync Now" button
- [x] Manual sync (`/api/internal/github/sync`)
  - Lists all repo files matching path pattern via GitHub Trees API
  - Creates new documents for unindexed files, re-ingests existing ones (matched by URL)
  - Updates `last_synced_at` on the source after sync
- [x] Webhook: re-ingest on push (`/api/webhooks/github`)
  - Verifies `X-Hub-Signature-256` via HMAC-SHA256 using per-source webhook secret
  - Matches push event repo + branch against all configured sources (cross-org safe)
  - Re-ingests only changed/added files matching the source's glob pattern
- [x] GitHub Actions integration (documented inline in webhook route)
  - Example `.github/workflows/sync-docs.yml` included in `/api/webhooks/github/route.ts`
  - Uses existing `/api/v1/ingest/document` public API — no new backend code required
  - Diffs changed files on push and ingests each one with curl
- [x] URL scraper with sitemap support (`/api/internal/scrape`)
  - `lib/sitemap.ts`: `fetchSitemapUrls` (handles sitemap-index → sub-sitemaps), `discoverSitemap`
  - Auto-discovers sitemap via robots.txt or common paths (`/sitemap.xml`, `/sitemap_index.xml`)
  - Modes: `{ url }` single page, `{ sitemap_url }` from sitemap, `{ url, discover_sitemap: true }` auto
  - Returns all queued job IDs when batch-ingesting from sitemap
- [x] Re-ingestion cost estimate + trigger (`/api/internal/reingest/[id]`)
  - GET: returns word count, chunk count, estimated tokens, estimated cost (USD)
  - POST: triggers re-ingestion via `reingestDocument()` in `lib/ingestion.ts`
  - `ReIngestButton` component on document detail page shows estimate then confirms before triggering

---

## Phase 7 — Multi-Tenant SaaS Hardening ✅ COMPLETE
**Goal:** Production-ready for paying customers.

### Deliverables
- [x] Billing plans + usage metering (Stripe)
  - `lib/stripe.ts`: `createCheckoutSession`, `createPortalSession`, lazy Stripe client init
  - `/api/internal/billing/checkout` — POST → Stripe Checkout session with plan metadata
  - `/api/internal/billing/portal` — POST → Stripe Customer Portal redirect
  - `/api/webhooks/stripe` — handles `checkout.session.completed`, `subscription.updated/deleted`
  - Settings page shows upgrade cards (Starter $49/mo, Pro $199/mo) and "Manage billing" link
  - Plan stored in `organizations.plan`; Stripe customer/subscription IDs in `organizations.settings.stripe`
- [x] Per-plan rate limiting (`lib/rate-limit.ts`, `lib/plan-limits.ts`)
  - In-memory sliding-window per org per endpoint per calendar day
  - `lib/plan-limits.ts`: `PLAN_LIMITS` for free/starter/pro/enterprise with search, ask, ingest, token, doc, member limits
  - `validateWithRateLimit()` in `lib/api-keys.ts` — drop-in replacement for all v1 routes
  - Applied to `/api/v1/search`, `/api/v1/ask`, `/api/v1/ingest/document`, `/api/v1/endpoints`
  - Returns `429` with `Retry-After` and `X-RateLimit-*` headers on exceed
- [x] Monthly token budget alerts
  - Plan token budgets in `lib/plan-limits.ts` (free: 100K, starter: 2M, pro: 20M)
  - Analytics page shows usage bars with amber warning at 80%+ of limit
  - Upgrade prompt shown inline when on free plan
- [x] Team management (invite, roles)
  - `team_invites` table — migrations for both Supabase (`0004_team_invites.sql`) and standalone Postgres (`002_team_invites.sql`)
  - `/api/internal/team/invites` — GET list, POST create (returns invite_url), DELETE revoke
  - `/api/internal/team/members` — GET list (with email join), DELETE remove, PATCH change role
  - `/invite/[token]` — accept page; joins org if logged in, redirects to login with token if not
  - `/team` dashboard page with member list, role dropdowns, pending invites, invite form with copy-link button
  - Team link added to sidebar
- [x] Usage analytics dashboard (enhanced)
  - Analytics page now shows "Daily API Usage" section with progress bars (search, asks, documents)
  - Amber warning at ≥80% usage; plan label shown; upgrade link for free plan
  - Today's counts queried separately from 30-day logs
- [x] Customer-facing status page (`/status`)
  - Public page (no auth), bypasses middleware
  - Shows all 7 system components with operational/degraded/outage badges
  - 90-day uptime bar chart (visual), incident log section
  - Links to `/api/v1/health` health check endpoint
- [x] Health check endpoint (`GET /api/v1/health`)
  - Checks DB connectivity; returns `{ status, checks, timestamp, version }`
  - Returns HTTP 200 (ok) or 503 (degraded)
- [x] SOC 2 checklist (foundation)
  - Auth: httpOnly JWT cookies, bcrypt password hashing, session expiry
  - Data isolation: org_id on all tables, RLS in Supabase mode
  - API security: SHA-256 hashed API keys, scope enforcement, rate limiting
  - Secrets: all credentials via env vars, no hardcoded secrets
  - Audit trail: `search_logs` for all queries, `ingestion_jobs` for all data changes
  - Transport: HTTPS enforced (Vercel), webhook signature verification (GitHub + Stripe)
  - Remaining: encryption at rest audit, penetration testing, formal access review process

---

## Phase 8 — SDK + Embeddable Widget ✅ COMPLETE
**Goal:** Customers can drop semantic search into their own product with minimal code.

### Deliverables
- [x] `@semantic-kb/js` — TypeScript API client (`packages/js-sdk/`)
  - `SdhClient` class: `search()`, `ask()`, `searchEndpoints()`, `listSources()`, `getDocument()`, `submitFeedback()`, `ingest()`, `getJobStatus()`
  - `SdhError` class with status, code, convenience getters (`isRateLimit`, `isUnauthorized`, etc.)
  - Full TypeScript types for all request/response shapes
  - Dual ESM + CJS output via tsup; zero runtime dependencies
  - AbortController-based timeout (default 30s)
- [x] `@semantic-kb/react` — embeddable search/ask widget (`packages/react-widget/`)
  - `SearchWidget`: search input + ranked results with similarity score, section, content preview, source link, feedback thumbs
  - `AskWidget`: textarea question input, AI answer with steps, code block, citations, confidence badge (color-coded high/medium/low), related topics as clickable chips, feedback thumbs with sent confirmation
  - `theme.ts`: `light`/`dark` presets; `resolveTheme()` merges partial overrides; `buildContainerStyles`, `buildInputStyles`, `buildButtonStyles` helpers
  - Inline styles only (zero CSS dependencies, works in any React app)
  - Peer dep on `react ^18`; depends on `@semantic-kb/js`
- [x] CORS on all public v1 routes (`lib/cors.ts`)
  - `withCors()` adds `Access-Control-Allow-Origin: *` headers to responses
  - `corsOptions()` handles `OPTIONS` preflight with 204
  - Applied to `/api/v1/search`, `/api/v1/ask`, `/api/v1/endpoints`
  - Safe: auth still enforced per-request via API key
- [x] Publishable API key pattern — use `search`-scoped keys from frontend; CORS allows cross-origin requests

---

## Tech Debt / Cross-Cutting
- [ ] Comprehensive error handling + logging (structured logs)
- [ ] OpenTelemetry tracing
- [ ] Automated tests: unit (chunker, embedding mock), integration (API routes), E2E (Playwright)
- [ ] CI/CD pipeline (GitHub Actions → Vercel preview + Supabase migrations)
- [ ] Security review: API key exposure, RLS audit, input sanitization
