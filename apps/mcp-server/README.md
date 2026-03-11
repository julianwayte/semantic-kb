# @semantic-kb/mcp-server

MCP (Model Context Protocol) server for Semantic KB. Exposes your company's technical documentation as tools that AI agents can call natively.

## Tools

| Tool | Description |
|------|-------------|
| `search_docs` | Semantic search — returns ranked document chunks |
| `ask_docs` | AI-synthesized answer with steps, code, citations |
| `list_sources` | List all documentation sources and their IDs |
| `get_document` | Retrieve full document content by ID |

## Quick start

### 1. Get an API key

In the Semantic KB dashboard → API Keys → Create key with `search` scope.

### 2. Claude Desktop (stdio)

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS):

```json
{
  "mcpServers": {
    "my-company-docs": {
      "command": "npx",
      "args": ["-y", "@semantic-kb/mcp-server"],
      "env": {
        "SDH_API_KEY": "sdh_your_key_here",
        "SDH_BASE_URL": "https://your-app.vercel.app/api/v1"
      }
    }
  }
}
```

Restart Claude Desktop. Your documentation tools will appear in the tools panel.

### 3. Cursor / other MCP hosts

Same config format — refer to your host's MCP setup docs.

### 4. HTTP server mode (for remote agent pipelines)

Run as a long-lived HTTP+SSE server:

```bash
SDH_API_KEY=sdh_... SDH_BASE_URL=https://your-app.vercel.app/api/v1 \
  npx @semantic-kb/mcp-server --http
```

Runs on port 3100 by default (override with `SDH_HTTP_PORT`).

Connect your MCP client to:
- SSE:     `GET  http://localhost:3100/sse`   (Authorization: Bearer sdh_...)
- Message: `POST http://localhost:3100/message?sessionId=<id>`

### 5. Hosted HTTP endpoint (serverless-compatible)

If you don't want to run the standalone server, use the hosted endpoint in the web app:

```
POST https://your-app.vercel.app/api/mcp
Authorization: Bearer sdh_your_key_here
Content-Type: application/json

{"jsonrpc":"2.0","id":1,"method":"tools/list"}
```

This is a stateless HTTP transport — fully compatible with serverless (Vercel, Cloudflare).

## Environment variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SDH_API_KEY` | Yes | — | API key starting with `sdh_` |
| `SDH_BASE_URL` | No | `https://your-app.vercel.app/api/v1` | API base URL |
| `SDH_HTTP_PORT` | No | `3100` | Port for `--http` mode |

## Example Claude Desktop interaction

Once configured, Claude can answer questions like:

> "Check our docs — how do I handle rate limiting in the API?"

Claude will automatically call `search_docs` or `ask_docs` and incorporate your documentation into its response, with citations.

## Development

```bash
# Run from source (requires tsx)
SDH_API_KEY=sdh_... pnpm dev

# Build
pnpm build

# Run built output
SDH_API_KEY=sdh_... pnpm start
SDH_API_KEY=sdh_... pnpm start:http
```
