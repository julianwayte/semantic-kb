# Semantic KB

Semantic KB is a self-hosted platform that ingests your company's technical knowledge — KB articles, product documentation, API specifications, and best practices — vectorizes it, and makes it instantly searchable via a web UI, a REST API, and an MCP server for AI agents.

Instead of grepping through wikis, digging through Confluence, or asking a colleague to find the right doc page, your team and your AI tools can ask a plain-English question and get a precise, cited answer drawn directly from your own content.

---

## What gets ingested

### KB Articles
Internal knowledge base content — troubleshooting guides, runbooks, how-tos, FAQs. Upload as Markdown, plain text, or HTML. Once indexed, they're searchable by meaning rather than keyword: a search for "user can't log in" surfaces articles about authentication errors even if those exact words don't appear.

### Product Documentation
End-user and developer-facing docs — feature explanations, tutorials, reference pages, changelogs. Supports Markdown, HTML, and PDF. You can point the scraper at a URL or a sitemap and ingest an entire docs site in one operation.

### API Specifications (Swagger / OpenAPI)
Upload a Swagger 2.0 or OpenAPI 3.x file (YAML or JSON) and each endpoint becomes its own searchable chunk — with method, path, parameters, request body schema, response codes, tags, and deprecation status all extracted and stored as structured metadata.

The dedicated `/api/v1/endpoints` route lets you query just the API layer: ask "how do I upload a file?" and get back the specific `POST /files/upload` endpoint with its full parameter list — not a wall of prose.

### Best Practices
Engineering standards, architectural decision records, coding guidelines, security policies. Keeps institutional knowledge out of Slack DMs and accessible to the whole team (and to AI tooling) permanently.

---

## How ingestion works

1. **Upload or fetch** — drag-and-drop a file, paste text, provide a URL, point at a sitemap, or sync a GitHub repo.
2. **Parse** — format-specific parsers extract clean text. Markdown headings become section boundaries. HTML strips tags. PDFs extract text layers. OpenAPI files parse every operation individually.
3. **Chunk** — content is split into overlapping segments sized for the embedding model. Strategy varies by category: KB articles use a sliding window; SDK docs split at function and code block boundaries; Swagger specs produce one chunk per API endpoint.
4. **Embed** — each chunk is sent to OpenAI `text-embedding-3-large` (3072 dimensions) and the resulting vector is stored alongside the text in PostgreSQL with pgvector.
5. **Index** — an HNSW index on the vector column makes similarity search fast at scale.

Everything is isolated per organization. One tenant's content is never visible to another.

---

## How search works

### Semantic search
A query is embedded with the same model used at ingest time, then compared against all stored chunk vectors using cosine similarity. Results are ranked by relevance score, not keyword frequency — so paraphrases, synonyms, and conceptual matches all surface correctly.

Filters let you narrow by category (e.g. only search Swagger docs), by source (a specific repo or doc set), or by a similarity threshold.

### AI answer synthesis
For questions rather than lookups, the ask pipeline retrieves the top relevant chunks, assembles them as context, and sends them to Anthropic's `claude-sonnet-4-6` with a structured prompt. The model returns:

- A direct answer in plain language
- Step-by-step instructions where applicable
- A runnable code example where applicable
- Numbered citations linking back to the source documents
- A confidence score (high / medium / low) based on how well the retrieved content actually supports the answer
- Related topics to explore

Low-confidence answers are flagged — if the content isn't in the index, the model says so rather than hallucinating.

---

## How you access it

### Web UI (dashboard)
A full admin interface for non-technical users:

- **Sources** — create named collections, assign a category, manage documents inside them
- **Ingest** — file upload, URL scrape, paste text, GitHub sync
- **Search Playground** — test semantic search and ask-AI queries interactively in the browser
- **Document detail** — for Swagger sources, see every endpoint as a structured card with method badge, parameters, and response codes; trigger re-ingestion with a cost estimate shown upfront
- **API Keys** — create and revoke scoped keys (`search`, `ingest`)
- **Analytics** — query volume, latency, feedback trends, daily usage vs plan limits
- **Team** — invite members by email, manage roles, revoke access
- **Settings** — org profile, GitHub connection, billing and plan management

### REST API
A versioned public API authenticated by API key (`Authorization: Bearer sdh_...`). All routes support CORS so they can be called directly from customer-facing frontends.

| Endpoint | What it does |
|---|---|
| `POST /api/v1/search` | Semantic search — returns ranked chunks with similarity scores |
| `POST /api/v1/ask` | AI answer — returns structured answer with steps, code, citations |
| `POST /api/v1/endpoints` | API endpoint search — Swagger-only, returns structured endpoint results |
| `POST /api/v1/ingest/document` | Ingest a new document programmatically |
| `GET /api/v1/ingest/jobs/:id` | Poll an ingestion job for status |
| `POST /api/v1/search/feedback` | Submit helpful / not helpful signal on a result |
| `GET /api/v1/sources` | List all sources for the organization |
| `GET /api/v1/documents/:id` | Fetch a document by ID |
| `GET /api/v1/health` | Health check — returns DB status, no auth required |

### TypeScript SDK (`@semantic-kb/js`)
A zero-dependency typed client wrapping the REST API. Works in Node.js and the browser.

```ts
import { SdhClient } from '@semantic-kb/js'

const client = new SdhClient({
  apiKey: 'sdh_...',
  baseUrl: 'https://your-hub.example.com',
})

// Semantic search
const { results } = await client.search({ query: 'how do I rotate API keys?' })

// AI answer with citations
const answer = await client.ask({ question: 'What are the rate limits for the Pro plan?' })
console.log(answer.answer)       // plain-language answer
console.log(answer.steps)        // step-by-step instructions
console.log(answer.citations)    // source documents
console.log(answer.confidence)   // 'high' | 'medium' | 'low'

// API endpoint search (Swagger docs only)
const { results: endpoints } = await client.searchEndpoints({
  query: 'upload a file',
})
```

### React Widget (`@semantic-kb/react`)
Drop-in components for embedding search and ask directly into your product. Light/dark theme, fully customizable via inline style overrides, no CSS dependencies.

```tsx
import { SdhClient } from '@semantic-kb/js'
import { SearchWidget, AskWidget } from '@semantic-kb/react'

const client = new SdhClient({ apiKey: 'sdh_...', baseUrl: '...' })

// Embeddable search results panel
<SearchWidget client={client} theme="dark" />

// Embeddable AI answer panel
<AskWidget client={client} theme="light" />
```

### MCP Server (`@semantic-kb/mcp-server`)
An MCP (Model Context Protocol) server that exposes the knowledge base as tools that AI agents can call natively — no custom integration code required.

Tools exposed:
- `search_docs` — semantic search across indexed content
- `ask_docs` — AI-synthesized answer with citations
- `list_sources` — enumerate available document collections
- `get_document` — fetch a specific document by ID

**Claude Desktop** — add to `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "semantic-kb": {
      "command": "npx",
      "args": ["-y", "@semantic-kb/mcp-server"],
      "env": {
        "SDH_API_KEY": "sdh_...",
        "SDH_BASE_URL": "https://your-hub.example.com"
      }
    }
  }
}
```

**Remote agents** — a stateless JSON-RPC endpoint at `/api/mcp` is available on any deployed instance, compatible with any MCP-aware agent framework.

---

## Automation

### GitHub sync
Connect a GitHub repo to a source. The platform will:
- List files matching a glob pattern (e.g. `docs/**/*.md`)
- Ingest new files and re-ingest changed ones
- Trigger automatically on every push via a GitHub webhook
- Keep `last_synced_at` updated so you know when content is fresh

### Sitemap scraping
Point the scraper at a URL or a sitemap and ingest an entire docs site. The platform auto-discovers sitemaps via `robots.txt` if you don't have one handy.

### Re-ingestion
When source content changes, re-ingest any document from the dashboard. The platform shows an upfront cost estimate (token count × embedding price) before you confirm.

---

## Multi-tenant and plan-aware

The platform is built for multiple organizations on a single deployment:

- Every table is scoped to `org_id` — tenants are fully isolated
- API keys are scoped (`search`, `ingest`) and hashed with SHA-256 at rest
- Per-plan rate limits (free / starter / pro / enterprise) enforce daily quotas on search, ask, and ingest calls
- Stripe billing integration handles plan upgrades and subscription management
- Team management supports multiple members per org with owner / admin / member roles and email invite links

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend + API | Next.js 15 (App Router) |
| Database | PostgreSQL 15 + pgvector |
| Vector search | HNSW index, cosine similarity |
| Embeddings | OpenAI text-embedding-3-large (3072d) |
| AI synthesis | Anthropic claude-sonnet-4-6 |
| Auth (self-hosted) | JWT in httpOnly cookie (jose + bcryptjs) |
| Auth (managed) | Supabase Auth |
| Billing | Stripe |
| Monorepo | pnpm workspaces + Turborepo |
