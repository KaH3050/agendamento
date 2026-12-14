import { useState } from 'react'
import { useApi } from '../data/apiContext'
import type { Service, ServiceInput } from '../data/types'
import { formatDuration, formatPrice } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { ServiceForm } from './ServiceForm'

/** Which form is open: none, the "new service" form, or editing one service. */
type Editing = null | 'new' | string

export function ServicesPage() {
  useDocumentTitle('Serviços')
  const api = useApi()
  const services = useAsync(() => api.listAllServices(), [api])
  const [editing, setEditing] = useState<Editing>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function create(input: ServiceInput) {
    await api.createService(input)
    setEditing(null)
    setMessage(`${input.name} foi adicionado.`)
    services.reload()
  }

  async function update(service: Service, input: ServiceInput) {
    await api.updateService(service.id, input)
    setEditing(null)
    setMessage(`${input.name} foi atualizado.`)
    services.reload()
  }

  return (
    <section className="owner-page" aria-labelledby="services-title">
      <div className="toolbar">
        <h1 id="services-title" className="toolbar__title">
          Serviços
        </h1>
        {editing === null && (
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setEditing('new')
              setMessage(null)
            }}
          >
            Adicionar serviço
          </button>
        )}
      </div>

      <p className="owner-page__intro">
        Um serviço fora da página pública some para os clientes, mas os agendamentos já
        feitos continuam valendo. Por isso não há opção de apagar.
      </p>

      <p className="status-message" role="status">
        {message}
      </p>

      {editing === 'new' && (
        <ServiceForm onSave={create} onCancel={() => setEditing(null)} />
      )}

      {services.status === 'loading' && <p className="page-status">Carregando…</p>}
      {services.status === 'error' && (
        <p className="notice" role="alert">
          Não foi possível carregar os serviços.
        </p>
      )}
      {services.status === 'success' && (
        <ul className="service-list">
          {services.data.map((service) =>
            editing === service.id ? (
              <li key={service.id}>
                <ServiceForm
                  service={service}
                  onSave={(input) => update(service, input)}
                  onCancel={() => setEditing(null)}
                />
              </li>
            ) : (
              <li key={service.id} className="service-row" data-active={service.active}>
                <div>
                  <p className="service-row__name">{service.name}</p>
                  <p className="service-row__meta">
                    {formatDuration(service.durationMin)},{' '}
                    {formatPrice(service.priceCents)}
                    {!service.active && ', fora da página pública'}
                  </p>
                </div>
                <button
                  type="button"
                  className="secondary-button secondary-button--small"
                  onClick={() => {
                    setEditing(service.id)
                    setMessage(null)
                  }}
                  aria-label={`Editar ${service.name}`}
                >
                  Editar
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  )
}
