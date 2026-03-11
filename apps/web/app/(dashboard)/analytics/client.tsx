'use client'

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { ThumbsUp, ThumbsDown, FileText, Layers } from 'lucide-react'
import type { PlanLimits } from '@/lib/plan-limits'

interface Log {
  mode: string
  created_at: string
  feedback: string | null
}

interface QueryRow {
  query: string
  mode: string
}

interface Props {
  logs: Log[]
  topQueries: QueryRow[]
  docCount: number
  chunkCount: number
  period: string
  plan: string
  limits: PlanLimits
  todaySearches: number
  todayAsks: number
}

export function AnalyticsClient({ logs, topQueries, docCount, chunkCount, period, plan, limits, todaySearches, todayAsks }: Props) {
  // Build daily chart data for last 30 days
  const dailyMap = new Map<string, { date: string; searches: number; asks: number }>()
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000)
    const key = d.toISOString().slice(0, 10)
    dailyMap.set(key, { date: key.slice(5), searches: 0, asks: 0 })
  }
  for (const log of logs) {
    const key = log.created_at.slice(0, 10)
    const entry = dailyMap.get(key)
    if (entry) {
      if (log.mode === 'search') entry.searches++
      else entry.asks++
    }
  }
  const chartData = Array.from(dailyMap.values())

  const totalSearches = logs.filter(l => l.mode === 'search').length
  const totalAsks = logs.filter(l => l.mode === 'ask').length
  const helpful = logs.filter(l => l.feedback === 'helpful').length
  const notHelpful = logs.filter(l => l.feedback === 'not_helpful').length

  const stats = [
    { label: 'Documents indexed', value: docCount.toLocaleString(), icon: FileText },
    { label: 'Chunks indexed', value: chunkCount.toLocaleString(), icon: Layers },
    { label: 'Searches (30d)', value: totalSearches.toLocaleString(), icon: FileText },
    { label: 'AI Answers (30d)', value: totalAsks.toLocaleString(), icon: Layers },
  ]

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
        <p className="text-gray-500 text-sm mt-1">{period} • Last 30 days</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map(s => (
          <div key={s.label} className="bg-white border rounded-xl p-5">
            <div className="text-2xl font-bold text-gray-900">{s.value}</div>
            <div className="text-sm text-gray-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Chart */}
      <div className="bg-white border rounded-xl p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-4">Daily Activity</h2>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
            <XAxis dataKey="date" tick={{ fontSize: 11 }} interval={4} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="searches" name="Searches" fill="#3b82f6" radius={[2, 2, 0, 0]} />
            <Bar dataKey="asks" name="AI Answers" fill="#8b5cf6" radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Plan Usage */}
      <div className="bg-white border rounded-xl p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900">Daily API Usage</h2>
          <span className="text-xs text-gray-400 capitalize">{plan} plan</span>
        </div>
        <div className="space-y-3">
          {[
            { label: 'Searches today', used: todaySearches, limit: limits.searchPerDay },
            { label: 'AI answers today', used: todayAsks,    limit: limits.askPerDay },
            { label: 'Documents indexed', used: docCount,    limit: limits.maxDocuments },
          ].map(row => {
            const pct = row.limit >= 1e8 ? 0 : Math.min(100, Math.round((row.used / row.limit) * 100))
            const warn = pct >= 80
            return (
              <div key={row.label}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-gray-600">{row.label}</span>
                  <span className={warn ? 'text-amber-600 font-medium' : 'text-gray-400'}>
                    {row.used.toLocaleString()} / {row.limit >= 1e8 ? '∞' : row.limit.toLocaleString()}
                  </span>
                </div>
                {row.limit < 1e8 && (
                  <div className="bg-gray-100 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all ${warn ? 'bg-amber-500' : 'bg-blue-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {plan === 'free' && (
          <p className="text-xs text-gray-400 mt-3">
            <a href="/settings" className="text-blue-600 hover:underline">Upgrade your plan</a> for higher limits.
          </p>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Feedback */}
        <div className="bg-white border rounded-xl p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Feedback</h2>
          {helpful + notHelpful === 0 ? (
            <p className="text-sm text-gray-400">No feedback received yet</p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <ThumbsUp className="w-4 h-4 text-green-500" />
                <div className="flex-1 bg-gray-100 rounded-full h-2">
                  <div
                    className="bg-green-500 h-2 rounded-full"
                    style={{ width: `${Math.round((helpful / (helpful + notHelpful)) * 100)}%` }}
                  />
                </div>
                <span className="text-sm text-gray-600 w-8">{helpful}</span>
              </div>
              <div className="flex items-center gap-3">
                <ThumbsDown className="w-4 h-4 text-red-400" />
                <div className="flex-1 bg-gray-100 rounded-full h-2">
                  <div
                    className="bg-red-400 h-2 rounded-full"
                    style={{ width: `${Math.round((notHelpful / (helpful + notHelpful)) * 100)}%` }}
                  />
                </div>
                <span className="text-sm text-gray-600 w-8">{notHelpful}</span>
              </div>
            </div>
          )}
        </div>

        {/* Top queries */}
        <div className="bg-white border rounded-xl p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Recent Queries</h2>
          {!topQueries.length ? (
            <p className="text-sm text-gray-400">No queries yet</p>
          ) : (
            <div className="space-y-2">
              {topQueries.map((q, i) => (
                <div key={i} className="flex items-start gap-3 py-1.5 border-b last:border-0">
                  <span className={`text-xs px-1.5 py-0.5 rounded font-medium shrink-0 ${q.mode === 'ask' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                    {q.mode}
                  </span>
                  <span className="text-sm text-gray-600 truncate">{q.query}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
