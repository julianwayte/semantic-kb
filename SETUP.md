# Setup Guide

## Prerequisites
- Node.js 20+
- pnpm 9+
- PostgreSQL 15+ with `pgvector` extension
- OpenAI API key
- Anthropic API key

---

## 1. Install dependencies

```bash
pnpm install
```

---

## 2. Provision a PostgreSQL database

You need a Postgres 15+ instance with the `pgvector` extension available. Recommended options:

- **Neon** (neon.tech) — free tier, pgvector built-in, serverless-friendly
- **Railway** — simple setup, enable pgvector via `CREATE EXTENSION vector`
- **Supabase** — use as plain Postgres (see note below)
- **Self-hosted** — install the `pgvector` extension on your own server

Once provisioned, grab your connection string:
```
postgresql://user:password@host:5432/dbname
```

> **Using Supabase as a plain Postgres host?**
> You can point `DATABASE_URL` at Supabase's connection pooler and set `DB_PROVIDER=postgres`.
> This uses Supabase only for the database — not for auth. See the [Supabase mode](#supabase-mode) section at the bottom if you want to use Supabase Auth instead.

---

## 3. Run migrations

```bash
psql $DATABASE_URL -f supabase/postgres-migrations/001_standalone_schema.sql
psql $DATABASE_URL -f supabase/postgres-migrations/002_team_invites.sql
```

This creates all tables, enables `pgvector`, creates the HNSW index on embeddings, adds the `match_chunks` search function, and creates the `team_invites` table. Data isolation is enforced at the application layer via `org_id` on every table.

---

## 4. Configure environment

```bash
cp .env.example apps/web/.env.local
```

Generate an auth secret:
```bash
openssl rand -hex 32
```

Edit `apps/web/.env.local` with your values:

```env
# Backend provider
DB_PROVIDER=postgres
NEXT_PUBLIC_DB_PROVIDER=postgres

# Your Postgres connection string
DATABASE_URL=postgresql://user:password@host:5432/dbname

# Auth secret — paste the hex string from openssl above
AUTH_SECRET=<your-64-char-hex-string>

# OpenAI (embeddings — text-embedding-3-large)
OPENAI_API_KEY=sk-...

# Anthropic (AI answer synthesis — claude-sonnet-4-6)
ANTHROPIC_API_KEY=sk-ant-...

# Your app URL (no trailing slash)
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Optional: Stripe billing

Create products in the Stripe dashboard, then add:

```env
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_STARTER=price_...
STRIPE_PRICE_PRO=price_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_...
```

### Optional: GitHub sync

Create an OAuth App at github.com/settings/developers. Set the callback URL to `{NEXT_PUBLIC_APP_URL}/api/auth/github/callback`, then add:

```env
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
```

---

## 5. Start the dev server

```bash
pnpm dev
# or just the web app:
pnpm --filter web dev
```

Open http://localhost:3000

---

## 6. Create your first account

1. Go to http://localhost:3000/signup
2. Enter your company name, email, and password
3. You'll be redirected to the dashboard

In Postgres mode, auth uses a JWT stored in an `sdh_session` httpOnly cookie — no external auth service required.

---

## 7. Ingest your first document

1. Click **New Source** → choose a category (KB Article, Product Docs, SDK, Swagger, Best Practices)
2. Click **Add Documents** on the source page
3. Upload a `.md`, `.txt`, `.html`, `.pdf`, or `.yaml/.json` file — or paste content directly
4. Watch the ingestion progress bar
5. Go to **Search Playground** and run a semantic search

---

## 8. Get an API key

1. Go to **API Keys** → **Create Key**
2. Choose scopes: `search` for read-only, add `ingest` to allow document ingestion
3. Copy the key — it's only shown once

Test it:
```bash
curl -X POST http://localhost:3000/api/v1/search \
  -H "Authorization: Bearer sdh_your_key" \
  -H "Content-Type: application/json" \
  -d '{"query": "how do I authenticate?"}'

curl -X POST http://localhost:3000/api/v1/ask \
  -H "Authorization: Bearer sdh_your_key" \
  -H "Content-Type: application/json" \
  -d '{"question": "How do I reset my password?"}'
```

---

## Deploying to production (Vercel)

```bash
npm i -g vercel
vercel deploy --prod
```

Or connect the repo in the Vercel dashboard — set the root directory to `apps/web`.

Set all environment variables from step 4 in the Vercel project settings, updating `NEXT_PUBLIC_APP_URL` to your live domain.

### Stripe webhook (if using billing)

In the Stripe dashboard, add a webhook endpoint:
- URL: `https://yourdomain.com/api/webhooks/stripe`
- Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`

Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.

### Health check

```bash
curl https://yourdomain.com/api/v1/health
# {"status":"ok","checks":{"database":"ok"},...}
```

---

## Project structure

```
apps/web/
├── app/
│   ├── (auth)/          login, signup
│   ├── (dashboard)/     all UI pages
│   └── api/
│       ├── v1/          public REST API (API key auth)
│       ├── playground/  web UI search routes (session auth)
│       └── internal/    web UI management routes (session auth)
├── components/          React components
├── lib/
│   ├── db/              DbAdapter interface + pg implementation
│   ├── auth/            auth providers (postgres JWT / supabase)
│   ├── embedding.ts     OpenAI embedding wrapper
│   ├── chunker.ts       text chunking strategies
│   ├── parsers.ts       file format parsers (md, html, pdf, yaml)
│   ├── ingestion.ts     pipeline orchestration
│   ├── search.ts        vector search
│   ├── ai.ts            Claude answer synthesis
│   ├── api-keys.ts      key generation, validation, rate limiting
│   ├── plan-limits.ts   per-plan limits (free/starter/pro/enterprise)
│   ├── stripe.ts        billing helpers
│   ├── github.ts        GitHub OAuth + sync helpers
│   └── cors.ts          CORS headers for public v1 routes
└── middleware.ts         auth routing
supabase/
├── postgres-migrations/ standalone schema (use these for Postgres mode)
└── migrations/          Supabase schema with RLS (use for Supabase mode)
packages/
├── js-sdk/              @semantic-kb/js — TypeScript API client
└── react-widget/        @semantic-kb/react — embeddable UI widgets
apps/mcp-server/         @semantic-kb/mcp-server — MCP server package
```

---

## Architecture notes

- Ingestion runs inline in the API route. For large documents this can hit Vercel's 60s timeout — move to a background queue (e.g. Inngest, BullMQ) for production workloads with large files.
- Embeddings: OpenAI `text-embedding-3-large` (3072 dimensions), stored in pgvector with an HNSW index.
- AI answers: Anthropic `claude-sonnet-4-6` with structured output.
- Rate limiting: in-memory sliding window per org per day. For multi-instance deployments, replace with Redis.

---

## Supabase mode

If you want to use Supabase Auth (managed auth, magic links, social login, RLS), set:

```env
DB_PROVIDER=supabase
NEXT_PUBLIC_DB_PROVIDER=supabase
DATABASE_URL=<supabase-pooler-url>
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

Then run the Supabase migrations instead of the postgres-migrations:

```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

`AUTH_SECRET` is not needed in Supabase mode. Everything else (env vars, deployment steps) is the same.
