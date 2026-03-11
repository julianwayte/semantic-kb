# Ingestion Pipeline

## Overview
The pipeline transforms raw content into searchable, vectorized chunks stored in Supabase.

## Supported Input Methods

| Method | Format | Use Case |
|--------|--------|----------|
| File upload | .md, .txt, .pdf, .html | Manual uploads via web UI |
| URL scrape | Any web page | Docs sites, KB portals |
| API push | JSON payload | CI/CD integration, CMS webhooks |
| OpenAPI / Swagger | .yaml, .json | Auto-parse API endpoints |
| GitHub sync | Repo URL + path glob | SDK/docs repos |

## Pipeline Steps

```
Input
  │
  ▼
1. RECEIVE & STORE
   - Save raw file to Supabase Storage (bucket: raw-docs/{org_id}/)
   - Create document row with status='pending'
   - Create ingestion_job row with status='queued'
   │
  ▼
2. PARSE & EXTRACT
   - .md / .txt  → direct text extraction
   - .html       → html-to-text (strip nav/footer via CSS selectors)
   - .pdf        → pdf-parse library
   - .yaml/.json (OpenAPI) → structured endpoint descriptions
   - GitHub      → fetch file tree, pull each matching file
   │
  ▼
3. CLEAN & NORMALIZE
   - Remove boilerplate (headers, footers, cookie banners)
   - Normalize whitespace, fix encoding
   - Preserve code blocks as distinct units
   - Extract metadata: title, section headers, version tags
   │
  ▼
4. CHUNK
   Strategy varies by category:
   - kb_article / product_docs: recursive character splitting
     • target: 512 tokens, overlap: 64 tokens
   - sdk: function/class boundary splitting (preserve code blocks whole)
   - swagger: one chunk per API endpoint (method + path + description + params)
   - best_practices: paragraph-aware splitting

   Each chunk includes:
   - chunk_index (order within document)
   - parent section heading (for citation)
   - token count
   │
  ▼
5. EMBED
   - Batch chunks (up to 100 per API call) → OpenAI text-embedding-3-large
   - Store embedding VECTOR(3072) in document_chunks
   - Update ingestion_job.chunks_done incrementally (realtime progress)
   │
  ▼
6. FINALIZE
   - Set document.status = 'ready'
   - Set ingestion_job.status = 'done'
   - Fire webhook if org has one configured
   - Emit Supabase Realtime event (UI updates live)
```

## Chunking Strategy Details

### Swagger / OpenAPI
Each endpoint chunk = structured text:
```
[GET /api/v2/users/{id}]
Summary: Retrieve a user by ID
Parameters:
  - id (path, required): string — The user UUID
Response 200: { id, email, name, created_at }
Response 404: User not found
Tags: users, management
```

### SDK Docs
- Parse by code block boundaries
- Keep function signature + docstring + first example together
- Max chunk = 600 tokens; if larger, split at next function

### KB Articles
- Split on H2/H3 headers first
- If section > 512 tokens, apply sliding window within section
- Always include article title + section heading in chunk metadata

## Re-ingestion
- If a document is re-uploaded or re-synced:
  - Delete existing chunks for that document_id
  - Re-run pipeline from step 2
  - document.updated_at is refreshed
  - Embedding cost is re-incurred (show cost estimate in UI before confirm)

## Rate Limits & Cost Guard Rails
- Embedding API calls are batched and rate-limited (60 req/min for OpenAI)
- Per-org monthly token budget configurable in settings
- Alert when approaching 80% of budget
