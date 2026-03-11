# Architecture

## High-Level Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                          CLIENT LAYER                               │
│  Web UI (Next.js)  │  Customer SaaS (REST API)  │  AI Agents (MCP) │
└──────────┬─────────┴────────────┬────────────────┴────────┬─────────┘
           │                      │                          │
           ▼                      ▼                          ▼
┌─────────────────────────────────────────────────────────────────────┐
│               API GATEWAY  (Next.js API Routes / Edge)              │
│   Auth middleware  │  Rate limiting  │  Org/tenant routing          │
│   ─ Supabase JWT (supabase mode)                                    │
│   ─ sdh_session JWT via jose (postgres mode)                        │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────┐   ┌───────────────────────┐   ┌───────────────────┐
│  Ingestion    │   │  Search & AI          │   │  Admin            │
│  Service      │   │  Service              │   │  Service          │
│  - Parse docs │   │  - Vector search      │   │  - Org mgmt       │
│  - Chunk text │   │  - LLM synthesis      │   │  - API keys       │
│  - Embed      │   │  - Citation build     │   │  - Usage stats    │
│  - Store      │   │  - Answer format      │   │  - Settings       │
└───────┬───────┘   └──────────┬────────────┘   └───────────────────┘
        │                      │
        ▼                      ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    DB ABSTRACTION LAYER  (lib/db)                   │
│   getDb() → DbAdapter interface — same API regardless of backend   │
│   pg (node-postgres) client used in both modes via DATABASE_URL     │
└─────────────────────────┬───────────────────────────────────────────┘
                          │
          ┌───────────────┴───────────────┐
          │   DB_PROVIDER env var         │
          ▼                               ▼
┌─────────────────────┐       ┌───────────────────────┐
│  SUPABASE  (managed)│       │  POSTGRESQL  (self-   │
│                     │       │  hosted / any provider)│
│  PostgreSQL         │       │                       │
│  + pgvector (HNSW)  │       │  PostgreSQL           │
│  + Auth (JWT/RLS)   │       │  + pgvector (HNSW)    │
│  + Storage          │       │  + users table        │
│  + Realtime         │       │  + jose JWT sessions  │
│                     │       │  + bcrypt passwords   │
│  Auth: Supabase SSR │       │                       │
│  Isolation: RLS     │       │  Auth: sdh_session    │
│                     │       │  Isolation: app-level │
│  DATABASE_URL →     │       │  DATABASE_URL →       │
│  Supabase pooler    │       │  your Postgres        │
└─────────────────────┘       └───────────────────────┘
          │                               │
          └───────────────┬───────────────┘
                          ▼
               ┌──────────────────────┐
               │  Shared Tables       │
               │  - organizations     │
               │  - user_profiles     │
               │  - documents         │
               │  - document_chunks   │
               │    (VECTOR 3072d)    │
               │  - document_sources  │
               │  - ingestion_jobs    │
               │  - api_keys          │
               │  - search_logs       │
               └──────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                       EXTERNAL AI SERVICES                          │
│  OpenAI text-embedding-3-large (3072d)  │  Anthropic claude-sonnet  │
│  ─ Embeddings for all ingested chunks   │  ─ RAG answer synthesis   │
└─────────────────────────────────────────────────────────────────────┘
```

## Technology Stack

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| Frontend | Next.js 15 (App Router) | Full-stack, SSR, API routes |
| Styling | Tailwind CSS | Rapid UI |
| Backend API | Next.js API Routes | Co-located with frontend |
| DB abstraction | `lib/db` (DbAdapter + pg) | Single API, dual backend |
| Database (managed) | Supabase (PostgreSQL + pgvector) | Zero-ops, Auth + RLS built-in |
| Database (self-hosted) | PostgreSQL + pgvector | Full control, no vendor lock-in |
| Vector index | pgvector HNSW (both modes) | ANN search, no separate vector DB |
| Auth (Supabase mode) | Supabase Auth + `@supabase/ssr` | JWT + RLS managed |
| Auth (Postgres mode) | `jose` JWT + `bcryptjs` | Lightweight, self-contained |
| Embeddings | OpenAI text-embedding-3-large | Best quality/cost ratio |
| LLM synthesis | Claude claude-sonnet-4-6 (Anthropic) | Answer generation |
| MCP server | `@modelcontextprotocol/sdk` (Node.js) | Expose tools to AI agents |
| Deployment | Vercel (frontend) + Supabase or any Postgres | Flexible |

## Backend Provider Selection

Set `DB_PROVIDER` (and `NEXT_PUBLIC_DB_PROVIDER`) in your environment:

| `DB_PROVIDER` | Auth mechanism | DB connection | Tenant isolation |
|---|---|---|---|
| `supabase` (default) | Supabase Auth JWT, managed via `@supabase/ssr` | `DATABASE_URL` → Supabase pooler | Row Level Security (RLS) |
| `postgres` | `jose` JWT stored in `sdh_session` httpOnly cookie | `DATABASE_URL` → any Postgres | Application-level `org_id` filtering |

Both providers use identical SQL queries via the same `DbAdapter`. Switching backends requires only changing env vars — no code changes.

## Multi-Tenancy Model
- Each customer = one `organization` row
- All data (documents, chunks, sources, keys) scoped to `org_id`
- **Supabase mode**: RLS enforces isolation at the DB level via `auth.uid()`
- **Postgres mode**: every query explicitly filters by `org_id`; `sdh_session` JWT embeds `orgId` and `role` to avoid extra DB lookups
- API keys are SHA-256 hashed, stored per org, validated on every public API request

## Migration Files

| File | Purpose |
|------|---------|
| `supabase/migrations/0001_initial_schema.sql` | All tables, pgvector extension, HNSW index |
| `supabase/migrations/0002_rls_policies.sql` | RLS policies for Supabase mode |
| `supabase/migrations/0003_functions.sql` | `match_chunks()` and `get_usage_stats()` SQL functions |
| `supabase/postgres-migrations/001_standalone_schema.sql` | Full standalone schema (replaces `auth.users`, removes RLS) |
