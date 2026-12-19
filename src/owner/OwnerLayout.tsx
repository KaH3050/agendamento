import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useApi } from '../data/apiContext'
import type { Business } from '../data/types'
import { useAsync } from '../lib/useAsync'
import { useSiteBrand } from '../siteBrand'
import { useBusinessTheme } from '../useBusinessTheme'
import { PanelIcon, type PanelIconName } from './PanelIcon'

const PAGES: { to: string; label: string; icon: PanelIconName }[] = [
  { to: '/painel', label: 'Início', icon: 'home' },
  { to: '/painel/agenda', label: 'Agenda', icon: 'agenda' },
  { to: '/painel/clientes', label: 'Clientes', icon: 'people' },
  { to: '/painel/servicos', label: 'Serviços', icon: 'services' },
  { to: '/painel/equipe', label: 'Equipe', icon: 'team' },
  { to: '/painel/horarios', label: 'Horários', icon: 'hours' },
]

/** Loads the signed-in owner's business, then opens the panel around it. */
export function OwnerLayout() {
  const api = useApi()
  const business = useAsync(() => api.getMyBusiness(), [api])

  if (business.status === 'loading') return <p className="page-status">Carregando…</p>
  if (business.status === 'error') {
    return (
      <p className="page-status">Não foi possível carregar o painel. Tente de novo.</p>
    )
  }
  return <OwnerFrame business={business.data} />
}

/**
 * The frame around every page of the panel, in the business's own colours: a
 * menu on the left, or at the thumb's reach at the bottom on a phone.
 */
function OwnerFrame({ business }: { business: Business }) {
  const api = useApi()
  const [signOutError, setSignOutError] = useState<string | null>(null)
  useBusinessTheme(business.theme)
  useSiteBrand({ name: business.name, logoUrl: business.logoUrl, href: '/painel' })

  async function signOut() {
    setSignOutError(null)
    try {
      // On success AuthProvider hears about it and RequireRole leaves the panel.
      await api.signOut()
    } catch {
      setSignOutError('Não foi possível sair. Tente de novo.')
    }
  }

  return (
    <div className="owner">
      <nav className="owner__nav" aria-label="Painel">
        {PAGES.map(({ to, label, icon }) => (
          // "end": Início is only the current page at /painel itself.
          <NavLink key={to} to={to} end={to === '/painel'}>
            <PanelIcon name={icon} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="owner__links">
        <p className="owner__demo">Demonstração, com dados fictícios</p>
        <Link to={`/${business.slug}`}>Ver página pública</Link>
        <button type="button" className="link-button" onClick={signOut}>
          Sair
        </button>
        {signOutError && (
          <p className="notice" role="alert">
            {signOutError}
          </p>
        )}
      </div>

      <div className="owner__main">
        {/* Child pages read the business with useOwnerBusiness(). */}
        <Outlet context={business} />
      </div>
    </div>
  )
}
