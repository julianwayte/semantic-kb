'use client'

import { useState } from 'react'
import { Search, Sparkles, ThumbsUp, ThumbsDown, ChevronDown, ChevronRight } from 'lucide-react'
import { cn, categoryLabel, categoryColor } from '@/lib/utils'
import type { DocCategory, SearchResult, AskResponse } from '@/lib/types'

const CATEGORIES: DocCategory[] = ['kb_article', 'product_docs', 'sdk', 'swagger', 'best_practices']

type Mode = 'search' | 'ask'

export function SearchPlayground() {
  const [mode, setMode] = useState<Mode>('search')
  const [query, setQuery] = useState('')
  const [selectedCategories, setSelectedCategories] = useState<DocCategory[]>([])
  const [loading, setLoading] = useState(false)
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [askResult, setAskResult] = useState<AskResponse | null>(null)
  const [queryId, setQueryId] = useState<string | null>(null)
  const [feedbackSent, setFeedbackSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function toggleCategory(cat: DocCategory) {
    setSelectedCategories(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat],
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!query.trim()) return

    setLoading(true)
    setError(null)
    setSearchResults([])
    setAskResult(null)
    setQueryId(null)
    setFeedbackSent(false)

    try {
      const endpoint = mode === 'ask' ? '/api/playground/ask' : '/api/playground/search'
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: mode === 'search' ? query : undefined,
          question: mode === 'ask' ? query : undefined,
          categories: selectedCategories.length ? selectedCategories : undefined,
        }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Request failed')

      if (mode === 'search') {
        setSearchResults(data.results)
      } else {
        setAskResult(data)
      }
      setQueryId(data.query_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  async function sendFeedback(feedback: 'helpful' | 'not_helpful') {
    if (!queryId || feedbackSent) return
    await fetch('/api/playground/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query_id: queryId, feedback }),
    })
    setFeedbackSent(true)
  }

  return (
    <div className="space-y-5">
      {/* Mode toggle */}
      <div className="flex gap-2">
        {(['search', 'ask'] as Mode[]).map(m => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors',
              mode === m
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300',
            )}
          >
            {m === 'search' ? <Search className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            {m === 'search' ? 'Semantic Search' : 'Ask AI'}
          </button>
        ))}
      </div>

      {/* Category filters */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            onClick={() => toggleCategory(cat)}
            className={cn(
              'px-3 py-1 rounded-full text-xs font-medium border transition-colors',
              selectedCategories.includes(cat)
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300',
            )}
          >
            {categoryLabel(cat)}
          </button>
        ))}
        {selectedCategories.length > 0 && (
          <button
            onClick={() => setSelectedCategories([])}
            className="px-3 py-1 rounded-full text-xs text-gray-400 hover:text-gray-600"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Query input */}
      <form onSubmit={handleSubmit} className="flex gap-3">
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={mode === 'ask' ? 'Ask a question about your documentation…' : 'Search your documentation…'}
          className="flex-1 px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-5 py-3 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
        >
          {loading ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : mode === 'ask' ? (
            <Sparkles className="w-4 h-4" />
          ) : (
            <Search className="w-4 h-4" />
          )}
          {mode === 'ask' ? 'Ask' : 'Search'}
        </button>
      </form>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Search results */}
      {mode === 'search' && searchResults.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">{searchResults.length} results</p>
          {searchResults.map(r => (
            <div key={r.id} className="bg-white rounded-xl border p-5">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', categoryColor(r.category))}>
                    {categoryLabel(r.category)}
                  </span>
                  {r.section && (
                    <span className="ml-2 text-xs text-gray-400">{r.section}</span>
                  )}
                </div>
                <span className="text-xs font-mono bg-gray-100 text-gray-600 px-2 py-0.5 rounded shrink-0">
                  {(r.similarity * 100).toFixed(0)}% match
                </span>
              </div>
              <h3 className="font-medium text-gray-900 text-sm mb-1">
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="hover:text-blue-600">
                    {r.document_title}
                  </a>
                ) : r.document_title}
              </h3>
              <p className="text-sm text-gray-600 line-clamp-3">{r.content}</p>
            </div>
          ))}
          <FeedbackBar onFeedback={sendFeedback} sent={feedbackSent} />
        </div>
      )}

      {mode === 'search' && !loading && searchResults.length === 0 && query && !error && (
        <div className="text-center py-12 text-gray-400 text-sm">No results found</div>
      )}

      {/* Ask result */}
      {mode === 'ask' && askResult && (
        <AskResultView result={askResult} onFeedback={sendFeedback} feedbackSent={feedbackSent} />
      )}
    </div>
  )
}

function AskResultView({
  result,
  onFeedback,
  feedbackSent,
}: {
  result: AskResponse
  onFeedback: (f: 'helpful' | 'not_helpful') => void
  feedbackSent: boolean
}) {
  const [showCitations, setShowCitations] = useState(false)

  const confidenceStyle: Record<string, string> = {
    high: 'text-green-700 bg-green-50',
    medium: 'text-yellow-700 bg-yellow-50',
    low: 'text-red-700 bg-red-50',
  }

  return (
    <div className="bg-white rounded-xl border p-6 space-y-5">
      {/* Confidence */}
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-blue-500" />
        <span className="text-sm font-medium text-gray-700">AI Answer</span>
        <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium ml-auto', confidenceStyle[result.confidence])}>
          {result.confidence} confidence
        </span>
      </div>

      {/* Answer */}
      <p className="text-gray-800 leading-relaxed">{result.answer}</p>

      {/* Steps */}
      {result.steps.length > 0 && (
        <ol className="space-y-2 pl-4">
          {result.steps.map((step, i) => (
            <li key={i} className="text-sm text-gray-700">
              <span className="font-medium text-blue-600 mr-2">{i + 1}.</span>
              {step}
            </li>
          ))}
        </ol>
      )}

      {/* Code example */}
      {result.code_example && (
        <pre className="bg-gray-950 text-gray-100 rounded-lg p-4 text-xs overflow-x-auto">
          <code>{result.code_example}</code>
        </pre>
      )}

      {/* Related topics */}
      {result.related_topics.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-gray-400">Related:</span>
          {result.related_topics.map(topic => (
            <span key={topic} className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
              {topic}
            </span>
          ))}
        </div>
      )}

      {/* Citations */}
      {result.citations.length > 0 && (
        <div>
          <button
            onClick={() => setShowCitations(!showCitations)}
            className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-600"
          >
            {showCitations ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            {result.citations.length} source{result.citations.length !== 1 ? 's' : ''}
          </button>
          {showCitations && (
            <div className="mt-2 space-y-1.5 pl-4">
              {result.citations.map(c => (
                <div key={c.source_num} className="text-xs text-gray-500">
                  [{c.source_num}]{' '}
                  {c.url ? (
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">
                      {c.document_title}
                    </a>
                  ) : c.document_title}
                  {c.section && <span className="text-gray-400"> — {c.section}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <FeedbackBar onFeedback={onFeedback} sent={feedbackSent} />
    </div>
  )
}

function FeedbackBar({
  onFeedback,
  sent,
}: {
  onFeedback: (f: 'helpful' | 'not_helpful') => void
  sent: boolean
}) {
  if (sent) {
    return <p className="text-xs text-gray-400">Thanks for your feedback!</p>
  }
  return (
    <div className="flex items-center gap-3 pt-2 border-t">
      <span className="text-xs text-gray-400">Was this helpful?</span>
      <button onClick={() => onFeedback('helpful')} className="p-1.5 hover:bg-green-50 rounded-lg group">
        <ThumbsUp className="w-4 h-4 text-gray-300 group-hover:text-green-500" />
      </button>
      <button onClick={() => onFeedback('not_helpful')} className="p-1.5 hover:bg-red-50 rounded-lg group">
        <ThumbsDown className="w-4 h-4 text-gray-300 group-hover:text-red-500" />
      </button>
    </div>
  )
}
