import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { DocCategory } from './types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function categoryLabel(cat: DocCategory): string {
  const labels: Record<DocCategory, string> = {
    kb_article: 'KB Article',
    product_docs: 'Product Docs',
    sdk: 'SDK',
    swagger: 'API Spec',
    best_practices: 'Best Practices',
  }
  return labels[cat]
}

export function categoryColor(cat: DocCategory): string {
  const colors: Record<DocCategory, string> = {
    kb_article: 'bg-blue-100 text-blue-800',
    product_docs: 'bg-green-100 text-green-800',
    sdk: 'bg-purple-100 text-purple-800',
    swagger: 'bg-orange-100 text-orange-800',
    best_practices: 'bg-teal-100 text-teal-800',
  }
  return colors[cat]
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

// Rough token estimate: 4 chars ≈ 1 token
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}
