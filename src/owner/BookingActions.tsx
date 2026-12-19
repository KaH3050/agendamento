import { useState } from 'react'
import { useApi } from '../data/apiContext'
import type { Attendance, OwnerBooking } from '../data/types'
import { RescheduleForm } from './RescheduleForm'
import { bookingState } from './bookingState'

interface BookingActionsProps {
  booking: OwnerBooking
  timeZone: string
  now: Date
  /** Runs after a change was saved, to load the bookings again. */
  onChanged: () => void
}

/**
 * What the owner can do with a booking, which depends on the clock: before it
 * starts, move or cancel it; from then on, say whether the customer came.
 */
export function BookingActions({
  booking,
  timeZone,
  now,
  onChanged,
}: BookingActionsProps) {
  const api = useApi()
  const [mode, setMode] = useState<'view' | 'confirmCancel' | 'reschedule'>('view')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const state = bookingState(booking, now)
  if (state === 'cancelled') return null

  async function save(action: () => Promise<void>, message: string) {
    setIsSaving(true)
    setError(null)
    try {
      await action()
      setMode('view')
      onChanged()
    } catch {
      setError(message)
    } finally {
      setIsSaving(false)
    }
  }

  /** Pressing the chosen answer again takes it back. */
  function mark(answer: NonNullable<Attendance>) {
    // Not "disabled" while saving: that would throw the keyboard focus away.
    if (isSaving) return
    const next = booking.attendance === answer ? null : answer
    void save(
      () => api.setAttendance(booking.id, next),
      'Não foi possível salvar a presença. Tente de novo.',
    )
  }

  return (
    <>
      {state !== 'upcoming' && (
        <div
          className="actions attendance"
          role="group"
          aria-label={`Presença de ${booking.customer.name}`}
        >
          <button
            type="button"
            className="attendance__button"
            data-answer="attended"
            data-tone="ok"
            aria-pressed={booking.attendance === 'attended'}
            onClick={() => mark('attended')}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8.5 6.5 12 13 4.5" pathLength={1} />
            </svg>
            Atendido
          </button>
          <button
            type="button"
            className="attendance__button"
            data-answer="missed"
            data-tone="danger"
            aria-pressed={booking.attendance === 'missed'}
            onClick={() => mark('missed')}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" pathLength={1} />
            </svg>
            Faltou
          </button>
        </div>
      )}

      {state === 'upcoming' && mode === 'view' && (
        <div className="actions">
          <button
            type="button"
            className="secondary-button"
            data-tone="move"
            onClick={() => setMode('reschedule')}
          >
            Remarcar
          </button>
          <button
            type="button"
            className="secondary-button"
            data-tone="danger"
            onClick={() => setMode('confirmCancel')}
          >
            Cancelar
          </button>
        </div>
      )}

      {state === 'upcoming' && mode === 'confirmCancel' && (
        <div className="confirm">
          <p>
            Cancelar o agendamento de {booking.customer.name}? O cliente não é avisado
            automaticamente.
          </p>
          <div className="actions">
            <button
              type="button"
              className="danger-button"
              onClick={() =>
                void save(
                  () => api.cancelBookingById(booking.id),
                  'Não foi possível cancelar. Tente de novo.',
                )
              }
              disabled={isSaving}
            >
              {isSaving ? 'Cancelando…' : 'Sim, cancelar'}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setMode('view')}
              disabled={isSaving}
            >
              Manter
            </button>
          </div>
        </div>
      )}

      {state === 'upcoming' && mode === 'reschedule' && (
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
    </>
  )
}
