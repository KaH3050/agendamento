import { Link } from 'react-router'
import { useAuth } from './auth/authContext'
import { KynexMark } from './KynexMark'
import { useCurrentSiteBrand } from './siteBrand'

/**
 * A thin bar on every page. On a business's booking page it carries that
 * business's logo and name; everywhere else, the system's own. On the right,
 * the way into each account.
 */
export function SiteHeader() {
  const auth = useAuth()
  const brand = useCurrentSiteBrand()
  const session = auth.status === 'signedIn' ? auth.session : null
  const role = session?.role ?? null

  return (
    <header className="site-header">
      {brand ? (
        <Link to={brand.href} className="site-header__brand">
          {brand.logoUrl && (
            <img
              className="site-header__logo"
              src={brand.logoUrl}
              alt=""
              width={36}
              height={36}
            />
          )}
          <span className="site-header__name">{brand.name}</span>
        </Link>
      ) : (
        <Link to="/" className="site-header__home">
          <KynexMark className="site-header__mark" />
          Agendamento
        </Link>
      )}
      <nav aria-label="Conta">
        {role === 'customer' && (
          <Link to="/conta" className="site-header__account">
            {session?.photoUrl && (
              <img
                className="site-header__photo"
                src={session.photoUrl}
                alt=""
                width={28}
                height={28}
              />
            )}
            Minha conta
          </Link>
        )}
        {role === 'owner' && <Link to="/painel">Painel</Link>}
        {role === null && auth.status !== 'loading' && (
          <Link to="/conta/entrar">Entrar</Link>
        )}
      </nav>
    </header>
  )
}
