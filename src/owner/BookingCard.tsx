import { useState } from 'react'
import { useApi } from '../data/apiContext'
import type { OwnerBooking } from '../data/types'
import { formatPhone, formatPrice } from '../lib/format'
import { formatTimeIn } from '../scheduling/time'
import { RescheduleForm } from './RescheduleForm'

interface BookingCardProps {
  booking: OwnerBooking
  timeZone: string
  now: Date
  onChanged: () => void
}

type Mode = 'view' | 'confirmCancel' | 'reschedule'

/** One line of the owner's agenda, with the actions that fit its state. */
export function BookingCard({ booking, timeZone, now, onChanged }: BookingCardProps) {
  const api = useApi()
  const [mode, setMode] = useState<Mode>('view')
  const [isCancelling, setIsCancelling] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isCancelled = booking.status === 'cancelled'
  const canChange = !isCancelled && booking.start.getTime() > now.getTime()
  const start = formatTimeIn(booking.start, timeZone)
  const end = formatTimeIn(booking.end, timeZone)

  async function cancel() {
    setIsCancelling(true)
    setError(null)
    try {
      await api.cancelBookingById(booking.id)
      setMode('view')
      onChanged()
    } catch {
      setError('Não foi possível cancelar. Tente de novo.')
    } finally {
      setIsCancelling(false)
    }
  }

  return (
    <li className="entry" data-status={booking.status}>
      <div className="entry__time">
        <span>{start}</span>
        <span className="entry__end">{end}</span>
      </div>

      <div className="entry__body">
        <p className="entry__customer">
          {booking.customer.name}
          {isCancelled && <span className="tag">Cancelado</span>}
        </p>
        <p className="entry__service">
          {booking.service.name}, {formatPrice(booking.service.priceCents)}
        </p>
        <p className="entry__professional">Com {booking.professional.name}</p>
        {booking.note && (
          <p className="entry__note">
            <strong>Observação: </strong>
            {booking.note}
          </p>
        )}
        <p className="entry__contact">
          <a href={`tel:+55${booking.customer.phone}`}>
            {formatPhone(booking.customer.phone)}
          </a>
          <a href={`mailto:${booking.customer.email}`}>{booking.customer.email}</a>
        </p>

        {canChange && mode === 'view' && (
          <div className="actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setMode('reschedule')}
            >
              Remarcar
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setMode('confirmCancel')}
            >
              Cancelar
            </button>
          </div>
        )}

        {canChange && mode === 'confirmCancel' && (
          <div className="confirm">
            <p>
              Cancelar o agendamento de {booking.customer.name}? O cliente não é avisado
              automaticamente.
            </p>
            <div className="actions">
              <button
                type="button"
                className="danger-button"
                onClick={cancel}
                disabled={isCancelling}
              >
                {isCancelling ? 'Cancelando…' : 'Sim, cancelar'}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setMode('view')}
                disabled={isCancelling}
              >
                Manter
              </button>
            </div>
          </div>
        )}

        {canChange && mode === 'reschedule' && (
          <RescheduleForm
            booking={booking}
            timeZone={timeZone}
            onCancel={() => setMode('view')}
            onDone={() => {
              setMode('view')
              onChanged()
            }}
          />
        )}

        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
      </div>
    </li>
  )
}
