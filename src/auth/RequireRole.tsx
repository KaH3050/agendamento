import { Navigate, Outlet, useLocation } from 'react-router'
import type { Role } from '../data/types'
import { useAuth } from './authContext'
import { LOGIN_PATH_OF } from './redirect'

/**
 * Wraps the pages of one kind of account. Signed out, or signed in with the
 * other kind, it sends people to the right login page and remembers where
 * they were going. This only hides screens: the real protection is the back
 * end refusing the calls (Row Level Security in Supabase).
 */
export function RequireRole({ role }: { role: Role }) {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') return <p className="page-status">Carregando…</p>
  if (auth.status === 'signedIn' && auth.session.role === role) return <Outlet />
  return (
    <Navigate
      to={LOGIN_PATH_OF[role]}
      replace
      state={{ from: location.pathname + location.search }}
    />
  )
}
