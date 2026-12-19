import type { OwnerBooking } from '../data/types'

/**
 * Where a booking stands right now. The database keeps only the status and
 * the attendance; the rest depends on the time, so it is worked out here.
 */
export type BookingState =
  'upcoming' | 'inProgress' | 'toConfirm' | 'attended' | 'missed' | 'cancelled'

export function bookingState(
  booking: Pick<OwnerBooking, 'status' | 'attendance' | 'start' | 'end'>,
  now: Date,
): BookingState {
  if (booking.status === 'cancelled') return 'cancelled'
  if (booking.attendance) return booking.attendance
  if (booking.start > now) return 'upcoming'
  return booking.end > now ? 'inProgress' : 'toConfirm'
}

export type Tone = 'ok' | 'warn' | 'move' | 'danger'

/** The colour of each state. One without a tone keeps the business's own colours. */
export const STATE_TONE: Partial<Record<BookingState, Tone>> = {
  toConfirm: 'warn',
  attended: 'ok',
  missed: 'danger',
  cancelled: 'danger',
}

export const STATE_LABEL: Record<BookingState, string> = {
  upcoming: 'Marcado',
  inProgress: 'Atendendo agora',
  toConfirm: 'A confirmar',
  attended: 'Atendido',
  missed: 'Faltou',
  cancelled: 'Cancelado',
}
