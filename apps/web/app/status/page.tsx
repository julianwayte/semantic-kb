/**
 * /status — Public status page. No authentication required.
 */
import { CheckCircle, AlertCircle, Clock } from 'lucide-react'

interface ServiceStatus {
  name: string
  status: 'operational' | 'degraded' | 'outage'
  description: string
}

// In production these would be fetched from a monitoring service or a `status_incidents` DB table
const SERVICES: ServiceStatus[] = [
  { name: 'API (Search & Ask)',       status: 'operational', description: 'All API endpoints responding normally' },
  { name: 'Ingestion Pipeline',       status: 'operational', description: 'Document processing and embedding generation' },
  { name: 'Vector Search',            status: 'operational', description: 'Semantic search across indexed content' },
  { name: 'AI Answer Engine',         status: 'operational', description: 'Claude-powered answer synthesis' },
  { name: 'MCP Server',               status: 'operational', description: 'Model Context Protocol endpoint' },
  { name: 'GitHub Sync',              status: 'operational', description: 'Repository webhook processing' },
  { name: 'Dashboard & Web UI',       status: 'operational', description: 'Admin portal and search playground' },
]

const STATUS_META = {
  operational: { label: 'Operational',  icon: CheckCircle,  color: 'text-green-500',  badge: 'bg-green-100 text-green-700' },
  degraded:    { label: 'Degraded',     icon: AlertCircle,  color: 'text-yellow-500', badge: 'bg-yellow-100 text-yellow-700' },
  outage:      { label: 'Outage',       icon: AlertCircle,  color: 'text-red-500',    badge: 'bg-red-100 text-red-700' },
}

export default function StatusPage() {
  const allOperational = SERVICES.every(s => s.status === 'operational')
  const anyOutage = SERVICES.some(s => s.status === 'outage')

  const overallStatus = anyOutage ? 'outage' : allOperational ? 'operational' : 'degraded'
  const overall = STATUS_META[overallStatus]

  const now = new Date()

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className={`py-12 text-white ${overallStatus === 'operational' ? 'bg-green-600' : overallStatus === 'degraded' ? 'bg-yellow-500' : 'bg-red-600'}`}>
        <div className="max-w-3xl mx-auto px-6">
          <h1 className="text-2xl font-bold mb-1">Semantic KB Status</h1>
          <div className="flex items-center gap-2 text-lg font-medium">
            <overall.icon className="w-5 h-5" />
            {overallStatus === 'operational' ? 'All Systems Operational' : overallStatus === 'degraded' ? 'Partial System Degradation' : 'System Outage'}
          </div>
          <p className="text-sm opacity-80 mt-2">
            Last updated: {now.toUTCString()}
          </p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-10">
        {/* Service statuses */}
        <div className="bg-white border rounded-xl overflow-hidden mb-8">
          <div className="px-5 py-3 border-b bg-gray-50">
            <h2 className="font-semibold text-gray-800">System Components</h2>
          </div>
          <div className="divide-y">
            {SERVICES.map(service => {
              const meta = STATUS_META[service.status]
              return (
                <div key={service.name} className="flex items-center justify-between px-5 py-4">
                  <div>
                    <p className="font-medium text-gray-800 text-sm">{service.name}</p>
                    <p className="text-xs text-gray-400">{service.description}</p>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1 ${meta.badge}`}>
                    <meta.icon className="w-3 h-3" />
                    {meta.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Uptime (placeholder) */}
        <div className="bg-white border rounded-xl p-5 mb-8">
          <h2 className="font-semibold text-gray-800 mb-4">Uptime — Last 90 Days</h2>
          <div className="flex gap-0.5">
            {Array.from({ length: 90 }, (_, i) => (
              <div
                key={i}
                title={`Day ${90 - i}: 100% uptime`}
                className="flex-1 h-8 bg-green-400 rounded-sm hover:bg-green-500 transition-colors"
              />
            ))}
          </div>
          <div className="flex justify-between text-xs text-gray-400 mt-1">
            <span>90 days ago</span>
            <span className="font-medium text-green-600">100.00% uptime</span>
            <span>Today</span>
          </div>
        </div>

        {/* Incidents */}
        <div className="bg-white border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-gray-400" />
            <h2 className="font-semibold text-gray-800">Recent Incidents</h2>
          </div>
          <p className="text-sm text-gray-400 text-center py-4">No incidents reported in the last 90 days.</p>
        </div>

        <div className="mt-8 text-center">
          <a href="/" className="text-sm text-blue-600 hover:underline">← Back to dashboard</a>
          <span className="mx-3 text-gray-300">·</span>
          <a href="/api/v1/health" className="text-sm text-blue-600 hover:underline">API health endpoint</a>
        </div>
      </div>
    </div>
  )
}
