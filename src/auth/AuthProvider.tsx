import { useEffect, useState, type ReactNode } from 'react'
import { useApi } from '../data/apiContext'
import type { Session } from '../data/types'
import { AuthContext, type AuthState } from './authContext'

function toState(session: Session | null): AuthState {
  return session ? { status: 'signedIn', session } : { status: 'signedOut' }
}

/**
 * Asks the back end once who is signed in, then listens for changes.
 * Subscribing to something outside React is exactly what effects are for.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const api = useApi()
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    api.getSession().then((session) => {
      if (active) setState(toState(session))
    })
    const unsubscribe = api.onAuthChange((session) => setState(toState(session)))
    return () => {
      active = false
      unsubscribe()
    }
  }, [api])

  return <AuthContext value={state}>{children}</AuthContext>
}
