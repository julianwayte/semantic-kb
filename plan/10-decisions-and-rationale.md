# Key Decisions & Rationale

## Why pgvector instead of Pinecone/Weaviate/Qdrant?
- Supabase includes pgvector — no separate vector DB to manage, operate, or pay for
- Tenant isolation via RLS is trivially solved (same system as all other data)
- HNSW indexing gives good ANN performance for the expected scale (millions of chunks per org)
- If scale demands it, can migrate to a dedicated vector DB later; schema is isolated enough to swap

## Why OpenAI text-embedding-3-large?
- 3072 dimensions — best retrieval quality in benchmarks
- Cost: $0.13 / million tokens — reasonable for ingestion volumes
- Alternative: text-embedding-3-small (1536d, $0.02/M) for cost-sensitive orgs
- Local alternative (future): nomic-embed-text via Ollama for self-hosted deployments

## Why Claude for synthesis instead of GPT-4?
- Claude claude-sonnet-4-6 has superior instruction following for structured output
- Longer context window handles large chunk sets
- Citation adherence is stronger (less hallucination in RAG tasks)
- Anthropic alignment makes it safer for enterprise deployment

## Why Next.js for both UI and API?
- Single deployment unit (Vercel) — simpler ops
- API routes run as Edge Functions — low latency globally
- Co-location reduces round trips for server-side data fetching
- Could extract API to a standalone service later if needed

## Why MCP over a custom agent integration?
- MCP is becoming the standard for connecting AI agents to data sources
- Claude Desktop, Cursor, and other hosts support it natively
- Customers get zero-friction AI agent access without custom tool development
- Future-proofs against new MCP hosts as the ecosystem grows

## Multi-tenant data isolation strategy
- RLS at database level is the strongest guarantee (enforced even if app code has bugs)
- API keys include org scope; all queries are filtered by org_id at both app and DB levels
- Defense in depth: app layer + RLS layer

## Chunking: why different strategies per category?
- KB articles and product docs are narrative — sliding window with overlap preserves context
- SDK docs are code-heavy — splitting at function/class boundaries keeps semantically complete units
- Swagger specs are already structured — one chunk per endpoint is the natural unit
- Mixing strategies into one approach would degrade retrieval quality for at least 2-3 categories

## Re-ranking: deferred to Phase 5
- Cross-encoder re-ranking improves precision significantly but adds ~200ms latency and cost
- For v1, HNSW + threshold filtering is sufficient
- Cohere Rerank is the pragmatic add when quality complaints arise

## Publishable API key (search-only scope)
- Customers want to call the search/ask API from their frontend JS
- Exposing a full API key client-side is dangerous
- Publishable keys are scoped to search only + CORS-restricted to the customer's domain
- Pattern borrowed from Stripe's publishable key model
