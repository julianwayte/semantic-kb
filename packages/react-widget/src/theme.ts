export interface Theme {
  // Colors
  background: string
  surface: string
  border: string
  text: string
  textMuted: string
  primary: string
  primaryText: string
  accent: string
  success: string
  warning: string
  error: string
  // Typography
  fontFamily: string
  fontSize: string
  // Shape
  borderRadius: string
  // Spacing
  spacing: string
}

export const lightTheme: Theme = {
  background: '#ffffff',
  surface: '#f9fafb',
  border: '#e5e7eb',
  text: '#111827',
  textMuted: '#6b7280',
  primary: '#4f46e5',
  primaryText: '#ffffff',
  accent: '#818cf8',
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontSize: '14px',
  borderRadius: '8px',
  spacing: '12px',
}

export const darkTheme: Theme = {
  background: '#0f172a',
  surface: '#1e293b',
  border: '#334155',
  text: '#f1f5f9',
  textMuted: '#94a3b8',
  primary: '#6366f1',
  primaryText: '#ffffff',
  accent: '#a5b4fc',
  success: '#34d399',
  warning: '#fbbf24',
  error: '#f87171',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontSize: '14px',
  borderRadius: '8px',
  spacing: '12px',
}

export type ThemePreset = 'light' | 'dark'

export function resolveTheme(theme?: ThemePreset | Partial<Theme>): Theme {
  if (!theme || theme === 'light') return lightTheme
  if (theme === 'dark') return darkTheme
  return { ...lightTheme, ...theme }
}

// CSS-in-JS style builders
export function buildContainerStyles(t: Theme): React.CSSProperties {
  return {
    fontFamily: t.fontFamily,
    fontSize: t.fontSize,
    color: t.text,
    background: t.background,
    border: `1px solid ${t.border}`,
    borderRadius: t.borderRadius,
    padding: t.spacing,
    boxSizing: 'border-box',
  }
}

export function buildInputStyles(t: Theme): React.CSSProperties {
  return {
    width: '100%',
    padding: '8px 12px',
    fontSize: t.fontSize,
    fontFamily: t.fontFamily,
    color: t.text,
    background: t.surface,
    border: `1px solid ${t.border}`,
    borderRadius: t.borderRadius,
    outline: 'none',
    boxSizing: 'border-box',
  }
}

export function buildButtonStyles(t: Theme, variant: 'primary' | 'ghost' = 'primary'): React.CSSProperties {
  if (variant === 'ghost') {
    return {
      padding: '6px 12px',
      fontSize: t.fontSize,
      fontFamily: t.fontFamily,
      color: t.textMuted,
      background: 'transparent',
      border: `1px solid ${t.border}`,
      borderRadius: t.borderRadius,
      cursor: 'pointer',
    }
  }
  return {
    padding: '8px 16px',
    fontSize: t.fontSize,
    fontFamily: t.fontFamily,
    color: t.primaryText,
    background: t.primary,
    border: 'none',
    borderRadius: t.borderRadius,
    cursor: 'pointer',
    whiteSpace: 'nowrap' as const,
  }
}

// Silence the React import for CSSProperties usage in theme.ts (no JSX here)
import type React from 'react'
