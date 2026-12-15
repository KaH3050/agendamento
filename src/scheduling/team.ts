import { getAvailableSlots } from './availability'
import type { AvailabilityInput, ExistingBooking, Slot } from './types'

/** A booking that belongs to one professional's agenda. */
export interface TeamBooking extends ExistingBooking {
  professionalId: string
}

export interface TeamSlot extends Slot {
  /** Who is free for the whole slot, in team order. Never empty. */
  professionalIds: string[]
}

export interface TeamAvailabilityInput extends Omit<AvailabilityInput, 'bookings'> {
  bookings: TeamBooking[]
  /**
   * The professionals to look at, in the order to offer them: the whole team
   * for "no preference", or just the one the customer chose.
   */
  professionalIds: string[]
}

/**
 * Free slots when several people work side by side. Each professional has
 * their own agenda, so a time is free while at least one of them is.
 */
export function getTeamSlots(input: TeamAvailabilityInput): TeamSlot[] {
  const { professionalIds, bookings, ...rest } = input
  const byStart = new Map<number, TeamSlot>()

  for (const professionalId of professionalIds) {
    const own = bookings.filter((b) => b.professionalId === professionalId)
    for (const slot of getAvailableSlots({ ...rest, bookings: own })) {
      const key = slot.start.getTime()
      const existing = byStart.get(key)
      if (existing) existing.professionalIds.push(professionalId)
      else byStart.set(key, { ...slot, professionalIds: [professionalId] })
    }
  }

  return [...byStart.values()].sort((a, b) => a.start.getTime() - b.start.getTime())
}

/**
 * Who gets a "no preference" booking: whoever among the free professionals
 * has the fewest bookings that day, so work is shared out. Ties keep the
 * order of `freeIds`.
 */
export function pickProfessional(
  freeIds: string[],
  sameDayBookings: TeamBooking[],
): string | null {
  let best: string | null = null
  let bestCount = Infinity
  for (const id of freeIds) {
    const count = sameDayBookings.filter(
      (b) => b.professionalId === id && b.status === 'confirmed',
    ).length
    if (count < bestCount) {
      best = id
      bestCount = count
    }
  }
  return best
}
