export interface AuthUser {
  id: string
  email: string
  orgId: string
  role: 'owner' | 'admin' | 'member' | 'viewer'
}

export interface AuthSession {
  user: AuthUser
  expiresAt: Date
}
