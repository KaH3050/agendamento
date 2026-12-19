import { Link, useLocation } from 'react-router'
import { useAuth } from './auth/authContext'
import { KynexMark } from './KynexMark'
import { useCurrentSiteBrand } from './siteBrand'

/**
 * A thin bar on every page. On a business's booking page it carries that
 * business's logo and name; everywhere else, the system's own. On the right,
 * the way into each account; the home page also offers the owner's panel and
 * signing up.
 */
export function SiteHeader() {
  const auth = useAuth()
  const brand = useCurrentSiteBrand()
  const session = auth.status === 'signedIn' ? auth.session : null
  const role = session?.role ?? null
  const isHome = useLocation().pathname === '/'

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
          <span className="site-header__word">Agendamento</span>
        </Link>
      )}
      <nav aria-label="Conta">
        {isHome && role !== 'owner' && (
          <Link to="/painel" className="site-header__quiet">
            Painel do dono
          </Link>
        )}
        {isHome && role === null && auth.status !== 'loading' && (
          <Link to="/conta/criar" className="site-header__quiet">
            Criar conta
          </Link>
        )}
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
