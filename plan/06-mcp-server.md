# MCP Server Design

## What is the MCP Server?
The Semantic KB exposes an MCP (Model Context Protocol) server so that AI agents
(Claude Desktop, Cursor, custom agent pipelines) can query a company's documentation
as a native tool — without needing to call the REST API manually.

## Transport
- **Stdio** — for local dev / Claude Desktop integration
- **HTTP/SSE** — for remote agent pipelines (authenticated with API key)

## Server Identity
```json
{
  "name": "semantic-kb",
  "version": "1.0.0",
  "description": "Semantic search and AI Q&A over your company's documentation"
}
```

## Exposed Tools

### tool: search_docs
Semantic search across documentation.

Input schema:
```json
{
  "type": "object",
  "properties": {
    "query": {
      "type": "string",
      "description": "Natural language search query"
    },
    "categories": {
      "type": "array",
      "items": { "enum": ["kb_article","product_docs","sdk","swagger","best_practices"] },
      "description": "Filter to specific doc categories (optional)"
    },
    "limit": {
      "type": "integer",
      "default": 5,
      "maximum": 20
    }
  },
  "required": ["query"]
}
```

Returns: array of matching chunks with titles, sections, content, similarity scores.

---

### tool: ask_docs
AI-synthesized answer grounded in documentation.

Input schema:
```json
{
  "type": "object",
  "properties": {
    "question": {
      "type": "string",
      "description": "The question to answer from the documentation"
    },
    "categories": {
      "type": "array",
      "items": { "enum": ["kb_article","product_docs","sdk","swagger","best_practices"] }
    }
  },
  "required": ["question"]
}
```

Returns: structured answer with steps, code example, confidence, citations.

---

### tool: list_sources
List available documentation sources/collections.

Input: none

Returns:
```json
[
  { "id": "uuid", "name": "v2 API Reference", "category": "swagger", "document_count": 45 },
  { "id": "uuid", "name": "Getting Started Guide", "category": "product_docs", "document_count": 12 }
]
```

---

### tool: get_document
Retrieve the full content of a specific document by ID.

Input:
```json
{ "document_id": "uuid" }
```

Returns: title, content, category, url, metadata.

---

## MCP Server Implementation

```typescript
// packages/mcp-server/src/index.ts
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

const server = new Server({ name: 'semantic-kb', version: '1.0.0' }, {
  capabilities: { tools: {} }
})

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [searchDocsTool, askDocsTool, listSourcesTool, getDocumentTool]
}))

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const apiKey = process.env.SDH_API_KEY  // set in Claude Desktop config
  const baseUrl = process.env.SDH_BASE_URL || 'https://api.semantickb.com/v1'

  switch (request.params.name) {
    case 'search_docs': return handleSearchDocs(request.params.arguments, apiKey, baseUrl)
    case 'ask_docs':    return handleAskDocs(request.params.arguments, apiKey, baseUrl)
    case 'list_sources': return handleListSources(apiKey, baseUrl)
    case 'get_document': return handleGetDocument(request.params.arguments, apiKey, baseUrl)
    default: throw new McpError(ErrorCode.MethodNotFound, 'Unknown tool')
  }
})

const transport = new StdioServerTransport()
await server.connect(transport)
```

## Claude Desktop Configuration Example
```json
{
  "mcpServers": {
    "my-company-docs": {
      "command": "npx",
      "args": ["@semantic-kb/mcp-server"],
      "env": {
        "SDH_API_KEY": "sdh_live_xxxxxxxxxxxx",
        "SDH_BASE_URL": "https://api.semantickb.com/v1"
      }
    }
  }
}
```

## Remote HTTP/SSE Transport (for agent pipelines)
```
GET  https://mcp.semantickb.com/sse
     Authorization: Bearer sdh_live_xxxx
     → SSE stream for MCP protocol

POST https://mcp.semantickb.com/message
     Authorization: Bearer sdh_live_xxxx
     Content-Type: application/json
     → MCP JSON-RPC request body
```

## Publishing
- Published as `@semantic-kb/mcp-server` on npm
- Customer installs once: `npm i -g @semantic-kb/mcp-server`
- Configured with their API key; works with any MCP-compatible host
