import { useState } from 'react'
import { useApi } from '../data/apiContext'
import type { Professional, ProfessionalInput } from '../data/types'
import { useAsync } from '../lib/useAsync'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { ProfessionalForm } from './ProfessionalForm'

/** Which form is open: none, the "add someone" form, or editing one person. */
type Editing = null | 'new' | string

/** The people who attend customers. Each has their own agenda. */
export function TeamPage() {
  useDocumentTitle('Equipe')
  const api = useApi()
  const team = useAsync(() => api.listProfessionals(), [api])
  const [editing, setEditing] = useState<Editing>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function create(input: ProfessionalInput) {
    await api.createProfessional(input)
    setEditing(null)
    setMessage(`${input.name} entrou na equipe.`)
    team.reload()
  }

  async function update(professional: Professional, input: ProfessionalInput) {
    await api.updateProfessional(professional.id, input)
    setEditing(null)
    setMessage(`${input.name} foi atualizado.`)
    team.reload()
  }

  function startEditing(next: Editing) {
    setEditing(next)
    setMessage(null)
  }

  return (
    <section className="owner-page" aria-labelledby="team-title">
      <div className="toolbar">
        <h1 id="team-title" className="toolbar__title">
          Equipe
        </h1>
        {editing === null && (
          <button
            type="button"
            className="primary-button"
            onClick={() => startEditing('new')}
          >
            Adicionar pessoa
          </button>
        )}
      </div>

      <p className="owner-page__intro">
        Cada pessoa tem a própria agenda, então duas pessoas podem atender no mesmo
        horário. Quem sai da agenda mantém o histórico; antes, remarque ou cancele os
        horários marcados com ela.
      </p>

      <p className="status-message" role="status">
        {message}
      </p>

      {editing === 'new' && (
        <ProfessionalForm onSave={create} onCancel={() => setEditing(null)} />
      )}

      {team.status === 'loading' && <p className="page-status">Carregando…</p>}
      {team.status === 'error' && (
        <p className="notice" role="alert">
          Não foi possível carregar a equipe.
        </p>
      )}
      {team.status === 'success' && (
        <ul className="service-list">
          {team.data.map((professional) =>
            editing === professional.id ? (
              <li key={professional.id}>
                <ProfessionalForm
                  professional={professional}
                  onSave={(input) => update(professional, input)}
                  onCancel={() => setEditing(null)}
                />
              </li>
            ) : (
              <li
                key={professional.id}
                className="service-row"
                data-active={professional.active}
              >
                <div>
                  <p className="service-row__name">{professional.name}</p>
                  <p className="service-row__meta">
                    {professional.active ? 'Atendendo' : 'Fora da agenda'}
                  </p>
                </div>
                <button
                  type="button"
                  className="secondary-button secondary-button--small"
                  onClick={() => startEditing(professional.id)}
                  aria-label={`Editar ${professional.name}`}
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
