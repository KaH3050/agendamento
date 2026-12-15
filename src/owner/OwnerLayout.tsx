import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useApi } from '../data/apiContext'
import { useAsync } from '../lib/useAsync'

/** The frame around every owner page: business name, navigation and sign-out. */
export function OwnerLayout() {
  const api = useApi()
  const business = useAsync(() => api.getMyBusiness(), [api])
  const [signOutError, setSignOutError] = useState<string | null>(null)

  async function signOut() {
    setSignOutError(null)
    try {
      // On success AuthProvider hears about it and RequireRole leaves the panel.
      await api.signOut()
    } catch {
      setSignOutError('Não foi possível sair. Tente de novo.')
    }
  }

  if (business.status === 'loading') return <p className="page-status">Carregando…</p>
  if (business.status === 'error') {
    return (
      <p className="page-status">Não foi possível carregar o painel. Tente de novo.</p>
    )
  }

  return (
    <div className="owner">
      <header className="owner__header">
        <div className="owner__title">
          <p className="demo-note">Painel de demonstração</p>
          <p className="owner__business">{business.data.name}</p>
        </div>
        <div className="owner__links">
          <Link to={`/${business.data.slug}`}>Ver página pública</Link>
          <button type="button" className="link-button" onClick={signOut}>
            Sair
          </button>
        </div>
      </header>

      {signOutError && (
        <p className="notice" role="alert">
          {signOutError}
        </p>
      )}

      <nav className="owner__nav" aria-label="Painel">
        <NavLink to="/painel" end>
          Agenda
        </NavLink>
        <NavLink to="/painel/servicos">Serviços</NavLink>
        <NavLink to="/painel/equipe">Equipe</NavLink>
        <NavLink to="/painel/horarios">Horários</NavLink>
      </nav>

      {/* Child pages read the business with useOwnerBusiness(). */}
      <Outlet context={business.data} />
    </div>
  )
}
