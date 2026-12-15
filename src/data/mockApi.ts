import { normalizeCustomer, validateCustomer } from '../booking/customer'
import { getAvailableSlots } from '../scheduling/availability'
import { isValidBookingRules, type BookingRules } from '../scheduling/bookingRules'
import { dateIn, isDateString } from '../scheduling/time'
import type { DateString, WorkingHours } from '../scheduling/types'
import { validateWorkingHours } from '../scheduling/workingHours'
import {
  demoAccounts,
  demoBookings,
  DEMO_SEEDS,
  type StoredAccount,
  type StoredBooking,
} from './demoData'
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
  type CustomerBooking,
  type OwnerBooking,
  type Role,
  type Service,
  type Session,
} from './types'

export {
  DEMO_BUSINESS,
  DEMO_CLINIC,
  DEMO_CLINIC_LOGIN,
  DEMO_CUSTOMER_LOGIN,
  DEMO_LOGIN,
  DEMO_SERVICES,
  type StoredBooking,
} from './demoData'

export interface MockApiOptions {
  /** Starting bookings. Defaults to a few demo bookings over the next two weeks. */
  bookings?: StoredBooking[]
  /** Fake network delay, so loading states can be seen in the browser. */
  latencyMs?: number
  /**
   * Start already signed in: 'owner' is the barbershop owner, 'customer' the
   * demo customer.
   */
  signedInAs?: Role
}

/** What the mock keeps for each business. In Supabase these become tables. */
interface BusinessRecord {
  business: Business
  workingHours: WorkingHours[]
  blockedDates: BlockedDate[]
  rules: BookingRules
}

/**
 * An in-memory stand-in for the back end. Each call to createMockApi starts
 * with its own copy of the data, so tests never affect each other.
 *
 * It behaves like a careful server: it validates every input again, and every
 * call that needs an account checks which one (in Supabase, Row Level Security
 * will do this job). An owner only ever reaches their own business.
 */
export function createMockApi(options: MockApiOptions = {}): Api {
  const records: BusinessRecord[] = DEMO_SEEDS.map((seed) => ({
    business: { ...seed.business },
    workingHours: seed.workingHours.map((h) => ({ ...h })),
    blockedDates: seed.blockedDates.map((b) => ({ ...b })),
    rules: { ...seed.rules },
  }))
  const services: Service[] = DEMO_SEEDS.flatMap((seed) =>
    seed.services.map((s) => ({ ...s })),
  )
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

  /** The signed-in owner's business. Every owner call goes through here. */
  function requireOwner(): BusinessRecord {
    const owner = requireRole('owner')
    return records.find((r) => r.business.id === owner.businessId)!
  }

  function recordOf(businessId: string): BusinessRecord | undefined {
    return records.find((r) => r.business.id === businessId)
  }

  function serviceOf(booking: StoredBooking): Service {
    return services.find((s) => s.id === booking.serviceId)!
  }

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
      business: { ...recordOf(booking.businessId)!.business },
    }
  }

  /**
   * Finds the free slot that starts exactly at `start`, or throws. Only the
   * business's own hours, days off and bookings count: a haircut at 10:00
   * never blocks a dental check-up at 10:00.
   */
  function freeSlotAt(
    record: BusinessRecord,
    service: Service,
    start: Date,
    {
      ignoreBookingId,
      byOwner = false,
    }: { ignoreBookingId?: string; byOwner?: boolean } = {},
  ) {
    const { business } = record
    const slot = getAvailableSlots({
      date: dateIn(start, business.timeZone),
      timeZone: business.timeZone,
      serviceDurationMin: service.durationMin,
      workingHours: record.workingHours,
      blockedDates: record.blockedDates.map((b) => b.date),
      // The notice keeps customers from booking at the last minute; the owner
      // may still move a booking to any free time. The buffer always applies.
      minNoticeMin: byOwner ? 0 : record.rules.minNoticeMin,
      bufferMin: record.rules.bufferMin,
      bookings: bookings.filter(
        (b) => b.businessId === business.id && b.id !== ignoreBookingId,
      ),
      now: new Date(),
    }).find((s) => s.start.getTime() === start.getTime())
    if (!slot) throw new SlotUnavailableError()
    return slot
  }

  /** A booking of the owner's business. Others look like they do not exist. */
  function findOwnBooking(record: BusinessRecord, id: string): StoredBooking {
    const booking = bookings.find(
      (b) => b.id === id && b.businessId === record.business.id,
    )
    if (!booking) throw new NotFoundError('Booking')
    return booking
  }

  function assertValidService(input: Parameters<Api['createService']>[0]) {
    if (Object.keys(validateServiceInput(input)).length > 0) {
      throw new ValidationError('Invalid service')
    }
  }

  function assertNotStarted(booking: StoredBooking, action: string) {
    if (booking.start.getTime() <= Date.now()) {
      throw new ValidationError(`A booking that has already started cannot be ${action}`)
    }
  }

  return {
    // ---------- Public ----------

    async listBusinesses() {
      await wait()
      return records.map((r) => ({ ...r.business }))
    },

    async getBusinessBySlug(slug) {
      await wait()
      const record = records.find((r) => r.business.slug === slug)
      return record ? { ...record.business } : null
    },

    async listActiveServices(businessId) {
      await wait()
      return services
        .filter((s) => s.businessId === businessId && s.active)
        .map((s) => ({ ...s }))
    },

    async getSchedule(businessId) {
      await wait()
      const record = recordOf(businessId)
      if (!record) throw new NotFoundError('Business')
      return {
        workingHours: record.workingHours.map((h) => ({ ...h })),
        blockedDates: record.blockedDates.map((b) => b.date),
        rules: { ...record.rules },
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
      const record = recordOf(businessId)
      const service = services.find(
        (s) => s.id === serviceId && s.businessId === businessId && s.active,
      )
      if (!record || !service) throw new ValidationError('Unknown service')

      // Never trust the browser: check everything again on the "server".
      if (Object.keys(validateCustomer(customer)).length > 0) {
        throw new ValidationError('Invalid customer details')
      }

      // The start must be one of the free slots: inside working hours, not in
      // the past, not on a blocked date and not overlapping a confirmed booking.
      // In Supabase the overlap part will also be an exclusion constraint.
      const { end } = freeSlotAt(record, service, start)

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
      assertNotStarted(booking, 'cancelled')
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
      assertNotStarted(booking, 'cancelled')
      booking.status = 'cancelled'
    },

    // ---------- Owner ----------

    async getMyBusiness() {
      await wait()
      return { ...requireOwner().business }
    },

    async listBookings(from, to) {
      await wait()
      const { business } = requireOwner()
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
      const booking = findOwnBooking(requireOwner(), id)
      if (booking.status === 'cancelled') return
      assertNotStarted(booking, 'cancelled')
      booking.status = 'cancelled'
    },

    async rescheduleBooking(id, start) {
      await wait()
      const record = requireOwner()
      const booking = findOwnBooking(record, id)
      if (booking.status !== 'confirmed') {
        throw new ValidationError('Only confirmed bookings can be rescheduled')
      }
      assertNotStarted(booking, 'moved')
      // The booking's own current time does not count as taken.
      const slot = freeSlotAt(record, serviceOf(booking), start, {
        ignoreBookingId: booking.id,
        byOwner: true,
      })
      booking.start = slot.start
      booking.end = slot.end
    },

    async listAllServices() {
      await wait()
      const { business } = requireOwner()
      return services.filter((s) => s.businessId === business.id).map((s) => ({ ...s }))
    },

    async createService(input) {
      await wait()
      const { business } = requireOwner()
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
      const { business } = requireOwner()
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
      const record = requireOwner()
      return {
        workingHours: record.workingHours.map((h) => ({ ...h })),
        blockedDates: record.blockedDates
          .map((b) => ({ ...b }))
          .sort((a, b) => a.date.localeCompare(b.date)),
        rules: { ...record.rules },
      }
    },

    async saveWorkingHours(hours) {
      await wait()
      const record = requireOwner()
      if (Object.keys(validateWorkingHours(hours)).length > 0) {
        throw new ValidationError('Invalid working hours')
      }
      record.workingHours = hours.map((h) => ({ ...h }))
    },

    async saveBookingRules(rules) {
      await wait()
      const record = requireOwner()
      if (!isValidBookingRules(rules)) throw new ValidationError('Invalid booking rules')
      record.rules = { minNoticeMin: rules.minNoticeMin, bufferMin: rules.bufferMin }
    },

    async addBlockedDate({ date, reason }) {
      await wait()
      const record = requireOwner()
      if (!isDateString(date) || reason.length > 80) {
        throw new ValidationError('Invalid blocked date')
      }
      record.blockedDates = [
        ...record.blockedDates.filter((b) => b.date !== date),
        { date, reason: reason.trim() },
      ]
    },

    async removeBlockedDate(date: DateString) {
      await wait()
      const record = requireOwner()
      record.blockedDates = record.blockedDates.filter((b) => b.date !== date)
    },
  }
}
