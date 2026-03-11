# Web UI Design

## Tech Stack
- Next.js 15 (App Router)
- Tailwind CSS + shadcn/ui components
- Supabase Auth (email/password + Google OAuth)
- React Query (TanStack) for data fetching
- Deployed on Vercel

## Application Structure

```
app/
├── (auth)/
│   ├── login/              # Sign in page
│   ├── signup/             # Registration + org creation
│   └── accept-invite/      # Team member invite flow
│
├── (dashboard)/
│   ├── layout.tsx          # Sidebar + org context
│   │
│   ├── search/             # Search Playground
│   │   └── page.tsx
│   │
│   ├── sources/            # Document Sources
│   │   ├── page.tsx        # List all sources
│   │   ├── new/page.tsx    # Create source
│   │   └── [id]/
│   │       ├── page.tsx    # Source detail + documents list
│   │       └── ingest/page.tsx  # Upload / add docs to source
│   │
│   ├── documents/          # All documents
│   │   ├── page.tsx        # List with filters
│   │   └── [id]/page.tsx   # Document detail + chunks viewer
│   │
│   ├── api-keys/           # API Key Management
│   │   └── page.tsx
│   │
│   ├── analytics/          # Usage dashboard
│   │   └── page.tsx
│   │
│   ├── settings/           # Org settings
│   │   ├── page.tsx        # General settings
│   │   ├── team/page.tsx   # Manage members
│   │   └── billing/page.tsx
│   │
│   └── page.tsx            # Dashboard home / overview
│
└── api/                    # API Route handlers
    ├── v1/
    │   ├── search/route.ts
    │   ├── ask/route.ts
    │   ├── ingest/
    │   │   ├── document/route.ts
    │   │   └── jobs/[id]/route.ts
    │   ├── sources/route.ts
    │   ├── documents/[id]/route.ts
    │   └── analytics/usage/route.ts
    └── mcp/
        └── [...]/route.ts  # HTTP MCP transport
```

## Key UI Screens

### Dashboard Home
- Stats cards: total documents, total chunks, searches this month, AI answers this month
- Recent ingestion jobs with status badges
- Quick action buttons: "Add Documents", "Search Playground"

### Search Playground
- Split-pane: left = query input + filters, right = results
- Toggle between "Semantic Search" and "Ask AI" modes
- Category filter chips (KB, Docs, SDK, Swagger, Best Practices)
- Results show: document title, section, similarity %, content snippet
- For AI mode: full structured answer with collapsible citations
- "Try in your app" button shows code snippet for API call

### Source Management
- Card grid of sources with category badge, doc count, last updated
- Create source: name, category, description
- Source detail: paginated document list, ingest options

### Document Ingestion
Four tabs:
1. **Upload** — drag & drop file(s), shows supported formats
2. **URL** — paste URL(s) to scrape, one per line
3. **API Push** — shows code snippet for programmatic ingestion
4. **GitHub** — repo URL + branch + glob pattern (e.g. `docs/**/*.md`)

Ingestion progress:
- Live progress bar (via Supabase Realtime subscription)
- Shows: parsing → chunking → embedding → done
- Chunk count and estimated cost displayed

### Document Detail
- Full document metadata
- Chunks viewer: each chunk shown as a card with its embedding similarity scores
- Allows manual re-ingest or deletion

### API Keys
- List of keys with name, prefix (first 8 chars), scopes, last used date
- Create: name + scopes (checkboxes: search, ingest, admin)
- Key shown once on creation (copy prompt)
- Revoke button with confirmation

### Analytics
- Time series chart: searches + AI asks per day (last 30 days)
- Token usage breakdown: embedding vs. generation
- Top queries list
- Feedback sentiment: % helpful / not helpful

## Embedding the Search Widget
For customers who want to embed search in their own product, provide a pre-built
React component:
```tsx
import { SemanticSearchWidget } from '@semantic-kb/react'

<SemanticSearchWidget
  apiKey="sdh_live_pub_xxxx"   // publishable key (search-only scope)
  categories={['kb_article', 'product_docs']}
  mode="ask"                   // "search" | "ask"
  theme="light"
/>
```

This renders a floating search button → modal with full Q&A UI, requiring
zero backend work from the customer.
