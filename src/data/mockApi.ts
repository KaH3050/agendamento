import { addDays, parseTime, dateIn, weekdayOf, zonedTimeToUtc } from '../scheduling/time'
import type { BookingStatus } from '../scheduling/types'
import type { BookingApi, Business, Customer, Schedule, Service } from './types'
import { InvalidBookingError, SlotUnavailableError } from './types'
import { validateCustomer } from '../booking/customer'
import { getAvailableSlots } from '../scheduling/availability'

/** A booking as the mock "database" stores it. */
export interface StoredBooking {
  id: string
  businessId: string
  serviceId: string
  start: Date
  end: Date
  customer: Customer
  status: BookingStatus
  cancelToken: string
}

export interface MockApiOptions {
  /** Starting bookings. Defaults to a few demo bookings over the next two weeks. */
  bookings?: StoredBooking[]
  /** Fake network delay, so loading states can be seen in the browser. */
  latencyMs?: number
}

export const DEMO_BUSINESS: Business = {
  id: 'business-1',
  slug: 'barbearia-exemplo',
  name: 'Barbearia Exemplo',
  address: 'Rua Exemplo, 120, São Paulo, SP',
  timeZone: 'America/Sao_Paulo',
}

export const DEMO_SERVICES: Service[] = [
  { id: 'haircut', name: 'Corte', durationMin: 30, priceCents: 4000 },
  { id: 'beard', name: 'Barba', durationMin: 30, priceCents: 3000 },
  { id: 'haircut-beard', name: 'Corte e barba', durationMin: 60, priceCents: 6500 },
  { id: 'kids', name: 'Corte infantil', durationMin: 30, priceCents: 3500 },
].map((service) => ({ ...service, businessId: DEMO_BUSINESS.id, active: true }))

export const DEMO_SCHEDULE: Schedule = {
  workingHours: [
    {
      weekday: 2,
      opens: '09:00',
      closes: '19:00',
      breakStart: '12:00',
      breakEnd: '13:00',
    },
    {
      weekday: 3,
      opens: '09:00',
      closes: '19:00',
      breakStart: '12:00',
      breakEnd: '13:00',
    },
    {
      weekday: 4,
      opens: '09:00',
      closes: '19:00',
      breakStart: '12:00',
      breakEnd: '13:00',
    },
    {
      weekday: 5,
      opens: '09:00',
      closes: '19:00',
      breakStart: '12:00',
      breakEnd: '13:00',
    },
    { weekday: 6, opens: '08:00', closes: '17:00' },
  ],
  blockedDates: ['2026-12-25', '2027-01-01'],
}

/** Fills the next two weeks with a few bookings so the demo does not look empty. */
function demoBookings(): StoredBooking[] {
  const { timeZone } = DEMO_BUSINESS
  const today = dateIn(new Date(), timeZone)
  const pattern = [
    { time: '10:00', serviceId: 'haircut' },
    { time: '14:00', serviceId: 'haircut-beard' },
    { time: '15:30', serviceId: 'beard' },
  ]
  const bookings: StoredBooking[] = []

  for (let offset = 0; offset < 14; offset++) {
    const date = addDays(today, offset)
    const isOpen = DEMO_SCHEDULE.workingHours.some((h) => h.weekday === weekdayOf(date))
    if (!isOpen || DEMO_SCHEDULE.blockedDates.includes(date)) continue

    for (const { time, serviceId } of pattern) {
      const service = DEMO_SERVICES.find((s) => s.id === serviceId)!
      const startMin = parseTime(time)
      bookings.push({
        id: `demo-${date}-${time}`,
        businessId: DEMO_BUSINESS.id,
        serviceId,
        start: zonedTimeToUtc(date, startMin, timeZone),
        end: zonedTimeToUtc(date, startMin + service.durationMin, timeZone),
        customer: {
          name: 'Cliente de demonstração',
          phone: '11900000000',
          email: 'demo@example.com',
        },
        status: 'confirmed',
        cancelToken: `demo-token-${date}-${time}`,
      })
    }
  }
  return bookings
}

/**
 * An in-memory stand-in for the back end. Each call to createMockApi starts
 * with its own copy of the data, so tests never affect each other.
 */
export function createMockApi(options: MockApiOptions = {}): BookingApi {
  const bookings: StoredBooking[] = (options.bookings ?? demoBookings()).map((b) => ({
    ...b,
  }))
  const latencyMs = options.latencyMs ?? 0

  const wait = () =>
    latencyMs > 0
      ? new Promise<void>((resolve) => setTimeout(resolve, latencyMs))
      : Promise.resolve()

  return {
    async getBusinessBySlug(slug) {
      await wait()
      return slug === DEMO_BUSINESS.slug ? { ...DEMO_BUSINESS } : null
    },

    async listActiveServices(businessId) {
      await wait()
      return DEMO_SERVICES.filter((s) => s.businessId === businessId && s.active)
    },

    async getSchedule() {
      await wait()
      return DEMO_SCHEDULE
    },

    async listBusyTimes(businessId, from, to) {
      await wait()
      return bookings
        .filter((b) => b.businessId === businessId && b.start < to && b.end > from)
        .map(({ start, end, status }) => ({ start, end, status }))
    },

    async createBooking({ businessId, serviceId, start, customer }) {
      await wait()
      const service = DEMO_SERVICES.find((s) => s.id === serviceId)
      if (!service) throw new Error(`Unknown service ${serviceId}`)

      // Never trust the browser: check everything again on the "server".
      if (Object.keys(validateCustomer(customer)).length > 0) {
        throw new InvalidBookingError('Invalid customer details')
      }

      // The start must be one of the free slots: inside working hours, not in
      // the past, not on a blocked date and not overlapping a confirmed booking.
      // In Supabase the overlap part will also be an exclusion constraint.
      const freeSlots = getAvailableSlots({
        date: dateIn(start, DEMO_BUSINESS.timeZone),
        timeZone: DEMO_BUSINESS.timeZone,
        serviceDurationMin: service.durationMin,
        workingHours: DEMO_SCHEDULE.workingHours,
        blockedDates: DEMO_SCHEDULE.blockedDates,
        bookings: bookings.filter((b) => b.businessId === businessId),
        now: new Date(),
      })
      const slot = freeSlots.find((s) => s.start.getTime() === start.getTime())
      if (!slot) throw new SlotUnavailableError()
      const { end } = slot

      const cancelToken = crypto.randomUUID()
      bookings.push({
        id: crypto.randomUUID(),
        businessId,
        serviceId,
        start,
        end,
        customer,
        status: 'confirmed',
        cancelToken,
      })
      return { cancelToken }
    },

    async getBookingByToken(token) {
      await wait()
      const booking = bookings.find((b) => b.cancelToken === token)
      if (!booking) return null
      const service = DEMO_SERVICES.find((s) => s.id === booking.serviceId)!
      return {
        status: booking.status,
        start: booking.start,
        end: booking.end,
        customerName: booking.customer.name,
        service: {
          name: service.name,
          durationMin: service.durationMin,
          priceCents: service.priceCents,
        },
        business: { ...DEMO_BUSINESS },
      }
    },

    async cancelBooking(token) {
      await wait()
      const booking = bookings.find((b) => b.cancelToken === token)
      if (!booking) throw new Error('Booking not found')
      if (booking.start.getTime() <= Date.now()) {
        throw new Error('A booking that has already started cannot be cancelled')
      }
      booking.status = 'cancelled'
    },
  }
}
