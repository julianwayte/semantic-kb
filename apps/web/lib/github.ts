/**
 * GitHub API client for repository sync.
 * Uses OAuth tokens (stored per org) to read file contents and manage webhooks.
 */
import { createHmac, timingSafeEqual } from 'crypto'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface GitHubFile {
  path: string
  sha: string
  size: number
}

export interface GitHubPushEvent {
  ref: string  // "refs/heads/main"
  repository: { full_name: string }
  commits: Array<{
    added: string[]
    modified: string[]
    removed: string[]
  }>
}

export interface GitHubSyncConfig {
  repo: string          // "owner/repo"
  branch: string        // "main"
  path_pattern: string  // "docs/**/*.md"
  webhook_secret: string
}

// ─── Low-level API ────────────────────────────────────────────────────────────

async function ghFetch<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`GitHub API ${path}: HTTP ${res.status} — ${body}`)
  }
  return res.json() as Promise<T>
}

// ─── Repository files ─────────────────────────────────────────────────────────

/** List all files in a repo matching a glob pattern. */
export async function listRepoFiles(
  token: string,
  repo: string,
  branch: string,
  pathPattern: string,
): Promise<GitHubFile[]> {
  const tree = await ghFetch<{
    tree: Array<{ path: string; type: string; sha: string; size: number }>
    truncated: boolean
  }>(token, `/repos/${repo}/git/trees/${branch}?recursive=1`)

  if (tree.truncated) {
    console.warn(`[github] Tree truncated for ${repo} — large repos may be incomplete`)
  }

  const regex = globToRegex(pathPattern)
  return tree.tree
    .filter(f => f.type === 'blob' && regex.test(f.path))
    .map(f => ({ path: f.path, sha: f.sha, size: f.size }))
}

/** Fetch raw text content of a file. */
export async function getFileContent(
  token: string,
  repo: string,
  path: string,
  branch: string,
): Promise<string> {
  const res = await fetch(
    `https://raw.githubusercontent.com/${repo}/${branch}/${encodeURI(path)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  if (!res.ok) throw new Error(`Could not fetch ${path}: HTTP ${res.status}`)
  return res.text()
}

/** Infer file type from extension. */
export function detectFileType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || ''
  const map: Record<string, string> = {
    md: 'md', mdx: 'md', txt: 'txt',
    html: 'html', htm: 'html',
    yaml: 'yaml', yml: 'yaml',
    json: 'json', pdf: 'pdf',
  }
  return map[ext] || 'txt'
}

// ─── OAuth ────────────────────────────────────────────────────────────────────

/** Build the GitHub OAuth authorization URL. */
export function getOAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID!,
    redirect_uri: `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/github/callback`,
    scope: 'repo',  // read access to public and private repos
    state,
  })
  return `https://github.com/login/oauth/authorize?${params}`
}

/** Exchange an OAuth code for an access token. */
export async function exchangeCodeForToken(code: string): Promise<string> {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
    }),
  })
  const data = await res.json() as { access_token?: string; error?: string; error_description?: string }
  if (!data.access_token) {
    throw new Error(data.error_description || data.error || 'GitHub did not return an access token')
  }
  return data.access_token
}

/** Get the authenticated GitHub user's login and ID. */
export async function getGitHubUser(token: string): Promise<{ login: string; id: number }> {
  return ghFetch<{ login: string; id: number }>(token, '/user')
}

// ─── Webhook ──────────────────────────────────────────────────────────────────

/**
 * Verify a GitHub webhook payload signature.
 * GitHub sends: X-Hub-Signature-256: sha256=<hex>
 */
export function verifyWebhookSignature(
  secret: string,
  payload: string,
  signatureHeader: string,
): boolean {
  try {
    const sig = signatureHeader.startsWith('sha256=')
      ? signatureHeader.slice(7)
      : signatureHeader
    const digest = createHmac('sha256', secret).update(payload).digest('hex')
    const a = Buffer.from(digest, 'hex')
    const b = Buffer.from(sig, 'hex')
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

/** Extract the branch name from a GitHub ref string ("refs/heads/main" → "main"). */
export function refToBranch(ref: string): string {
  return ref.replace(/^refs\/heads\//, '')
}

/** Get all changed file paths from a push event (added + modified only). */
export function changedFiles(event: GitHubPushEvent): string[] {
  const paths = new Set<string>()
  for (const commit of event.commits) {
    for (const f of [...commit.added, ...commit.modified]) paths.add(f)
  }
  return [...paths]
}

// ─── Glob matching ────────────────────────────────────────────────────────────

/**
 * Convert a glob pattern to a RegExp.
 * Supports: * (non-slash wildcard), ** (any path), ? (single non-slash char)
 *
 * Examples:
 *   "docs/**\/*.md"  → matches "docs/guide/intro.md"
 *   "*.yaml"         → matches "openapi.yaml" but not "src/api.yaml"
 */
export function globToRegex(pattern: string): RegExp {
  let regex = ''
  let i = 0
  while (i < pattern.length) {
    const ch = pattern[i]
    if (ch === '*' && pattern[i + 1] === '*') {
      regex += '.*'
      i += 2
      if (pattern[i] === '/') i++  // consume trailing slash: "**/"
    } else if (ch === '*') {
      regex += '[^/]*'
      i++
    } else if (ch === '?') {
      regex += '[^/]'
      i++
    } else if ('.+^${}()|[]\\'.includes(ch)) {
      regex += '\\' + ch
      i++
    } else {
      regex += ch
      i++
    }
  }
  return new RegExp(`^${regex}$`)
}
