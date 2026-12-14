import { Link } from 'react-router'
import { DEMO_BUSINESS } from './data/mockApi'

export function NotFoundPage() {
  return (
    <div className="details">
      <h1>Página não encontrada</h1>
      <p>Confira o endereço digitado.</p>
      <p>
        <Link to={`/${DEMO_BUSINESS.slug}`}>Ver a página de demonstração</Link>
      </p>
    </div>
  )
}
