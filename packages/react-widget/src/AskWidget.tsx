import { useState, useCallback } from 'react'
import type { SdhClient, AskResponse, DocCategory } from '@semantic-kb/js'
import {
  type Theme, type ThemePreset,
  resolveTheme, buildContainerStyles, buildInputStyles, buildButtonStyles,
} from './theme.js'

export interface AskWidgetProps {
  client: SdhClient
  placeholder?: string
  categories?: DocCategory[]
  theme?: ThemePreset | Partial<Theme>
  className?: string
  style?: React.CSSProperties
}

const CONFIDENCE_STYLES: Record<string, { color: string; label: string }> = {
  high:   { color: '#10b981', label: 'High confidence' },
  medium: { color: '#f59e0b', label: 'Medium confidence' },
  low:    { color: '#ef4444', label: 'Low confidence' },
}

export function AskWidget({
  client,
  placeholder = 'Ask a question about the docs…',
  categories,
  theme: themeProp,
  className,
  style,
}: AskWidgetProps) {
  const t = resolveTheme(themeProp)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<AskResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedbackSent, setFeedbackSent] = useState(false)

  const handleAsk = useCallback(async () => {
    const q = question.trim()
    if (!q) return
    setLoading(true)
    setError(null)
    setAnswer(null)
    setFeedbackSent(false)
    try {
      const res = await client.ask({ question: q, categories })
      setAnswer(res)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ask failed')
    } finally {
      setLoading(false)
    }
  }, [client, question, categories])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleAsk()
  }

  const handleFeedback = async (value: 'helpful' | 'not_helpful') => {
    if (!answer || feedbackSent) return
    try {
      await client.submitFeedback(answer.query_id, value)
      setFeedbackSent(true)
    } catch { /* ignore */ }
  }

  const conf = answer ? CONFIDENCE_STYLES[answer.confidence] : null

  return (
    <div className={className} style={{ ...buildContainerStyles(t), ...style }}>
      {/* Question input */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <textarea
          value={question}
          onChange={e => setQuestion(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={3}
          style={{
            ...buildInputStyles(t),
            resize: 'vertical',
            lineHeight: 1.5,
          }}
          aria-label="Question"
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={handleAsk}
            disabled={loading || !question.trim()}
            style={{
              ...buildButtonStyles(t, 'primary'),
              opacity: loading || !question.trim() ? 0.6 : 1,
            }}
          >
            {loading ? 'Thinking…' : 'Ask  ⌘↵'}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <p style={{ color: t.error, fontSize: '13px', margin: '12px 0 0' }}>{error}</p>
      )}

      {/* Answer */}
      {answer && (
        <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Confidence badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{
              display: 'inline-block',
              width: '8px', height: '8px',
              borderRadius: '50%',
              background: conf!.color,
            }} />
            <span style={{ fontSize: '12px', color: t.textMuted }}>{conf!.label}</span>
          </div>

          {/* Main answer */}
          <div>
            <p style={{ margin: 0, color: t.text, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{answer.answer}</p>
          </div>

          {/* Steps */}
          {answer.steps.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: t.textMuted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Steps</h4>
              <ol style={{ margin: 0, paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {answer.steps.map((step, i) => (
                  <li key={i} style={{ color: t.text, lineHeight: 1.6, fontSize: '14px' }}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          {/* Code example */}
          {answer.code_example && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: t.textMuted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Example</h4>
              <pre style={{
                margin: 0,
                padding: '12px',
                background: t.surface,
                border: `1px solid ${t.border}`,
                borderRadius: t.borderRadius,
                fontSize: '12px',
                fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                color: t.text,
                overflowX: 'auto',
                whiteSpace: 'pre',
              }}>
                <code>{answer.code_example}</code>
              </pre>
            </div>
          )}

          {/* Citations */}
          {answer.citations.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: t.textMuted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Sources</h4>
              <ol style={{ margin: 0, paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {answer.citations.map(c => (
                  <li key={c.source_num} style={{ fontSize: '12px', color: t.textMuted }}>
                    {c.url ? (
                      <a href={c.url} target="_blank" rel="noopener noreferrer" style={{ color: t.accent }}>
                        {c.document_title}{c.section ? ` › ${c.section}` : ''}
                      </a>
                    ) : (
                      <span>{c.document_title}{c.section ? ` › ${c.section}` : ''}</span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Related topics */}
          {answer.related_topics.length > 0 && (
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px', color: t.textMuted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Related Topics</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {answer.related_topics.map(topic => (
                  <button
                    key={topic}
                    onClick={() => { setQuestion(topic); }}
                    style={{
                      padding: '3px 10px',
                      fontSize: '12px',
                      color: t.accent,
                      background: 'transparent',
                      border: `1px solid ${t.border}`,
                      borderRadius: '999px',
                      cursor: 'pointer',
                      fontFamily: t.fontFamily,
                    }}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Feedback */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '4px', borderTop: `1px solid ${t.border}` }}>
            {feedbackSent ? (
              <span style={{ fontSize: '12px', color: t.success }}>Thanks for your feedback!</span>
            ) : (
              <>
                <span style={{ fontSize: '12px', color: t.textMuted }}>Was this helpful?</span>
                <button onClick={() => handleFeedback('helpful')} style={buildButtonStyles(t, 'ghost')} aria-label="Helpful">👍</button>
                <button onClick={() => handleFeedback('not_helpful')} style={buildButtonStyles(t, 'ghost')} aria-label="Not helpful">👎</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
