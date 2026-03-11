'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard, Search, FolderOpen, FileText,
  Key, BarChart2, Settings, LogOut, Database, Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const nav = [
  { href: '/',          icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/search',    icon: Search,          label: 'Search Playground' },
  { href: '/sources',   icon: FolderOpen,      label: 'Sources' },
  { href: '/documents', icon: FileText,        label: 'Documents' },
  { href: '/api-keys',  icon: Key,             label: 'API Keys' },
  { href: '/analytics', icon: BarChart2,       label: 'Analytics' },
  { href: '/team',      icon: Users,           label: 'Team' },
  { href: '/settings',  icon: Settings,        label: 'Settings' },
]

const provider = process.env.NEXT_PUBLIC_DB_PROVIDER ?? 'supabase'

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()

  async function handleSignOut() {
    if (provider === 'postgres') {
      await fetch('/api/auth/signout', { method: 'POST' })
    } else {
      const { createClient } = await import('@/lib/supabase/client')
      await createClient().auth.signOut()
    }
    router.push('/login')
    router.refresh()
  }

  return (
    <aside className="w-60 shrink-0 flex flex-col h-screen bg-gray-950 text-gray-300 border-r border-gray-800">
      <div className="flex items-center gap-2 px-5 py-5 border-b border-gray-800">
        <Database className="w-5 h-5 text-blue-400" />
        <span className="font-semibold text-white text-sm">Semantic KB</span>
      </div>

      <nav className="flex-1 py-4 px-3 space-y-0.5 overflow-y-auto">
        {nav.map(item => {
          const active = item.href === '/'
            ? pathname === '/'
            : pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
                active ? 'bg-blue-600 text-white' : 'hover:bg-gray-800 hover:text-white',
              )}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="px-3 py-4 border-t border-gray-800">
        <button
          onClick={handleSignOut}
          className="flex items-center gap-3 px-3 py-2 w-full rounded-lg text-sm hover:bg-gray-800 hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </div>
    </aside>
  )
}
