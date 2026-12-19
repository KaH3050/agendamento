import { useApi } from './data/apiContext'
import './home.css'
import { useAsync } from './lib/useAsync'
import { useDocumentTitle } from './lib/useDocumentTitle'
import { VenueDoor } from './VenueDoor'

/**
 * The way in: pick a business. Accounts and the owner's panel are up in the
 * top bar (SiteHeader).
 */
export function HomePage() {
  useDocumentTitle(null)
  const api = useApi()
  const businesses = useAsync(() => api.listBusinesses(), [api])

  return (
    <div className="home">
      <header className="home__header">
        <h1>Onde você quer marcar?</h1>
        <p className="home__lead">
          Os horários livres aparecem na hora, sem ligar nem esperar resposta.
        </p>
        <p className="home__demo">
          Demonstração: empresas, pessoas e fotos são fictícias.
        </p>
      </header>

      {businesses.status === 'loading' && (
        <p className="doors doors--waiting">Carregando…</p>
      )}
      {businesses.status === 'error' && (
        <p className="notice" role="alert">
          Não foi possível carregar as empresas. Tente de novo.
        </p>
      )}
      {businesses.status === 'success' && (
        <ul className="doors" aria-label="Empresas">
          {businesses.data.map((business) => (
            <VenueDoor key={business.id} business={business} />
          ))}
        </ul>
      )}
    </div>
  )
}
