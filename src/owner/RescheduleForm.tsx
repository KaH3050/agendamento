import { useId, useMemo, useState } from 'react'
import { SlotPicker } from '../booking/SlotPicker'
import { useApi } from '../data/apiContext'
import { SlotUnavailableError, type OwnerBooking } from '../data/types'
import { formatLongDate } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useNow } from '../lib/useNow'
import { getTeamSlots } from '../scheduling/team'
import { addDays, dateIn, isDateString, zonedTimeToUtc } from '../scheduling/time'

interface RescheduleFormProps {
  booking: OwnerBooking
  timeZone: string
  onDone: () => void
  onCancel: () => void
}

/** Picks a new free time for an existing booking, using the same rules as the public page. */
export function RescheduleForm({
  booking,
  timeZone,
  onDone,
  onCancel,
}: RescheduleFormProps) {
  const api = useApi()
  const now = useNow()
  const id = useId()
  const today = dateIn(now, timeZone)

  const [date, setDate] = useState(() => dateIn(booking.start, timeZone))
  const [slotStart, setSlotStart] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const data = useAsync(async () => {
    const [schedule, dayBookings] = await Promise.all([
      api.getOwnerSchedule(),
      api.listBookings(
        zonedTimeToUtc(date, 0, timeZone),
        zonedTimeToUtc(addDays(date, 1), 0, timeZone),
      ),
    ])
    return { schedule, dayBookings }
  }, [api, date, timeZone])

  const loaded = data.status === 'success' ? data.data : null
  const slots = useMemo(() => {
    if (!loaded) return []
    // Only this professional's agenda: the booking stays with them.
    return getTeamSlots({
      date,
      timeZone,
      serviceDurationMin: booking.service.durationMin,
      workingHours: loaded.schedule.workingHours,
      blockedDates: loaded.schedule.blockedDates.map((b) => b.date),
      // The owner may move a booking at short notice, but the gap after each
      // booking still applies.
      bufferMin: loaded.schedule.rules.bufferMin,
      // The booking being moved does not block its own new time.
      bookings: loaded.dayBookings
        .filter((b) => b.id !== booking.id)
        .map((b) => ({ ...b, professionalId: b.professional.id })),
      professionalIds: [booking.professional.id],
      now,
    }).filter((slot) => slot.start.getTime() !== booking.start.getTime())
  }, [loaded, date, timeZone, booking, now])

  async function save() {
    if (slotStart === null) {
      setError('Escolha um novo horário.')
      return
    }
    setIsSaving(true)
    setError(null)
    try {
      await api.rescheduleBooking(booking.id, new Date(slotStart))
      onDone()
    } catch (caught) {
      setError(
        caught instanceof SlotUnavailableError
          ? 'Esse horário não está mais disponível. Escolha outro.'
          : 'Não foi possível remarcar. Tente de novo.',
      )
      setSlotStart(null)
      data.reload()
      setIsSaving(false)
    }
  }

  return (
    <div className="reschedule">
      <div className="field">
        <label htmlFor={`${id}-date`}>Novo dia</label>
        <input
          id={`${id}-date`}
          type="date"
          min={today}
          value={date}
          onChange={(event) => {
            // An empty or half-typed date is ignored until it is a real date.
            if (isDateString(event.target.value)) {
              setDate(event.target.value)
              setSlotStart(null)
            }
          }}
        />
      </div>

      {data.status === 'loading' && <p className="empty">Carregando horários…</p>}
      {data.status === 'error' && (
        <p className="empty">Não foi possível carregar os horários.</p>
      )}
      {data.status === 'success' && (
        <SlotPicker
          name={`${id}-slot`}
          slots={slots}
          dateLabel={formatLongDate(date)}
          selectedStart={slotStart}
          onSelect={setSlotStart}
        />
      )}

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      <div className="actions">
        <button
          type="button"
          className="primary-button"
          onClick={save}
          disabled={isSaving}
        >
          {isSaving ? 'Salvando…' : 'Salvar novo horário'}
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={onCancel}
          disabled={isSaving}
        >
          Voltar
        </button>
      </div>
    </div>
  )
}
