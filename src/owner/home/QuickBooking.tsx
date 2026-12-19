import { useId, useState, type FormEvent } from 'react'
import { validateContact, type CustomerErrors } from '../../booking/customer'
import { useApi } from '../../data/apiContext'
import { SlotUnavailableError, type Service } from '../../data/types'
import { formatDuration, formatPrice } from '../../lib/format'

interface QuickBookingProps {
  professionalId: string
  start: Date
  services: Service[]
  /** Whether a service fits between this time and the next booking or closing. */
  fits: (service: Service) => boolean
  onBooked: (id: string) => void
  /** Someone else took the time: load the day again. */
  onTaken: () => void
}

/** Books a free time for someone on the phone or at the counter. */
export function QuickBooking({
  professionalId,
  start,
  services,
  fits,
  onBooked,
  onTaken,
}: QuickBookingProps) {
  const api = useApi()
  const id = useId()
  const [serviceId, setServiceId] = useState(() => services.find(fits)?.id ?? '')
  const [customer, setCustomer] = useState({ name: '', phone: '', email: '' })
  const [errors, setErrors] = useState<CustomerErrors>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found = validateContact(customer)
    setErrors(found)
    setProblem(null)
    const firstWrong = (['name', 'phone', 'email'] as const).find((key) => found[key])
    if (firstWrong) {
      document.getElementById(`${id}-${firstWrong}`)?.focus()
      return
    }
    setIsSaving(true)
    try {
      onBooked(
        await api.createOwnerBooking({ serviceId, professionalId, start, customer }),
      )
    } catch (caught) {
      const isTaken = caught instanceof SlotUnavailableError
      setProblem(
        isTaken
          ? 'Esse horário acabou de ser ocupado. Escolha outro na linha do dia.'
          : 'Não foi possível marcar. Tente de novo.',
      )
      setIsSaving(false)
      if (isTaken) onTaken()
    }
  }

  const field = (
    key: 'name' | 'phone' | 'email',
    label: string,
    type: string,
    inputMode?: 'tel' | 'email',
  ) => (
    <div className="field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input
        id={`${id}-${key}`}
        type={type}
        inputMode={inputMode}
        // The owner types someone else's details: the browser should not
        // offer the owner's own.
        autoComplete="off"
        maxLength={key === 'name' ? 80 : 254}
        value={customer[key]}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `${id}-${key}-error` : undefined}
        onChange={(event) => setCustomer({ ...customer, [key]: event.target.value })}
      />
      {errors[key] && (
        <p className="field__error" id={`${id}-${key}-error`}>
          {errors[key]}
        </p>
      )}
    </div>
  )

  if (serviceId === '') {
    return <p className="empty">Nenhum serviço cabe neste horário.</p>
  }

  return (
    <form className="quick-booking" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor={`${id}-service`}>Serviço</label>
        <select
          id={`${id}-service`}
          value={serviceId}
          onChange={(event) => setServiceId(event.target.value)}
        >
          {services.map((service) => (
            <option key={service.id} value={service.id} disabled={!fits(service)}>
              {service.name}, {formatDuration(service.durationMin)},{' '}
              {formatPrice(service.priceCents)}
              {fits(service) ? '' : ' (não cabe)'}
            </option>
          ))}
        </select>
      </div>
      {field('name', 'Nome do cliente', 'text')}
      {field('phone', 'Telefone', 'tel', 'tel')}
      {field('email', 'E-mail (opcional)', 'email', 'email')}
      {problem && (
        <p className="notice" role="alert">
          {problem}
        </p>
      )}
      <button type="submit" className="primary-button" disabled={isSaving}>
        {isSaving ? 'Marcando…' : 'Marcar horário'}
      </button>
    </form>
  )
}
