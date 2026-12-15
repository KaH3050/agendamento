import { Link } from 'react-router'
import { useAuth } from './auth/authContext'

/** A thin bar on every page: back to the start, and the way into each account. */
export function SiteHeader() {
  const auth = useAuth()
  const role = auth.status === 'signedIn' ? auth.session.role : null

  return (
    <header className="site-header">
      <Link to="/" className="site-header__home">
        Agendamento
      </Link>
      <nav aria-label="Conta">
        {role === 'customer' && <Link to="/conta">Minha conta</Link>}
        {role === 'owner' && <Link to="/painel">Painel</Link>}
        {role === null && auth.status !== 'loading' && (
          <Link to="/conta/entrar">Entrar</Link>
        )}
      </nav>
    </header>
  )
}
