# Project Structure (Monorepo)

## Repository Layout

```
semantic-kb/
│
├── apps/
│   ├── web/                        # Next.js 15 web app (UI + API routes)
│   │   ├── app/
│   │   ├── components/
│   │   ├── lib/
│   │   │   ├── supabase/           # Supabase client + server helpers
│   │   │   ├── embedding.ts        # OpenAI embedding wrapper
│   │   │   ├── chunker.ts          # Text chunking logic per category
│   │   │   ├── ingestion.ts        # Orchestrates pipeline steps
│   │   │   ├── search.ts           # Vector search RPC wrappers
│   │   │   └── ai.ts               # Claude answer synthesis
│   │   ├── middleware.ts           # Auth + API key validation
│   │   ├── package.json
│   │   └── next.config.ts
│   │
│   └── mcp-server/                 # Standalone MCP server package
│       ├── src/
│       │   ├── index.ts            # Server entry + transport setup
│       │   ├── tools/
│       │   │   ├── search-docs.ts
│       │   │   ├── ask-docs.ts
│       │   │   ├── list-sources.ts
│       │   │   └── get-document.ts
│       │   └── client.ts           # REST API client for SDH API
│       ├── bin/
│       │   └── mcp-server.js       # npx entry point
│       └── package.json
│
├── packages/
│   ├── js-sdk/                     # @semantic-kb/js (API client)
│   │   ├── src/
│   │   │   ├── client.ts
│   │   │   ├── types.ts
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   └── react/                      # @semantic-kb/react (embeddable widget)
│       ├── src/
│       │   ├── SemanticSearchWidget.tsx
│       │   ├── AskWidget.tsx
│       │   └── index.ts
│       └── package.json
│
├── supabase/
│   ├── migrations/                 # SQL migration files (numbered)
│   │   ├── 0001_initial_schema.sql
│   │   ├── 0002_rls_policies.sql
│   │   ├── 0003_match_chunks_fn.sql
│   │   └── 0004_indexes.sql
│   ├── functions/                  # Supabase Edge Functions
│   │   └── process-ingestion-job/  # Background embedding worker
│   │       └── index.ts
│   └── seed.sql                    # Dev seed data
│
├── plan/                           # This planning directory
│
├── .env.example
├── package.json                    # Root workspace config
├── turbo.json                      # Turborepo config
└── README.md
```

## Environment Variables

```bash
# .env.example

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...         # Server-only, never expose to client

# OpenAI (embeddings)
OPENAI_API_KEY=sk-...

# Anthropic (answer synthesis)
ANTHROPIC_API_KEY=sk-ant-...

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
API_SECRET=<random 32 char string>       # For signing internal calls

# Optional: Cohere (re-ranking)
COHERE_API_KEY=...
```

## Development Setup

```bash
# Install dependencies (using pnpm workspaces)
pnpm install

# Start Supabase local dev stack
npx supabase start

# Apply migrations
npx supabase db push

# Run web app
pnpm --filter web dev

# Run MCP server in dev (stdio mode)
pnpm --filter mcp-server dev
```

## Deployment

| Component | Platform | Notes |
|-----------|----------|-------|
| Web app + API routes | Vercel | Auto-deploy from main branch |
| Supabase | Supabase Cloud | Managed Postgres + Auth + Storage |
| Edge Functions | Supabase Edge Functions | Deno runtime, auto-scaled |
| MCP server | npm package | Users install; no hosting needed |
| JS SDK | npm package | Published on release |
| React widget | npm package | Published on release |
