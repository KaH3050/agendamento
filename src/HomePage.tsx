import { Link } from 'react-router'
import { useAuth } from './auth/authContext'
import { DEFAULT_BUSINESS_SLUG } from './config'
import { useApi } from './data/apiContext'
import { useAsync } from './lib/useAsync'
import { useDocumentTitle } from './lib/useDocumentTitle'

/**
 * The way in. Customers and the owner want different things, so the page
 * splits into two sides instead of mixing both in one menu.
 */
export function HomePage() {
  const api = useApi()
  const auth = useAuth()
  const business = useAsync(() => api.getBusinessBySlug(DEFAULT_BUSINESS_SLUG), [api])
  const name = business.status === 'success' && business.data ? business.data.name : null
  useDocumentTitle(name)

  const role = auth.status === 'signedIn' ? auth.session.role : null
  const bookingPath = `/${DEFAULT_BUSINESS_SLUG}`

  return (
    <div className="home">
      <header className="home__header">
        <p className="demo-note">Demonstração com dados fictícios</p>
        <h1>{name ?? 'Agendamento online'}</h1>
        <p className="home__lead">Escolha por onde quer entrar.</p>
      </header>

      <div className="home__sides">
        <section className="home__side" aria-labelledby="home-customers">
          <h2 id="home-customers" className="home__side-title">
            Para clientes
          </h2>

          <div className="home__door">
            <h3>Marcar horário</h3>
            <p>Escolha o serviço, o dia e o horário. Não precisa de conta.</p>
            <Link className="primary-button" to={bookingPath}>
              Marcar horário
            </Link>
          </div>

          <div className="home__door">
            <h3>Minha conta</h3>
            <p>
              Veja seus horários, cancele quando precisar e agende sem redigitar seus
              dados.
            </p>
            {role === 'customer' ? (
              <Link className="secondary-button" to="/conta">
                Abrir minha conta
              </Link>
            ) : (
              <div className="home__door-actions">
                <Link className="secondary-button" to="/conta/entrar">
                  Entrar
                </Link>
                <Link to="/conta/criar">Criar conta</Link>
              </div>
            )}
          </div>
        </section>

        <section className="home__side home__side--owner" aria-labelledby="home-owner">
          <h2 id="home-owner" className="home__side-title">
            Para o dono
          </h2>
          <div className="home__door">
            <h3>Painel</h3>
            <p>Agenda do dia e da semana, serviços e preços, expediente e folgas.</p>
            <Link className="secondary-button" to="/painel">
              {role === 'owner' ? 'Abrir o painel' : 'Entrar no painel'}
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
