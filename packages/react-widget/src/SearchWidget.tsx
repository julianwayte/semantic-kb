import { useState, useCallback } from 'react'
import type { SdhClient, SearchResult, DocCategory } from '@semantic-kb/js'
import {
  type Theme, type ThemePreset,
  resolveTheme, buildContainerStyles, buildInputStyles, buildButtonStyles,
} from './theme.js'

export interface SearchWidgetProps {
  client: SdhClient
  placeholder?: string
  limit?: number
  categories?: DocCategory[]
  theme?: ThemePreset | Partial<Theme>
  onResultClick?: (result: SearchResult) => void
  className?: string
  style?: React.CSSProperties
}

export function SearchWidget({
  client,
  placeholder = 'Search documentation…',
  limit = 5,
  categories,
  theme: themeProp,
  onResultClick,
  className,
  style,
}: SearchWidgetProps) {
  const t = resolveTheme(themeProp)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [queryId, setQueryId] = useState<string | null>(null)

  const handleSearch = useCallback(async () => {
    const q = query.trim()
    if (!q) return
    setLoading(true)
    setError(null)
    try {
      const res = await client.search({ query: q, limit, categories })
      setResults(res.results)
      setQueryId(res.query_id)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Search failed')
    } finally {
      setLoading(false)
    }
  }, [client, query, limit, categories])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleSearch()
  }

  const handleFeedback = async (value: 'helpful' | 'not_helpful') => {
    if (!queryId) return
    try { await client.submitFeedback(queryId, value) } catch { /* ignore */ }
  }

  const similarityColor = (score: number) => {
    if (score >= 0.85) return t.success
    if (score >= 0.7) return t.warning
    return t.textMuted
  }

  return (
    <div className={className} style={{ ...buildContainerStyles(t), ...style }}>
      {/* Search bar */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: results.length ? '16px' : 0 }}>
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          style={buildInputStyles(t)}
          aria-label="Search query"
        />
        <button
          onClick={handleSearch}
          disabled={loading || !query.trim()}
          style={{
            ...buildButtonStyles(t, 'primary'),
            opacity: loading || !query.trim() ? 0.6 : 1,
          }}
        >
          {loading ? '…' : 'Search'}
        </button>
      </div>

      {/* Error */}
      {error && (
        <p style={{ color: t.error, fontSize: '13px', margin: '8px 0' }}>{error}</p>
      )}

      {/* Results */}
      {results.length > 0 && (
        <>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {results.map(r => (
              <li
                key={r.id}
                onClick={() => onResultClick?.(r)}
                style={{
                  background: t.surface,
                  border: `1px solid ${t.border}`,
                  borderRadius: t.borderRadius,
                  padding: '10px 12px',
                  cursor: onResultClick ? 'pointer' : 'default',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                  <span style={{ fontWeight: 600, color: t.text, fontSize: '13px' }}>
                    {r.document_title}
                    {r.section && (
                      <span style={{ color: t.textMuted, fontWeight: 400 }}> › {r.section}</span>
                    )}
                  </span>
                  <span style={{
                    fontSize: '11px',
                    color: similarityColor(r.similarity),
                    fontVariantNumeric: 'tabular-nums',
                    flexShrink: 0,
                    marginLeft: '8px',
                  }}>
                    {Math.round(r.similarity * 100)}%
                  </span>
                </div>
                <p style={{ margin: 0, color: t.textMuted, fontSize: '12px', lineHeight: 1.5, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
                  {r.content}
                </p>
                {r.url && (
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    style={{ fontSize: '11px', color: t.accent, marginTop: '4px', display: 'inline-block' }}
                  >
                    View source ↗
                  </a>
                )}
              </li>
            ))}
          </ul>

          {/* Feedback */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
            <span style={{ fontSize: '12px', color: t.textMuted }}>Was this helpful?</span>
            <button onClick={() => handleFeedback('helpful')} style={buildButtonStyles(t, 'ghost')} aria-label="Helpful">👍</button>
            <button onClick={() => handleFeedback('not_helpful')} style={buildButtonStyles(t, 'ghost')} aria-label="Not helpful">👎</button>
          </div>
        </>
      )}

      {/* Empty state after search */}
      {!loading && !error && results.length === 0 && queryId && (
        <p style={{ color: t.textMuted, fontSize: '13px', margin: '12px 0 0' }}>No results found for "{query}".</p>
      )}
    </div>
  )
}
