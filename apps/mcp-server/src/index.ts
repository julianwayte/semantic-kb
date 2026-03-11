#!/usr/bin/env node
/**
 * Semantic KB MCP Server
 *
 * Modes:
 *   stdio (default) — for Claude Desktop and any MCP host that spawns the process
 *   --http           — Express HTTP+SSE server for remote agent pipelines
 *
 * Environment variables:
 *   SDH_API_KEY   (required) — your Semantic KB API key (starts with sdh_)
 *   SDH_BASE_URL  (optional) — API base URL, defaults to https://your-app.vercel.app/api/v1
 *   SDH_HTTP_PORT (optional) — port for --http mode, defaults to 3100
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { clientFromEnv } from './client.js'
import { createMcpServer } from './server.js'

const args = process.argv.slice(2)
const httpMode = args.includes('--http')

async function startStdio() {
  const client = clientFromEnv()
  const server = createMcpServer(client)
  const transport = new StdioServerTransport()

  await server.connect(transport)
  // Server runs until the process is killed — no further code needed
}

async function startHttp() {
  // Dynamic import so express is not loaded in stdio mode
  const { default: express } = await import('express')
  const { SSEServerTransport } = await import('@modelcontextprotocol/sdk/server/sse.js')

  const client = clientFromEnv()
  const app = express()
  app.use(express.json())

  const port = parseInt(process.env.SDH_HTTP_PORT || '3100', 10)

  // Store active SSE transports keyed by session ID
  const sessions = new Map<string, InstanceType<typeof SSEServerTransport>>()

  // GET /sse — client opens an SSE connection
  app.get('/sse', async (req, res) => {
    const apiKey = (req.headers.authorization || '').replace('Bearer ', '').trim()
    if (!apiKey.startsWith('sdh_')) {
      res.status(401).json({ error: 'Unauthorized — provide a valid SDH API key in Authorization header' })
      return
    }

    const transport = new SSEServerTransport('/message', res)
    const server = createMcpServer(client)

    sessions.set(transport.sessionId, transport)

    res.on('close', () => {
      sessions.delete(transport.sessionId)
    })

    await server.connect(transport)
  })

  // POST /message — client sends JSON-RPC messages
  app.post('/message', async (req, res) => {
    const sessionId = req.query.sessionId as string
    const transport = sessions.get(sessionId)

    if (!transport) {
      res.status(404).json({ error: 'Session not found' })
      return
    }

    await transport.handlePostMessage(req, res)
  })

  // Health check
  app.get('/health', (_req, res) => {
    res.json({ ok: true, sessions: sessions.size })
  })

  app.listen(port, () => {
    console.error(`[SDH MCP] HTTP server running on port ${port}`)
    console.error(`[SDH MCP]   SSE:     GET  http://localhost:${port}/sse`)
    console.error(`[SDH MCP]   Message: POST http://localhost:${port}/message?sessionId=<id>`)
    console.error(`[SDH MCP]   Health:  GET  http://localhost:${port}/health`)
  })
}

// ─── Entry point ─────────────────────────────────────────────────────────────

if (httpMode) {
  startHttp().catch(err => {
    console.error('[SDH MCP] Fatal error:', err.message)
    process.exit(1)
  })
} else {
  startStdio().catch(err => {
    console.error('[SDH MCP] Fatal error:', err.message)
    process.exit(1)
  })
}
