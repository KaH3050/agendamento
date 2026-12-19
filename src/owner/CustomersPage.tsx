import { useState } from 'react'
import { useApi } from '../data/apiContext'
import type { OwnerCustomer } from '../data/types'
import { formatPhone, formatPrice, formatShortDay, pluralize } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useNow } from '../lib/useNow'
import { whatsAppLink } from '../lib/whatsApp'
import { dateIn } from '../scheduling/time'
import { findCustomers } from './findCustomers'
import { useOwnerBusiness } from './ownerContext'

/** Everyone who ever booked, one line per phone number. */
export function CustomersPage() {
  useDocumentTitle('Clientes')
  const api = useApi()
  const { timeZone } = useOwnerBusiness()
  const today = dateIn(useNow(), timeZone)
  const customers = useAsync(() => api.listCustomers(), [api])
  const [query, setQuery] = useState('')

  const all = customers.status === 'success' ? customers.data : []
  const found = findCustomers(all, query)

  return (
    <section className="owner-page" aria-labelledby="customers-title">
      <div className="toolbar">
        <h1 id="customers-title" className="toolbar__title">
          Clientes
        </h1>
        {all.length > 0 && (
          <div className="field customers__search">
            <label htmlFor="customer-search" className="visually-hidden">
              Buscar por nome ou telefone
            </label>
            <input
              id="customer-search"
              type="search"
              placeholder="Nome ou telefone"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        )}
      </div>

      {customers.status === 'loading' && (
        <p className="page-status">Carregando clientes…</p>
      )}
      {customers.status === 'error' && (
        <p className="notice" role="alert">
          Não foi possível carregar os clientes. Tente de novo.
        </p>
      )}
      {customers.status === 'success' && (
        <>
          <p className="owner-page__intro" role="status">
            {all.length === 0
              ? 'Quem marcar um horário aparece aqui, com o histórico de visitas.'
              : found.length === 0
                ? `Ninguém com "${query.trim()}".`
                : pluralize(found.length, 'pessoa', 'pessoas')}
          </p>
          {found.length > 0 && (
            <CustomerTable customers={found} timeZone={timeZone} today={today} />
          )}
        </>
      )}
    </section>
  )
}

/** A table on a computer; on a phone the same cells stack into a card each. */
function CustomerTable({
  customers,
  timeZone,
  today,
}: {
  customers: OwnerCustomer[]
  timeZone: string
  today: string
}) {
  const day = (date: Date | undefined) =>
    date ? formatShortDay(dateIn(date, timeZone), today) : '–'
  return (
    <table className="customers">
      <thead>
        <tr>
          <th scope="col">Cliente</th>
          <th scope="col">Visitas</th>
          <th scope="col">Faltas</th>
          <th scope="col">Última visita</th>
          <th scope="col">Próxima</th>
          <th scope="col">Costuma fazer</th>
          <th scope="col">Já gastou</th>
          <th scope="col">
            <span className="visually-hidden">Contato</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {customers.map((customer) => (
          <tr key={customer.phone}>
            <th scope="row">
              {customer.name}
              <a href={`tel:+55${customer.phone}`}>{formatPhone(customer.phone)}</a>
            </th>
            <td data-label="Visitas">{customer.visits}</td>
            <td data-label="Faltas" data-missed={customer.missed > 0 || undefined}>
              {customer.missed}
            </td>
            <td data-label="Última visita">{day(customer.lastVisit)}</td>
            <td data-label="Próxima">{day(customer.nextVisit)}</td>
            <td data-label="Costuma fazer">{customer.favoriteService ?? '–'}</td>
            <td data-label="Já gastou">{formatPrice(customer.spentCents)}</td>
            <td className="customers__contact">
              <a
                className="secondary-button secondary-button--small"
                href={whatsAppLink(customer.phone)}
                target="_blank"
                rel="noreferrer"
                aria-label={`WhatsApp de ${customer.name}`}
              >
                WhatsApp
              </a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
