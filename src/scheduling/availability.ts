import { formatMinutes, parseTime, weekdayOf, zonedTimeToUtc } from './time'
import type { AvailabilityInput, Slot } from './types'

const DEFAULT_SLOT_INTERVAL_MIN = 30

/** Two time ranges overlap when each one starts before the other ends. */
function overlaps(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA
}

function assertNonNegativeInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be zero or a positive whole number, got ${value}`)
  }
}

function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive whole number, got ${value}`)
  }
}

/**
 * Lists the times a customer can book a service on a given day.
 *
 * A start time is offered when the whole service fits inside working hours,
 * does not touch the break or any confirmed booking, and has not started yet.
 *
 * Two optional rules of the business tighten that:
 * - minimum notice: the slot must start at least this long after now;
 * - buffer: each booking keeps this many free minutes after it, so a slot
 *   cannot start inside another booking's buffer, and its own buffer cannot
 *   run into the next booking.
 */
export function getAvailableSlots(input: AvailabilityInput): Slot[] {
  const { date, timeZone, serviceDurationMin, now } = input
  const slotIntervalMin = input.slotIntervalMin ?? DEFAULT_SLOT_INTERVAL_MIN

  assertPositiveInteger(serviceDurationMin, 'serviceDurationMin')
  assertPositiveInteger(slotIntervalMin, 'slotIntervalMin')
  const minNoticeMs = (input.minNoticeMin ?? 0) * 60_000
  const bufferMs = (input.bufferMin ?? 0) * 60_000
  assertNonNegativeInteger(input.minNoticeMin ?? 0, 'minNoticeMin')
  assertNonNegativeInteger(input.bufferMin ?? 0, 'bufferMin')

  if (input.blockedDates.includes(date)) return []

  const weekday = weekdayOf(date)
  const hours = input.workingHours.find((entry) => entry.weekday === weekday)
  if (!hours) return []

  const opens = parseTime(hours.opens)
  const closes = parseTime(hours.closes)
  if (closes <= opens) {
    throw new Error(
      `Working hours close (${hours.closes}) before they open (${hours.opens})`,
    )
  }

  const breakStart = hours.breakStart ? parseTime(hours.breakStart) : null
  const breakEnd = hours.breakEnd ? parseTime(hours.breakEnd) : null

  const activeBookings = input.bookings.filter(
    (booking) => booking.status === 'confirmed',
  )

  const slots: Slot[] = []

  for (
    let start = opens;
    start + serviceDurationMin <= closes;
    start += slotIntervalMin
  ) {
    const end = start + serviceDurationMin

    if (
      breakStart !== null &&
      breakEnd !== null &&
      overlaps(start, end, breakStart, breakEnd)
    ) {
      continue
    }

    // Bookings are stored as instants, so compare instants (milliseconds), not minutes.
    const startAt = zonedTimeToUtc(date, start, timeZone)
    const endAt = zonedTimeToUtc(date, end, timeZone)

    // Never a slot that has started; with notice, not one that starts too soon.
    if (startAt.getTime() <= now.getTime()) continue
    if (startAt.getTime() < now.getTime() + minNoticeMs) continue

    const isTaken = activeBookings.some((booking) =>
      // Both sides carry their buffer: this slot's own, and the booking's.
      overlaps(
        startAt.getTime(),
        endAt.getTime() + bufferMs,
        booking.start.getTime(),
        booking.end.getTime() + bufferMs,
      ),
    )
    if (isTaken) continue

    slots.push({ start: startAt, end: endAt, label: formatMinutes(start) })
  }

  return slots
}
