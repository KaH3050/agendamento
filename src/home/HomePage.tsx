import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router'
import { useApi } from '../data/apiContext'
import { pluralize } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { ForBusinesses } from './ForBusinesses'
import './home.css'
import { VenueDoor } from './VenueDoor'
import { listCategories, searchVenues } from './venueSearch'

/**
 * The way in: find a business by name, service or category. Accounts and the
 * owner's panel are up in the top bar (SiteHeader).
 */
export function HomePage() {
  useDocumentTitle(null)
  const api = useApi()
  const page = useAsync(async () => {
    const [businesses, services] = await Promise.all([
      api.listBusinesses(),
      // Without it the search still finds businesses by name and category.
      api.listAllActiveServices().catch(() => []),
    ])
    return { businesses, services }
  }, [api])

  const { query, setQuery, category, setCategory } = useSearchState()
  const inputRef = useRef<HTMLInputElement>(null)

  const data = page.status === 'success' ? page.data : null
  const categories = data ? listCategories(data.businesses) : []
  const results = data
    ? searchVenues(data.businesses, data.services, { query, category })
    : []
  const isFiltering = query.trim() !== '' || category !== null

  function clear() {
    setQuery('')
    setCategory(null)
    inputRef.current?.focus()
  }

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

      <form
        className="finder"
        role="search"
        // Results follow the typing; Enter only puts the phone's keyboard away.
        onSubmit={(event) => {
          event.preventDefault()
          inputRef.current?.blur()
        }}
      >
        <div className="finder__field">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5 21 21" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Pesquise serviços ou empresas"
            placeholder="Pesquise serviços ou empresas"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {categories.length > 1 && (
          <div className="finder__categories" role="group" aria-label="Categorias">
            {[null, ...categories].map((option) => (
              <button
                key={option ?? ''}
                type="button"
                aria-pressed={category === option}
                onClick={() => setCategory(option)}
              >
                {option ?? 'Todas'}
              </button>
            ))}
          </div>
        )}
      </form>

      {/* Always on the page, so screen readers hear it change. */}
      <p className="finder__count" role="status">
        {data &&
          isFiltering &&
          results.length > 0 &&
          pluralize(results.length, 'empresa encontrada', 'empresas encontradas')}
      </p>

      {page.status === 'loading' && <p className="doors doors--waiting">Carregando…</p>}
      {page.status === 'error' && (
        <p className="notice" role="alert">
          Não foi possível carregar as empresas. Tente de novo.
        </p>
      )}
      {data && results.length > 0 && (
        <ul className="doors" aria-label="Empresas">
          {results.map(({ business, service }) => (
            <VenueDoor key={business.id} business={business} service={service} />
          ))}
        </ul>
      )}
      {data && results.length === 0 && (
        <div className="finder__empty" role="status">
          <p>
            {isFiltering
              ? 'Nenhuma empresa com essa busca. Tente outro serviço ou outra categoria.'
              : 'Nenhuma empresa por aqui ainda.'}
          </p>
          {isFiltering && (
            <button type="button" className="secondary-button" onClick={clear}>
              Limpar busca
            </button>
          )}
        </div>
      )}

      <ForBusinesses />
    </div>
  )
}

/**
 * What is being searched, copied to the address (?q=corte&categoria=Barbearia)
 * so that going back from a business, or sharing the link, keeps it.
 */
function useSearchState() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigation = useNavigationType()
  // The typing lives in state: the address updates a moment later, which would
  // make the field lose letters if it read from there.
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [category, setCategory] = useState(params.get('categoria'))

  useEffect(() => {
    const next = new URLSearchParams()
    if (query.trim()) next.set('q', query.trim())
    if (category) next.set('categoria', category)
    // "replace": typing must not fill the browser's history.
    setParams(next, { replace: true, state: null })
    // setParams changes with every address, so it stays out of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, category])

  // A click on the logo goes to a clean "/": start over. Done while rendering,
  // which React allows for a component's own state, so no old result flashes.
  const [visit, setVisit] = useState(location.key)
  if (location.key !== visit) {
    setVisit(location.key)
    if (navigation === 'PUSH' && location.search === '') {
      setQuery('')
      setCategory(null)
    }
  }

  return { query, setQuery, category, setCategory }
}
