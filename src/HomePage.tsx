import { Link } from 'react-router'
import { useAuth } from './auth/authContext'
import { useApi } from './data/apiContext'
import './home.css'
import { useAsync } from './lib/useAsync'
import { useDocumentTitle } from './lib/useDocumentTitle'
import { VenueDoor } from './VenueDoor'

/**
 * The way in. Customers pick a business (or open their account); owners go
 * to their panel. The two sides never mix in one menu.
 */
export function HomePage() {
  useDocumentTitle(null)
  const api = useApi()
  const auth = useAuth()
  const businesses = useAsync(() => api.listBusinesses(), [api])
  const role = auth.status === 'signedIn' ? auth.session.role : null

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

      <section aria-labelledby="home-customers">
        <h2 id="home-customers" className="visually-hidden">
          Para clientes
        </h2>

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

        <div className="home__row">
          <h3>Minha conta</h3>
          <p>
            Uma conta para todas as empresas: veja seus horários, cancele quando precisar
            e agende sem redigitar seus dados.
          </p>
          <div className="home__row-actions">
            {role === 'customer' ? (
              <Link className="secondary-button" to="/conta">
                Abrir minha conta
              </Link>
            ) : (
              <>
                <Link className="secondary-button" to="/conta/entrar">
                  Entrar
                </Link>
                <Link to="/conta/criar">Criar conta</Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="home-owner">
        <h2 id="home-owner" className="visually-hidden">
          Para donos
        </h2>
        <div className="home__row">
          <h3>Painel do dono</h3>
          <p>
            Cada empresa tem o seu: agenda do dia e da semana, serviços e preços, equipe,
            expediente e folgas.
          </p>
          <div className="home__row-actions">
            <Link className="secondary-button" to="/painel">
              {role === 'owner' ? 'Abrir o painel' : 'Entrar no painel'}
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
