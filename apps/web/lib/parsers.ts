import { convert } from 'html-to-text'
import yaml from 'js-yaml'

export interface ParsedDocument {
  title: string
  text: string
  metadata: Record<string, unknown>
}

/**
 * Parse raw content into clean text based on file type.
 */
export async function parseDocument(
  content: string | Buffer,
  fileType: string,
  url?: string,
): Promise<ParsedDocument> {
  switch (fileType) {
    case 'md':
    case 'txt':
      return parsePlainText(content as string)

    case 'html':
      return parseHtml(content as string, url)

    case 'pdf':
      return parsePdf(content as Buffer)

    case 'yaml':
    case 'yml':
    case 'json':
      return parseOpenApi(content as string)

    default:
      return { title: 'Untitled', text: content.toString(), metadata: {} }
  }
}

function parsePlainText(content: string): ParsedDocument {
  const lines = content.split('\n')
  const titleLine =
    lines.find(l => l.startsWith('#'))?.replace(/^#+\s*/, '') ||
    lines.find(l => l.trim())?.trim() ||
    'Untitled'
  return {
    title: titleLine.slice(0, 200),
    text: content,
    metadata: {},
  }
}

function parseHtml(content: string, url?: string): ParsedDocument {
  const text = convert(content, {
    wordwrap: false,
    selectors: [
      { selector: 'nav', format: 'skip' },
      { selector: 'footer', format: 'skip' },
      { selector: 'header', format: 'skip' },
      { selector: 'script', format: 'skip' },
      { selector: 'style', format: 'skip' },
      { selector: 'a', options: { ignoreHref: true } },
    ],
  })

  const titleMatch = content.match(/<title[^>]*>([^<]+)<\/title>/i)
  const h1Match = content.match(/<h1[^>]*>([^<]+)<\/h1>/i)
  const title = titleMatch?.[1]?.trim() || h1Match?.[1]?.trim() || url || 'Untitled'

  return {
    title: title.slice(0, 200),
    text,
    metadata: { source_url: url },
  }
}

async function parsePdf(buffer: Buffer): Promise<ParsedDocument> {
  const pdfParse = (await import('pdf-parse')).default
  const data = await pdfParse(buffer)
  const lines = data.text.split('\n').filter((l: string) => l.trim())
  const title = lines[0]?.trim().slice(0, 200) || 'Untitled PDF'
  return {
    title,
    text: data.text,
    metadata: { pages: data.numpages, pdf_info: data.info },
  }
}

// ─── OpenAPI / Swagger parser ──────────────────────────────────────────────────

interface OpenApiSpec {
  openapi?: string
  swagger?: string
  info?: { title?: string; version?: string; description?: string }
  servers?: Array<{ url: string; description?: string }>
  host?: string        // Swagger 2.0
  basePath?: string    // Swagger 2.0
  paths?: Record<string, Record<string, unknown>>
  components?: { schemas?: Record<string, unknown> }
  definitions?: Record<string, unknown>  // Swagger 2.0
  securityDefinitions?: Record<string, unknown>
  tags?: Array<{ name: string; description?: string }>
}

interface OpenApiOperation {
  operationId?: string
  summary?: string
  description?: string
  tags?: string[]
  parameters?: Array<{
    name: string
    in: string
    required?: boolean
    description?: string
    schema?: { type?: string; format?: string; $ref?: string; enum?: string[] }
    type?: string  // Swagger 2.0 inline type
  }>
  requestBody?: {
    required?: boolean
    description?: string
    content?: Record<string, {
      schema?: { $ref?: string; type?: string; properties?: Record<string, unknown> }
    }>
  }
  responses?: Record<string, {
    description?: string
    content?: Record<string, unknown>
  }>
  security?: Array<Record<string, string[]>>
  deprecated?: boolean
}

export interface OpenApiEndpoint {
  method: string
  path: string
  operationId: string | null
  summary: string | null
  description: string | null
  tags: string[]
  parameters: Array<{ name: string; in: string; required: boolean; type: string; description: string }>
  requestBody: { description: string; required: boolean; schemaRef: string | null } | null
  responses: Array<{ code: string; description: string }>
  security: string[]
  deprecated: boolean
}

function parseOpenApi(content: string): ParsedDocument {
  let spec: OpenApiSpec
  try {
    spec = (content.trim().startsWith('{')
      ? JSON.parse(content)
      : yaml.load(content)) as OpenApiSpec
  } catch {
    return { title: 'API Spec', text: content, metadata: {} }
  }

  if (!spec || typeof spec !== 'object') {
    return { title: 'API Spec', text: content, metadata: {} }
  }

  const info = spec.info
  const title = info?.title || 'API Specification'
  const version = info?.version || ''
  const specVersion = spec.openapi || spec.swagger || 'unknown'
  const paths = spec.paths || {}

  // Server base URL
  const baseUrl = spec.servers?.[0]?.url ||
    (spec.host ? `${spec.host}${spec.basePath || ''}` : '')

  // Schema definitions for $ref resolution
  const schemas = spec.components?.schemas || spec.definitions || {}

  // Collect all endpoints as structured data
  const endpoints: OpenApiEndpoint[] = []

  for (const [path, methods] of Object.entries(paths)) {
    // path-level parameters (shared across methods)
    const pathLevelParams = (methods.parameters as OpenApiOperation['parameters']) || []

    for (const [method, rawOp] of Object.entries(methods)) {
      if (method === 'parameters') continue  // skip path-level param key
      const op = rawOp as OpenApiOperation

      // Merge path-level params with operation-level params
      const allParams = [...pathLevelParams, ...(op.parameters || [])]

      const parameters = allParams.map(p => ({
        name: String(p.name),
        in: String(p.in),
        required: Boolean(p.required),
        type: resolveParamType(p, schemas),
        description: String(p.description || ''),
      }))

      const requestBody = op.requestBody
        ? {
            description: op.requestBody.description || '',
            required: Boolean(op.requestBody.required),
            schemaRef: extractBodySchemaRef(op.requestBody),
          }
        : null

      const responses = Object.entries(op.responses || {}).map(([code, resp]) => ({
        code,
        description: String(resp.description || ''),
      }))

      const security = (op.security || []).flatMap(s => Object.keys(s))

      endpoints.push({
        method: method.toUpperCase(),
        path,
        operationId: op.operationId || null,
        summary: op.summary || null,
        description: op.description || null,
        tags: op.tags || [],
        parameters,
        requestBody,
        responses,
        security,
        deprecated: Boolean(op.deprecated),
      })
    }
  }

  // Build structured text (one section per endpoint — chunker splits on ## METHOD /path)
  const lines: string[] = []

  if (info?.description) {
    lines.push(`# ${title} ${version}\n`)
    lines.push(info.description)
    lines.push('')
  } else {
    lines.push(`# ${title} ${version}\n`)
  }

  if (baseUrl) {
    lines.push(`Base URL: ${baseUrl}\n`)
  }

  for (const ep of endpoints) {
    lines.push(`## ${ep.method} ${ep.path}`)

    if (ep.deprecated) lines.push('⚠️ Deprecated')
    if (ep.summary) lines.push(`Summary: ${ep.summary}`)
    if (ep.description) lines.push(`Description: ${ep.description}`)
    if (ep.operationId) lines.push(`Operation ID: ${ep.operationId}`)
    if (ep.tags.length) lines.push(`Tags: ${ep.tags.join(', ')}`)

    const pathParams = ep.parameters.filter(p => p.in === 'path')
    const queryParams = ep.parameters.filter(p => p.in === 'query')
    const headerParams = ep.parameters.filter(p => p.in === 'header')

    if (pathParams.length) {
      lines.push('Path Parameters:')
      for (const p of pathParams) {
        lines.push(`  - ${p.name} (required): ${p.type}${p.description ? ' — ' + p.description : ''}`)
      }
    }

    if (queryParams.length) {
      lines.push('Query Parameters:')
      for (const p of queryParams) {
        lines.push(`  - ${p.name}${p.required ? ' (required)' : ''}: ${p.type}${p.description ? ' — ' + p.description : ''}`)
      }
    }

    if (headerParams.length) {
      lines.push('Headers:')
      for (const p of headerParams) {
        lines.push(`  - ${p.name}${p.required ? ' (required)' : ''}: ${p.type}`)
      }
    }

    if (ep.requestBody) {
      const bodyLabel = ep.requestBody.required ? 'Request Body (required)' : 'Request Body'
      const bodyType = ep.requestBody.schemaRef
        ? `${ep.requestBody.schemaRef}${ep.requestBody.description ? ' — ' + ep.requestBody.description : ''}`
        : ep.requestBody.description || 'JSON object'
      lines.push(`${bodyLabel}: ${bodyType}`)

      // Expand schema properties if we can resolve the $ref
      if (ep.requestBody.schemaRef && schemas[ep.requestBody.schemaRef]) {
        const schema = schemas[ep.requestBody.schemaRef] as { properties?: Record<string, { type?: string; description?: string }> }
        if (schema.properties) {
          lines.push('  Properties:')
          for (const [propName, propDef] of Object.entries(schema.properties)) {
            lines.push(`    - ${propName}: ${propDef.type || 'any'}${propDef.description ? ' — ' + propDef.description : ''}`)
          }
        }
      }
    }

    if (ep.security.length) {
      lines.push(`Security: ${ep.security.join(', ')}`)
    }

    if (ep.responses.length) {
      lines.push('Responses:')
      for (const r of ep.responses) {
        lines.push(`  ${r.code}: ${r.description}`)
      }
    }

    lines.push('')
  }

  return {
    title,
    text: lines.join('\n'),
    metadata: {
      spec_version: specVersion,
      api_version: version,
      base_url: baseUrl,
      path_count: Object.keys(paths).length,
      operation_count: endpoints.length,
      tags: [...new Set(endpoints.flatMap(e => e.tags))],
      // Store structured endpoints for UI preview
      endpoints,
    },
  }
}

function resolveParamType(
  p: { schema?: { type?: string; format?: string; $ref?: string; enum?: string[] }; type?: string },
  _schemas: Record<string, unknown>,
): string {
  if (p.schema) {
    if (p.schema.$ref) return refName(p.schema.$ref)
    if (p.schema.enum) return `enum(${p.schema.enum.join('|')})`
    const base = p.schema.type || 'any'
    return p.schema.format ? `${base}(${p.schema.format})` : base
  }
  return p.type || 'any'
}

function extractBodySchemaRef(
  body: NonNullable<OpenApiOperation['requestBody']>,
): string | null {
  for (const mediaType of Object.values(body.content || {})) {
    if (mediaType.schema?.$ref) return refName(mediaType.schema.$ref)
    if (mediaType.schema?.type) return mediaType.schema.type
  }
  return null
}

function refName(ref: string): string {
  // "#/components/schemas/User" → "User"
  return ref.split('/').pop() || ref
}
