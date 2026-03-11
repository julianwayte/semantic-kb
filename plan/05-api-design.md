# Public REST API Design

## Authentication
All API calls from customer SaaS apps use an API key:
```
Authorization: Bearer sdh_live_xxxxxxxxxxxxxxxx
```
API key is validated server-side: hash it → lookup org → attach org context to request.

## Base URL
```
https://api.semantickb.com/v1
```
Or self-hosted / white-label subdomain: `https://docs-ai.{customer}.com/v1`

---

## Endpoints

### Search

#### POST /search
Semantic search. Returns ranked chunks.

Request:
```json
{
  "query": "How do I authenticate with OAuth2?",
  "categories": ["kb_article", "swagger"],   // optional filter
  "limit": 5,                                 // default 5, max 20
  "threshold": 0.72                           // similarity floor, optional
}
```

Response:
```json
{
  "results": [
    {
      "id": "chunk-uuid",
      "document_id": "doc-uuid",
      "document_title": "Authentication Guide",
      "category": "kb_article",
      "section": "OAuth2 Setup",
      "content": "To authenticate using OAuth2...",
      "similarity": 0.91,
      "url": "https://docs.acme.com/auth/oauth2",
      "metadata": {}
    }
  ],
  "query_id": "log-uuid"
}
```

#### POST /ask
AI-synthesized answer (RAG). Returns structured answer with citations.

Request:
```json
{
  "question": "My OAuth2 token keeps expiring after 5 minutes, how do I fix this?",
  "categories": ["kb_article", "best_practices"],
  "context": {                      // optional caller-provided context
    "product_version": "2.4.1",
    "user_plan": "enterprise"
  }
}
```

Response:
```json
{
  "answer": "Token expiry is controlled by the access_token_ttl setting...",
  "steps": [
    "Navigate to Settings > Security > Token Lifetime",
    "Set access_token_ttl to desired value in seconds",
    "Redeploy your auth service to apply changes"
  ],
  "code_example": "// config.yaml\naccess_token_ttl: 3600",
  "confidence": "high",
  "citations": [
    {
      "source_num": 1,
      "document_title": "Security Configuration Guide",
      "section": "Token Settings",
      "document_id": "uuid",
      "url": "https://docs.acme.com/security/tokens"
    }
  ],
  "related_topics": ["refresh tokens", "session management"],
  "query_id": "log-uuid"
}
```

#### POST /search/feedback
Submit thumbs up/down on a result.

```json
{ "query_id": "log-uuid", "feedback": "helpful" }
```

---

### Ingestion (for CI/CD / programmatic push)

#### POST /ingest/document
Push a single document programmatically.

Request:
```json
{
  "title": "API Rate Limiting",
  "content": "# Rate Limiting\n\nOur API enforces...",
  "category": "kb_article",
  "source_id": "source-uuid",   // optional, groups into a source
  "url": "https://docs.acme.com/rate-limiting",
  "metadata": { "version": "2.0", "tags": ["api", "limits"] }
}
```

Response:
```json
{
  "document_id": "doc-uuid",
  "job_id": "job-uuid",
  "status": "queued"
}
```

#### GET /ingest/jobs/{job_id}
Poll ingestion job status.

```json
{
  "job_id": "uuid",
  "status": "running",
  "chunks_total": 12,
  "chunks_done": 7,
  "document_id": "uuid"
}
```

#### DELETE /documents/{document_id}
Remove a document and all its chunks.

---

### Sources

#### GET /sources
List all document sources for the org.

#### POST /sources
Create a new source group.

#### GET /sources/{source_id}/documents
List documents in a source.

---

### Usage & Analytics

#### GET /analytics/usage
Returns monthly token usage, search count, ask count.

```json
{
  "period": "2026-03",
  "search_count": 4821,
  "ask_count": 1203,
  "tokens_embedded": 2400000,
  "tokens_generated": 380000,
  "estimated_cost_usd": 12.40
}
```

---

## Rate Limits by Plan

| Plan | Search/min | Ask/min | Ingest docs/day |
|------|-----------|---------|----------------|
| Free | 10 | 5 | 50 |
| Starter | 60 | 20 | 500 |
| Pro | 300 | 100 | 5,000 |
| Enterprise | Custom | Custom | Unlimited |

## SDK Libraries (Phase 4+)
- `@semantic-kb/js` — JavaScript/TypeScript
- `semantic-kb` — Python
- Both wrap the REST API with typed responses and auto-retry
