import { normalizeCustomer, validateCustomer } from '../booking/customer'
import { getAvailableSlots } from '../scheduling/availability'
import {
  addDays,
  dateIn,
  isDateString,
  parseTime,
  weekdayOf,
  zonedTimeToUtc,
} from '../scheduling/time'
import type { BookingStatus, DateString, WorkingHours } from '../scheduling/types'
import { validateWorkingHours } from '../scheduling/workingHours'
import { validateServiceInput } from './serviceInput'
import {
  EmailTakenError,
  NotAllowedError,
  NotFoundError,
  NotSignedInError,
  SlotUnavailableError,
  ValidationError,
  WrongCredentialsError,
  type Api,
  type BlockedDate,
  type Business,
  type Customer,
  type CustomerBooking,
  type OwnerBooking,
  type Role,
  type Service,
  type Session,
} from './types'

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
  /** The customer account that made it, when the customer was signed in. */
  accountId?: string
}

/** An account as the mock stores it. Supabase Auth keeps only a hash of the password. */
interface StoredAccount {
  userId: string
  email: string
  password: string
  role: Role
  /** Customers only: the details used to fill the booking form. */
  profile?: Customer
}

export interface MockApiOptions {
  /** Starting bookings. Defaults to a few demo bookings over the next two weeks. */
  bookings?: StoredBooking[]
  /** Fake network delay, so loading states can be seen in the browser. */
  latencyMs?: number
  /** Start with the demo owner or the demo customer already signed in. */
  signedInAs?: Role
}

export const DEMO_BUSINESS: Business = {
  id: 'business-1',
  slug: 'barbearia-exemplo',
  name: 'Barbearia Exemplo',
  address: 'Rua Exemplo, 120, São Paulo, SP',
  timeZone: 'America/Sao_Paulo',
}

/**
 * The fictional owner account of the demo. It only exists inside this mock,
 * in the browser's memory. Real accounts come with Supabase Auth in step 5.
 */
export const DEMO_LOGIN = { email: 'dono@exemplo.com', password: 'demo1234' }

/** The fictional customer account of the demo, with a booking already made. */
export const DEMO_CUSTOMER_LOGIN = { email: 'cliente@exemplo.com', password: 'demo1234' }
const DEMO_CUSTOMER: Customer = {
  name: 'Cliente Demonstração',
  phone: '11900000099',
  email: DEMO_CUSTOMER_LOGIN.email,
}

function demoAccounts(): StoredAccount[] {
  return [
    { userId: 'owner-1', role: 'owner', ...DEMO_LOGIN },
    {
      userId: 'customer-demo',
      role: 'customer',
      ...DEMO_CUSTOMER_LOGIN,
      profile: { ...DEMO_CUSTOMER },
    },
  ]
}

export const DEMO_SERVICES: Service[] = [
  { id: 'haircut', name: 'Corte', durationMin: 30, priceCents: 4000 },
  { id: 'beard', name: 'Barba', durationMin: 30, priceCents: 3000 },
  { id: 'haircut-beard', name: 'Corte e barba', durationMin: 60, priceCents: 6500 },
  { id: 'kids', name: 'Corte infantil', durationMin: 30, priceCents: 3500 },
].map((service) => ({ ...service, businessId: DEMO_BUSINESS.id, active: true }))

const WEEKDAY_HOURS = {
  opens: '09:00',
  closes: '19:00',
  breakStart: '12:00',
  breakEnd: '13:00',
}

export const DEMO_WORKING_HOURS: WorkingHours[] = [
  { weekday: 2, ...WEEKDAY_HOURS },
  { weekday: 3, ...WEEKDAY_HOURS },
  { weekday: 4, ...WEEKDAY_HOURS },
  { weekday: 5, ...WEEKDAY_HOURS },
  { weekday: 6, opens: '08:00', closes: '17:00' },
]

export const DEMO_BLOCKED_DATES: BlockedDate[] = [
  { date: '2026-12-25', reason: 'Natal' },
  { date: '2027-01-01', reason: 'Ano-novo' },
]

const DEMO_CUSTOMERS = ['Carlos Lima', 'Rafael Souza', 'Bruno Alves', 'Diego Martins']

function isOpenOn(date: DateString): boolean {
  return (
    DEMO_WORKING_HOURS.some((h) => h.weekday === weekdayOf(date)) &&
    !DEMO_BLOCKED_DATES.some((b) => b.date === date)
  )
}

/** The nearest open day, walking from `date` one day at a time in `step` direction. */
function nearestOpenDay(date: DateString, step: 1 | -1): DateString {
  let day = date
  while (!isOpenOn(day)) day = addDays(day, step)
  return day
}

/** A booking of the demo customer at 11:00, a time the pattern below leaves free. */
function demoCustomerBooking(date: DateString): StoredBooking {
  const { timeZone } = DEMO_BUSINESS
  const start = parseTime('11:00')
  return {
    id: `demo-customer-${date}`,
    businessId: DEMO_BUSINESS.id,
    serviceId: 'haircut',
    start: zonedTimeToUtc(date, start, timeZone),
    end: zonedTimeToUtc(date, start + 30, timeZone),
    customer: { ...DEMO_CUSTOMER },
    status: 'confirmed',
    cancelToken: `demo-customer-token-${date}`,
    accountId: 'customer-demo',
  }
}

/**
 * Fills the next two weeks with a few bookings so the demo does not look empty,
 * and gives the demo customer one past and one upcoming booking.
 */
function demoBookings(): StoredBooking[] {
  const { timeZone } = DEMO_BUSINESS
  const today = dateIn(new Date(), timeZone)
  const pattern = [
    { time: '10:00', serviceId: 'haircut' },
    { time: '14:00', serviceId: 'haircut-beard' },
    { time: '15:30', serviceId: 'beard' },
  ]
  const bookings: StoredBooking[] = [
    demoCustomerBooking(nearestOpenDay(addDays(today, -3), -1)),
    demoCustomerBooking(nearestOpenDay(addDays(today, 2), 1)),
  ]

  for (let offset = 0; offset < 14; offset++) {
    const date = addDays(today, offset)
    if (!isOpenOn(date)) continue

    pattern.forEach(({ time, serviceId }, index) => {
      const service = DEMO_SERVICES.find((s) => s.id === serviceId)!
      const startMin = parseTime(time)
      const name = DEMO_CUSTOMERS[(offset + index) % DEMO_CUSTOMERS.length]
      bookings.push({
        id: `demo-${date}-${time}`,
        businessId: DEMO_BUSINESS.id,
        serviceId,
        start: zonedTimeToUtc(date, startMin, timeZone),
        end: zonedTimeToUtc(date, startMin + service.durationMin, timeZone),
        customer: {
          name,
          phone: `1190000${String(offset * 10 + index).padStart(4, '0')}`,
          email: `${name.split(' ')[0].toLowerCase()}@example.com`,
        },
        status: 'confirmed',
        cancelToken: `demo-token-${date}-${time}`,
      })
    })
  }
  return bookings
}

/**
 * An in-memory stand-in for the back end. Each call to createMockApi starts
 * with its own copy of the data, so tests never affect each other.
 *
 * It behaves like a careful server: it validates every input again, and the
 * owner functions refuse to run without a signed-in owner (in Supabase, Row
 * Level Security will do this job).
 */
export function createMockApi(options: MockApiOptions = {}): Api {
  const business: Business = { ...DEMO_BUSINESS }
  const services: Service[] = DEMO_SERVICES.map((s) => ({ ...s }))
  let workingHours: WorkingHours[] = DEMO_WORKING_HOURS.map((h) => ({ ...h }))
  let blockedDates: BlockedDate[] = DEMO_BLOCKED_DATES.map((b) => ({ ...b }))
  const bookings: StoredBooking[] = (options.bookings ?? demoBookings()).map((b) => ({
    ...b,
  }))
  const latencyMs = options.latencyMs ?? 0

  const accounts: StoredAccount[] = demoAccounts()
  const sessionOf = (account: StoredAccount): Session => ({
    userId: account.userId,
    email: account.email,
    role: account.role,
  })
  const startAccount = accounts.find((a) => a.role === options.signedInAs)
  let session: Session | null = startAccount ? sessionOf(startAccount) : null
  const authListeners = new Set<(session: Session | null) => void>()

  const wait = () =>
    latencyMs > 0
      ? new Promise<void>((resolve) => setTimeout(resolve, latencyMs))
      : Promise.resolve()

  function setSession(next: Session | null) {
    session = next
    authListeners.forEach((listener) => listener(next))
  }

  /** Like Row Level Security: no session, or the wrong kind of account, is refused. */
  function requireRole(role: Role): StoredAccount {
    if (!session) throw new NotSignedInError()
    if (session.role !== role) throw new NotAllowedError()
    const userId = session.userId
    return accounts.find((a) => a.userId === userId)!
  }

  const requireOwner = () => requireRole('owner')

  function toCustomerBooking(booking: StoredBooking): CustomerBooking {
    const service = serviceOf(booking)
    return {
      id: booking.id,
      cancelToken: booking.cancelToken,
      status: booking.status,
      start: booking.start,
      end: booking.end,
      customerName: booking.customer.name,
      service: {
        name: service.name,
        durationMin: service.durationMin,
        priceCents: service.priceCents,
      },
      business: { ...business },
    }
  }

  /** Finds the free slot that starts exactly at `start`, or throws. */
  function freeSlotAt(service: Service, start: Date, ignoreBookingId?: string) {
    const slot = getAvailableSlots({
      date: dateIn(start, business.timeZone),
      timeZone: business.timeZone,
      serviceDurationMin: service.durationMin,
      workingHours,
      blockedDates: blockedDates.map((b) => b.date),
      bookings: bookings.filter((b) => b.id !== ignoreBookingId),
      now: new Date(),
    }).find((s) => s.start.getTime() === start.getTime())
    if (!slot) throw new SlotUnavailableError()
    return slot
  }

  function findOwnBooking(id: string): StoredBooking {
    const booking = bookings.find((b) => b.id === id && b.businessId === business.id)
    if (!booking) throw new NotFoundError('Booking')
    return booking
  }

  function serviceOf(booking: StoredBooking): Service {
    return services.find((s) => s.id === booking.serviceId)!
  }

  function assertValidService(input: Parameters<Api['createService']>[0]) {
    if (Object.keys(validateServiceInput(input)).length > 0) {
      throw new ValidationError('Invalid service')
    }
  }

  return {
    // ---------- Public ----------

    async getBusinessBySlug(slug) {
      await wait()
      return slug === business.slug ? { ...business } : null
    },

    async listActiveServices(businessId) {
      await wait()
      return services
        .filter((s) => s.businessId === businessId && s.active)
        .map((s) => ({ ...s }))
    },

    async getSchedule() {
      await wait()
      return {
        workingHours: workingHours.map((h) => ({ ...h })),
        blockedDates: blockedDates.map((b) => b.date),
      }
    },

    async listBusyTimes(businessId, from, to) {
      await wait()
      return bookings
        .filter((b) => b.businessId === businessId && b.start < to && b.end > from)
        .map(({ start, end, status }) => ({ start, end, status }))
    },

    async createBooking({ businessId, serviceId, start, customer }) {
      await wait()
      const service = services.find(
        (s) => s.id === serviceId && s.businessId === businessId && s.active,
      )
      if (!service) throw new ValidationError('Unknown service')

      // Never trust the browser: check everything again on the "server".
      if (Object.keys(validateCustomer(customer)).length > 0) {
        throw new ValidationError('Invalid customer details')
      }

      // The start must be one of the free slots: inside working hours, not in
      // the past, not on a blocked date and not overlapping a confirmed booking.
      // In Supabase the overlap part will also be an exclusion constraint.
      const { end } = freeSlotAt(service, start)

      const cancelToken = crypto.randomUUID()
      bookings.push({
        id: crypto.randomUUID(),
        businessId,
        serviceId,
        start,
        end,
        customer: normalizeCustomer(customer),
        status: 'confirmed',
        cancelToken,
        // Signed in as a customer: the booking shows up under "Minha conta".
        accountId: session?.role === 'customer' ? session.userId : undefined,
      })
      return { cancelToken }
    },

    async getBookingByToken(token) {
      await wait()
      const booking = bookings.find((b) => b.cancelToken === token)
      if (!booking) return null
      const { id: _id, cancelToken: _token, ...details } = toCustomerBooking(booking)
      return details
    },

    async cancelBooking(token) {
      await wait()
      const booking = bookings.find((b) => b.cancelToken === token)
      if (!booking) throw new NotFoundError('Booking')
      if (booking.start.getTime() <= Date.now()) {
        throw new ValidationError(
          'A booking that has already started cannot be cancelled',
        )
      }
      booking.status = 'cancelled'
    },

    // ---------- Auth ----------

    async getSession() {
      await wait()
      return session ? { ...session } : null
    },

    async signIn(email, password) {
      await wait()
      const account = accounts.find((a) => a.email === email.trim().toLowerCase())
      // Same error for an unknown e-mail and a wrong password, so the login
      // form cannot be used to find out who has an account.
      if (!account || account.password !== password) throw new WrongCredentialsError()
      setSession(sessionOf(account))
      return sessionOf(account)
    },

    async signUp({ password, ...details }) {
      await wait()
      if (Object.keys(validateCustomer(details)).length > 0 || password.length < 8) {
        throw new ValidationError('Invalid account details')
      }
      const profile = normalizeCustomer(details)
      if (accounts.some((a) => a.email === profile.email)) throw new EmailTakenError()
      const account: StoredAccount = {
        userId: crypto.randomUUID(),
        email: profile.email,
        password,
        role: 'customer',
        profile,
      }
      accounts.push(account)
      setSession(sessionOf(account))
      return sessionOf(account)
    },

    async signOut() {
      await wait()
      setSession(null)
    },

    onAuthChange(listener) {
      authListeners.add(listener)
      return () => {
        authListeners.delete(listener)
      }
    },

    // ---------- Customer ----------

    async getMyProfile() {
      await wait()
      return { ...requireRole('customer').profile! }
    },

    async listMyBookings() {
      await wait()
      const { userId } = requireRole('customer')
      return bookings
        .filter((b) => b.accountId === userId)
        .sort((a, b) => a.start.getTime() - b.start.getTime())
        .map(toCustomerBooking)
    },

    async cancelMyBooking(id) {
      await wait()
      const { userId } = requireRole('customer')
      // Someone else's booking gets the same answer as one that does not exist.
      const booking = bookings.find((b) => b.id === id && b.accountId === userId)
      if (!booking) throw new NotFoundError('Booking')
      if (booking.status !== 'confirmed') {
        throw new ValidationError('Only confirmed bookings can be cancelled')
      }
      if (booking.start.getTime() <= Date.now()) {
        throw new ValidationError(
          'A booking that has already started cannot be cancelled',
        )
      }
      booking.status = 'cancelled'
    },

    // ---------- Owner ----------

    async getMyBusiness() {
      await wait()
      requireOwner()
      return { ...business }
    },

    async listBookings(from, to) {
      await wait()
      requireOwner()
      return bookings
        .filter((b) => b.businessId === business.id && b.start < to && b.end > from)
        .sort((a, b) => a.start.getTime() - b.start.getTime())
        .map((b): OwnerBooking => {
          const service = serviceOf(b)
          return {
            id: b.id,
            status: b.status,
            start: b.start,
            end: b.end,
            customer: { ...b.customer },
            service: {
              id: service.id,
              name: service.name,
              durationMin: service.durationMin,
              priceCents: service.priceCents,
            },
          }
        })
    },

    async cancelBookingById(id) {
      await wait()
      requireOwner()
      const booking = findOwnBooking(id)
      if (booking.status === 'cancelled') return
      if (booking.start.getTime() <= Date.now()) {
        throw new ValidationError(
          'A booking that has already started cannot be cancelled',
        )
      }
      booking.status = 'cancelled'
    },

    async rescheduleBooking(id, start) {
      await wait()
      requireOwner()
      const booking = findOwnBooking(id)
      if (booking.status !== 'confirmed') {
        throw new ValidationError('Only confirmed bookings can be rescheduled')
      }
      if (booking.start.getTime() <= Date.now()) {
        throw new ValidationError('A booking that has already started cannot be moved')
      }
      // The booking's own current time does not count as taken.
      const slot = freeSlotAt(serviceOf(booking), start, booking.id)
      booking.start = slot.start
      booking.end = slot.end
    },

    async listAllServices() {
      await wait()
      requireOwner()
      return services.filter((s) => s.businessId === business.id).map((s) => ({ ...s }))
    },

    async createService(input) {
      await wait()
      requireOwner()
      assertValidService(input)
      const service: Service = {
        ...input,
        name: input.name.trim(),
        id: crypto.randomUUID(),
        businessId: business.id,
      }
      services.push(service)
      return { ...service }
    },

    async updateService(id, input) {
      await wait()
      requireOwner()
      assertValidService(input)
      const service = services.find((s) => s.id === id && s.businessId === business.id)
      if (!service) throw new NotFoundError('Service')
      // Existing bookings keep their own end time, so a new duration only
      // affects bookings made from now on.
      Object.assign(service, { ...input, name: input.name.trim() })
      return { ...service }
    },

    async getOwnerSchedule() {
      await wait()
      requireOwner()
      return {
        workingHours: workingHours.map((h) => ({ ...h })),
        blockedDates: blockedDates
          .map((b) => ({ ...b }))
          .sort((a, b) => a.date.localeCompare(b.date)),
      }
    },

    async saveWorkingHours(hours) {
      await wait()
      requireOwner()
      if (Object.keys(validateWorkingHours(hours)).length > 0) {
        throw new ValidationError('Invalid working hours')
      }
      workingHours = hours.map((h) => ({ ...h }))
    },

    async addBlockedDate({ date, reason }) {
      await wait()
      requireOwner()
      if (!isDateString(date) || reason.length > 80) {
        throw new ValidationError('Invalid blocked date')
      }
      blockedDates = [
        ...blockedDates.filter((b) => b.date !== date),
        { date, reason: reason.trim() },
      ]
    },

    async removeBlockedDate(date: DateString) {
      await wait()
      requireOwner()
      blockedDates = blockedDates.filter((b) => b.date !== date)
    },
  }
}
