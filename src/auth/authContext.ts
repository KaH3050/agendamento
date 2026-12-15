import { createContext, useContext } from 'react'
import type { Session } from '../data/types'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; session: Session }

export const AuthContext = createContext<AuthState | null>(null)

/** Who is signed in (owner or customer), kept up to date by AuthProvider. */
export function useAuth(): AuthState {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>')
  return auth
}
