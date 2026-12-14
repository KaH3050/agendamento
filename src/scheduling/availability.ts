import { formatMinutes, parseTime, weekdayOf, zonedTimeToUtc } from './time'
import type { AvailabilityInput, Slot } from './types'

const DEFAULT_SLOT_INTERVAL_MIN = 30

/** Two time ranges overlap when each one starts before the other ends. */
function overlaps(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA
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
 */
export function getAvailableSlots(input: AvailabilityInput): Slot[] {
  const { date, timeZone, serviceDurationMin, now } = input
  const slotIntervalMin = input.slotIntervalMin ?? DEFAULT_SLOT_INTERVAL_MIN

  assertPositiveInteger(serviceDurationMin, 'serviceDurationMin')
  assertPositiveInteger(slotIntervalMin, 'slotIntervalMin')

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

    if (startAt.getTime() <= now.getTime()) continue

    const isTaken = activeBookings.some((booking) =>
      overlaps(
        startAt.getTime(),
        endAt.getTime(),
        booking.start.getTime(),
        booking.end.getTime(),
      ),
    )
    if (isTaken) continue

    slots.push({ start: startAt, end: endAt, label: formatMinutes(start) })
  }

  return slots
}
