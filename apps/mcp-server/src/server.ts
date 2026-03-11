import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js'
import type { SdhClient } from './client.js'
import { searchDocsTool, handleSearchDocs } from './tools/search-docs.js'
import { askDocsTool, handleAskDocs } from './tools/ask-docs.js'
import { listSourcesTool, handleListSources } from './tools/list-sources.js'
import { getDocumentTool, handleGetDocument } from './tools/get-document.js'

const ALL_TOOLS = [searchDocsTool, askDocsTool, listSourcesTool, getDocumentTool]

/**
 * Create and configure the MCP Server instance.
 * Transport (stdio or SSE) is connected by the caller.
 */
export function createMcpServer(client: SdhClient): Server {
  const server = new Server(
    {
      name: 'semantic-kb',
      version: '1.0.0',
    },
    {
      capabilities: { tools: {} },
    },
  )

  // List available tools
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: ALL_TOOLS,
  }))

  // Handle tool calls
  server.setRequestHandler(CallToolRequestSchema, async request => {
    const { name, arguments: args = {} } = request.params
    const safeArgs = args as Record<string, unknown>

    try {
      switch (name) {
        case 'search_docs':
          return handleSearchDocs(safeArgs, client)

        case 'ask_docs':
          return handleAskDocs(safeArgs, client)

        case 'list_sources':
          return handleListSources(client)

        case 'get_document':
          return handleGetDocument(safeArgs, client)

        default:
          throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`)
      }
    } catch (err) {
      if (err instanceof McpError) throw err

      const message = err instanceof Error ? err.message : String(err)

      // Convert API errors to MCP errors
      if (message.includes('401') || message.includes('Unauthorized')) {
        throw new McpError(
          ErrorCode.InvalidRequest,
          'Authentication failed. Check that SDH_API_KEY is set correctly and has the "search" scope.',
        )
      }

      // Return tool errors as content so the LLM can handle them gracefully
      return {
        content: [{
          type: 'text' as const,
          text: `Error calling ${name}: ${message}`,
        }],
        isError: true,
      }
    }
  })

  return server
}
