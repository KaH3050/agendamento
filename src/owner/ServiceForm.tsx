import { useId, useState, type FormEvent } from 'react'
import { validateServiceInput, type ServiceErrors } from '../data/serviceInput'
import type { Service, ServiceInput } from '../data/types'
import { formatDuration } from '../lib/format'
import { formatPriceInput, parsePrice } from '../lib/money'

const DURATIONS = Array.from({ length: 16 }, (_, index) => (index + 1) * 15) // 15 min to 4 h

interface ServiceFormProps {
  /** The service being edited. Leave out to add a new one. */
  service?: Service
  onSave: (input: ServiceInput) => Promise<void>
  onCancel: () => void
}

export function ServiceForm({ service, onSave, onCancel }: ServiceFormProps) {
  const id = useId()
  const [name, setName] = useState(service?.name ?? '')
  const [durationMin, setDurationMin] = useState(service?.durationMin ?? 30)
  // The price stays as typed text until saving, so "40," can be typed on the way to "40,50".
  const [priceText, setPriceText] = useState(
    service ? formatPriceInput(service.priceCents) : '',
  )
  const [active, setActive] = useState(service?.active ?? true)
  const [errors, setErrors] = useState<ServiceErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const durations = DURATIONS.includes(durationMin)
    ? DURATIONS
    : [...DURATIONS, durationMin]

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const priceCents = parsePrice(priceText)
    const input: ServiceInput = {
      name: name.trim(),
      durationMin,
      priceCents: priceCents ?? Number.NaN,
      active,
    }
    const found = validateServiceInput(input)
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setIsSaving(true)
    setSaveError(null)
    try {
      await onSave(input)
    } catch {
      setSaveError('Não foi possível salvar o serviço. Tente de novo.')
      setIsSaving(false)
    }
  }

  const label = service ? `Editar ${service.name}` : 'Novo serviço'

  return (
    <form className="panel-form" onSubmit={handleSubmit} noValidate aria-label={label}>
      <h2 className="panel-form__title">{label}</h2>

      <div className="field">
        <label htmlFor={`${id}-name`}>Nome</label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${id}-name-error` : undefined}
        />
        {errors.name && (
          <p id={`${id}-name-error`} className="field__error">
            {errors.name}
          </p>
        )}
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-duration`}>Duração</label>
          <select
            id={`${id}-duration`}
            value={durationMin}
            onChange={(event) => setDurationMin(Number(event.target.value))}
          >
            {durations.map((minutes) => (
              <option key={minutes} value={minutes}>
                {formatDuration(minutes)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor={`${id}-price`}>Preço (R$)</label>
          <input
            id={`${id}-price`}
            inputMode="decimal"
            placeholder="40,00"
            value={priceText}
            onChange={(event) => setPriceText(event.target.value)}
            aria-invalid={errors.priceCents ? true : undefined}
            aria-describedby={errors.priceCents ? `${id}-price-error` : undefined}
          />
          {errors.priceCents && (
            <p id={`${id}-price-error`} className="field__error">
              {errors.priceCents}
            </p>
          )}
        </div>
      </div>

      <label className="checkbox">
        <input
          type="checkbox"
          checked={active}
          onChange={(event) => setActive(event.target.checked)}
        />
        Aparece na página pública
      </label>

      {saveError && (
        <p className="notice" role="alert">
          {saveError}
        </p>
      )}

      <div className="actions">
        <button type="submit" className="primary-button" disabled={isSaving}>
          {isSaving ? 'Salvando…' : 'Salvar serviço'}
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={onCancel}
          disabled={isSaving}
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}
