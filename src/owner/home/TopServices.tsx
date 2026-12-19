import type { CSSProperties } from 'react'
import { formatPrice } from '../../lib/format'
import type { ServiceSales } from './metrics'

/** Bars with the numbers written out, so they read as a list too. */
export function TopServices({ services }: { services: ServiceSales[] }) {
  if (services.length === 0) {
    return <p className="empty">Nenhum serviço marcado neste mês ainda.</p>
  }
  const most = services[0].count
  return (
    <ol className="top-services">
      {services.slice(0, 5).map((service) => (
        <li key={service.id} style={{ '--share': service.count / most } as CSSProperties}>
          <span className="top-services__name">{service.name}</span>
          <span className="top-services__numbers">
            <strong>{service.count}</strong> {formatPrice(service.cents)}
          </span>
          <span className="top-services__bar" aria-hidden="true" />
        </li>
      ))}
    </ol>
  )
}
