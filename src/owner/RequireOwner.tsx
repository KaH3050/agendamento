import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './authContext'

/**
 * Wraps the owner's pages. Signed out, it sends people to the login page and
 * remembers where they were going. This only hides screens: the real
 * protection is the back end refusing owner calls without a session.
 */
export function RequireOwner() {
  const auth = useAuth()
  const location = useLocation()

  if (auth.status === 'loading') return <p className="page-status">Carregando…</p>
  if (auth.status === 'signedOut') {
    return (
      <Navigate
        to="/painel/entrar"
        replace
        state={{ from: location.pathname + location.search }}
      />
    )
  }
  return <Outlet />
}
