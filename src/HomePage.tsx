import { Link } from 'react-router'
import { useAuth } from './auth/authContext'
import { useApi } from './data/apiContext'
import { useAsync } from './lib/useAsync'
import { useDocumentTitle } from './lib/useDocumentTitle'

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
        <p className="demo-note">Demonstração com dados fictícios</p>
        <h1>Agendamento online</h1>
        <p className="home__lead">
          Escolha onde quer marcar: os horários livres aparecem na hora, sem ligar nem
          esperar resposta.
        </p>
      </header>

      <div className="home__sides">
        <section className="home__side" aria-labelledby="home-customers">
          <h2 id="home-customers" className="home__side-title">
            Para clientes
          </h2>

          {businesses.status === 'loading' && <p className="empty">Carregando…</p>}
          {businesses.status === 'error' && (
            <p className="notice" role="alert">
              Não foi possível carregar as empresas. Tente de novo.
            </p>
          )}
          {businesses.status === 'success' && (
            <ul className="venue-cards" aria-label="Empresas">
              {businesses.data.map((business) => (
                <li key={business.id} className="venue-card">
                  <div className="venue-card__media">
                    {business.coverUrl && (
                      <img
                        className="venue-card__cover"
                        src={business.coverUrl}
                        alt=""
                        width={1280}
                        height={720}
                        loading="lazy"
                        decoding="async"
                      />
                    )}
                    {business.logoUrl && (
                      <img
                        className="venue-card__logo"
                        src={business.logoUrl}
                        alt=""
                        width={56}
                        height={56}
                      />
                    )}
                  </div>
                  <div className="venue-card__body">
                    <p className="venue-card__category">{business.category}</p>
                    <h3 className="venue-card__name">{business.name}</h3>
                    {business.tagline && (
                      <p className="venue-card__tagline">{business.tagline}</p>
                    )}
                    <p className="venue-card__address">{business.address}</p>
                    {/* Its ::after covers the whole card, so a tap anywhere opens the page. */}
                    <Link
                      className="primary-button venue-card__link"
                      to={`/${business.slug}`}
                      aria-label={`Marcar horário em ${business.name}`}
                    >
                      Marcar horário
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="home__door">
            <h3>Minha conta</h3>
            <p>
              Uma conta para todas as empresas: veja seus horários, cancele quando
              precisar e agende sem redigitar seus dados.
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
            Para donos
          </h2>
          <div className="home__door">
            <h3>Painel</h3>
            <p>
              Cada empresa tem o seu painel: agenda do dia e da semana, serviços e preços,
              expediente e folgas.
            </p>
            <Link className="secondary-button" to="/painel">
              {role === 'owner' ? 'Abrir o painel' : 'Entrar no painel'}
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
