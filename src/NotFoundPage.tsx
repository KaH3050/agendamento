import { Link } from 'react-router'
import { useDocumentTitle } from './lib/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Página não encontrada')
  return (
    <div className="details">
      <h1>Página não encontrada</h1>
      <p>Confira o endereço digitado.</p>
      <p>
        <Link to="/">Ver as empresas</Link>
      </p>
    </div>
  )
}
