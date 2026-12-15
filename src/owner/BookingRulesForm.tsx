import { useId, useState, type FormEvent } from 'react'
import { useApi } from '../data/apiContext'
import {
  BUFFER_OPTIONS,
  formatMinutesSpan,
  NOTICE_OPTIONS,
  type BookingRules,
} from '../scheduling/bookingRules'

/** How the owner sets the minimum notice and the free time after each booking. */
export function BookingRulesForm({ initial }: { initial: BookingRules }) {
  const api = useApi()
  const id = useId()
  const [rules, setRules] = useState(initial)
  const [message, setMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  function update(change: Partial<BookingRules>) {
    setRules((current) => ({ ...current, ...change }))
    setMessage(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSaving(true)
    try {
      await api.saveBookingRules(rules)
      setMessage('Regras salvas.')
    } catch {
      setMessage('Não foi possível salvar. Tente de novo.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <form
      className="panel-form"
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="panel-form__title">
        Regras de agendamento
      </h2>
      <p className="owner-page__intro">
        Valem para novos agendamentos dos clientes. Você ainda pode remarcar qualquer
        horário livre pelo painel.
      </p>

      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-notice`}>Antecedência mínima</label>
          <select
            id={`${id}-notice`}
            aria-describedby={`${id}-notice-hint`}
            value={rules.minNoticeMin}
            onChange={(event) => update({ minNoticeMin: Number(event.target.value) })}
          >
            {NOTICE_OPTIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0 ? 'Nenhuma' : formatMinutesSpan(minutes)}
              </option>
            ))}
          </select>
          <p id={`${id}-notice-hint`} className="field__hint">
            Quanto tempo antes o cliente ainda pode marcar.
          </p>
        </div>

        <div className="field">
          <label htmlFor={`${id}-buffer`}>Tempo livre entre atendimentos</label>
          <select
            id={`${id}-buffer`}
            aria-describedby={`${id}-buffer-hint`}
            value={rules.bufferMin}
            onChange={(event) => update({ bufferMin: Number(event.target.value) })}
          >
            {BUFFER_OPTIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0 ? 'Nenhum' : formatMinutesSpan(minutes)}
              </option>
            ))}
          </select>
          <p id={`${id}-buffer-hint`} className="field__hint">
            Minutos livres depois de cada atendimento, por exemplo para preparar a sala.
          </p>
        </div>
      </div>

      <p className="status-message" role="status">
        {message}
      </p>

      <div className="actions">
        <button type="submit" className="primary-button" disabled={isSaving}>
          {isSaving ? 'Salvando…' : 'Salvar regras'}
        </button>
      </div>
    </form>
  )
}
