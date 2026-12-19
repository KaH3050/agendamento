import type { OwnerBooking, OwnerCustomer } from './types'

/**
 * One line per phone number, the latest booking first. In Supabase the
 * database does this (owner_customers), so the browser never has to download
 * every booking ever made.
 */
export function groupCustomers(bookings: OwnerBooking[], now: Date): OwnerCustomer[] {
  const byPhone = new Map<string, OwnerBooking[]>()
  for (const booking of bookings.toSorted(
    (a, b) => b.start.getTime() - a.start.getTime(),
  )) {
    const own = byPhone.get(booking.customer.phone)
    if (own) own.push(booking)
    else byPhone.set(booking.customer.phone, [booking])
  }

  // Each person's bookings are in order too, the latest first.
  return [...byPhone].map(([phone, own]) => {
    const attended = own.filter((b) => b.attendance === 'attended')
    const confirmed = own.filter((b) => b.status === 'confirmed')
    return {
      phone,
      // People type their name differently each time: the latest one counts.
      name: own[0].customer.name,
      email: own.find((b) => b.customer.email)?.customer.email,
      visits: attended.length,
      missed: own.filter((b) => b.attendance === 'missed').length,
      spentCents: attended.reduce((sum, b) => sum + b.priceCents, 0),
      lastVisit: attended[0]?.start,
      nextVisit: confirmed.findLast((b) => b.start > now)?.start,
      favoriteService: mostCommon(confirmed.map((b) => b.service.name)),
    }
  })
}

/** Ties go to the name that comes first in the alphabet, as in Postgres. */
function mostCommon(names: string[]): string | undefined {
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0]?.[0]
}
