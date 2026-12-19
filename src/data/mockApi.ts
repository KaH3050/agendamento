import {
  normalizeContact,
  normalizeCustomer,
  validateContact,
  validateCustomer,
} from '../booking/customer'
import { normalizeNote, validateNote } from '../booking/note'
import { isValidBookingRules, type BookingRules } from '../scheduling/bookingRules'
import { getTeamSlots, pickProfessional } from '../scheduling/team'
import { addDays, dateIn, isDateString, zonedTimeToUtc } from '../scheduling/time'
import type { DateString, WorkingHours } from '../scheduling/types'
import { validateWorkingHours } from '../scheduling/workingHours'
import {
  demoAccounts,
  demoBookings,
  DEMO_SEEDS,
  type StoredAccount,
  type StoredBooking,
} from './demoData'
import {
  normalizeProfessionalInput,
  validateProfessionalInput,
} from './professionalInput'
import { groupCustomers } from './groupCustomers'
import { validateServiceInput } from './serviceInput'
import { isValidGoal } from './goalInput'
import {
  EmailTakenError,
  LastProfessionalError,
  NotAllowedError,
  NotFoundError,
  NotSignedInError,
  ProfessionalHasBookingsError,
  SamePasswordError,
  SlotUnavailableError,
  ValidationError,
  WrongCredentialsError,
  type Api,
  type BlockedDate,
  type Business,
  type CustomerBooking,
  type Goal,
  type OwnerBooking,
  type Professional,
  type ProfessionalInput,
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
  goal: Goal | null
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
    goal: seed.goal,
  }))
  const services: Service[] = DEMO_SEEDS.flatMap((seed) =>
    seed.services.map((s) => ({ ...s })),
  )
  const professionals: Professional[] = DEMO_SEEDS.flatMap((seed) =>
    seed.professionals.map((p) => ({ ...p })),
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
    ...(account.photoUrl && { photoUrl: account.photoUrl }),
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

  /** The price agreed when it was booked, as the database keeps it. */
  function priceOf(booking: StoredBooking): number {
    return booking.priceCents ?? serviceOf(booking).priceCents
  }

  function professionalOf(booking: StoredBooking): Professional {
    return professionals.find((p) => p.id === booking.professionalId)!
  }

  function activeProfessionals(businessId: string): Professional[] {
    return professionals.filter((p) => p.businessId === businessId && p.active)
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
        priceCents: priceOf(booking),
      },
      professional: { name: professionalOf(booking).name },
      business: { ...recordOf(booking.businessId)!.business },
    }
  }

  function toOwnerBooking(booking: StoredBooking): OwnerBooking {
    const service = serviceOf(booking)
    const professional = professionalOf(booking)
    return {
      id: booking.id,
      status: booking.status,
      attendance: booking.attendance ?? null,
      start: booking.start,
      end: booking.end,
      customer: { ...booking.customer },
      priceCents: priceOf(booking),
      service: { id: service.id, name: service.name, durationMin: service.durationMin },
      professional: { id: professional.id, name: professional.name },
      note: booking.note,
    }
  }

  /**
   * Finds the free slot that starts exactly at `start` for one of
   * `professionalIds`, or throws. Only the business's own hours, days off and
   * bookings count, and each professional only their own agenda: a haircut at
   * 10:00 with João never blocks Pedro, or the clinic, at 10:00.
   */
  function freeSlotAt(
    record: BusinessRecord,
    service: Service,
    start: Date,
    professionalIds: string[],
    {
      ignoreBookingId,
      byOwner = false,
    }: { ignoreBookingId?: string; byOwner?: boolean } = {},
  ) {
    const { business } = record
    const slot = getTeamSlots({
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
      professionalIds,
      now: new Date(),
    }).find((s) => s.start.getTime() === start.getTime())
    if (!slot) throw new SlotUnavailableError()
    return slot
  }

  /** Confirmed bookings of a business on the day of `start`, for sharing out work. */
  function bookingsOnDayOf(record: BusinessRecord, start: Date): StoredBooking[] {
    const { id, timeZone } = record.business
    const day = dateIn(start, timeZone)
    const from = zonedTimeToUtc(day, 0, timeZone)
    const to = zonedTimeToUtc(addDays(day, 1), 0, timeZone)
    return bookings.filter((b) => b.businessId === id && b.start >= from && b.start < to)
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

  function assertValidProfessional(input: ProfessionalInput) {
    if (
      typeof input.active !== 'boolean' ||
      typeof input.specialty !== 'string' ||
      typeof input.bio !== 'string' ||
      Object.keys(validateProfessionalInput(input)).length > 0
    ) {
      throw new ValidationError('Invalid professional')
    }
  }

  /**
   * Every way of cancelling ends here. The note may hold health details and
   * is no longer needed, so it goes too (data minimisation, LGPD).
   */
  function cancel(booking: StoredBooking) {
    booking.status = 'cancelled'
    booking.note = undefined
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

    async listAllActiveServices() {
      await wait()
      return services.filter((s) => s.active).map((s) => ({ ...s }))
    },

    async listActiveProfessionals(businessId) {
      await wait()
      // Everything but the business id and the active flag, which are the owner's business.
      return activeProfessionals(businessId).map(
        ({ businessId: _business, active: _active, ...publicFields }) => publicFields,
      )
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
        .map(({ start, end, status, professionalId }) => ({
          start,
          end,
          status,
          professionalId,
        }))
    },

    async createBooking({
      businessId,
      serviceId,
      professionalId,
      start,
      customer,
      note,
    }) {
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
      if (note !== undefined && (typeof note !== 'string' || validateNote(note))) {
        throw new ValidationError('Invalid note')
      }

      // The start must be one of the free slots: inside working hours, not in
      // the past, not on a blocked date and not overlapping a confirmed booking.
      // In Supabase the overlap part will also be an exclusion constraint.
      // A chosen professional must be on this business's active team. With no
      // preference, anyone free can take it.
      const team = activeProfessionals(businessId).map((p) => p.id)
      if (professionalId !== undefined && !team.includes(professionalId)) {
        throw new ValidationError('Unknown professional')
      }
      const slot = freeSlotAt(
        record,
        service,
        start,
        professionalId === undefined ? team : [professionalId],
      )
      const assigned = pickProfessional(
        slot.professionalIds,
        bookingsOnDayOf(record, start),
      )!

      const cancelToken = crypto.randomUUID()
      bookings.push({
        id: crypto.randomUUID(),
        businessId,
        serviceId,
        professionalId: assigned,
        start,
        end: slot.end,
        customer: normalizeCustomer(customer),
        note: normalizeNote(note),
        status: 'confirmed',
        priceCents: service.priceCents,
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
      cancel(booking)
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

    async requestPasswordReset() {
      // There is no e-mail to send here; like the real one, it never says
      // whether the address has an account.
      await wait()
    },

    async updatePassword(password) {
      await wait()
      if (!session) throw new NotSignedInError()
      if (password.length < 8) throw new ValidationError('Password too short')
      const { userId } = session
      const account = accounts.find((a) => a.userId === userId)!
      if (account.password === password) throw new SamePasswordError()
      account.password = password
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

    async setMyPhoto(photo) {
      await wait()
      const account = requireRole('customer')
      if (photo !== null) {
        // Like a Storage bucket's rules: only small images, whatever the page sent.
        if (!PHOTO_TYPES.includes(photo.type) || photo.size > MAX_PHOTO_BYTES) {
          throw new ValidationError('The photo must be a JPEG, PNG or WebP of up to 1 MB')
        }
      }
      account.photoUrl = photo ? await readAsDataUrl(photo) : undefined
      // A new session object tells every listener (the top bar too) about the change.
      setSession(sessionOf(account))
      return account.photoUrl ?? null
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
      cancel(booking)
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
        .map(toOwnerBooking)
    },

    async createOwnerBooking({ serviceId, professionalId, start, customer }) {
      await wait()
      const record = requireOwner()
      const { id: businessId } = record.business
      const service = services.find(
        (s) => s.id === serviceId && s.businessId === businessId && s.active,
      )
      if (
        !service ||
        !activeProfessionals(businessId).some((p) => p.id === professionalId) ||
        Object.keys(validateContact(customer)).length > 0
      ) {
        throw new ValidationError('Invalid booking')
      }
      const slot = freeSlotAt(record, service, start, [professionalId], { byOwner: true })
      const id = crypto.randomUUID()
      bookings.push({
        id,
        businessId,
        serviceId,
        professionalId,
        start: slot.start,
        end: slot.end,
        customer: normalizeContact(customer),
        status: 'confirmed',
        priceCents: service.priceCents,
        cancelToken: crypto.randomUUID(),
      })
      return id
    },

    async setAttendance(id, attendance) {
      await wait()
      const booking = findOwnBooking(requireOwner(), id)
      if (booking.status !== 'confirmed' || booking.start.getTime() > Date.now()) {
        throw new ValidationError('Attendance is for bookings that have started')
      }
      booking.attendance = attendance
    },

    async listCustomers() {
      await wait()
      const { business } = requireOwner()
      const own = bookings.filter((b) => b.businessId === business.id)
      return groupCustomers(own.map(toOwnerBooking), new Date())
    },

    async getGoal() {
      await wait()
      const { goal } = requireOwner()
      return goal && { ...goal }
    },

    async saveGoal(goal) {
      await wait()
      const record = requireOwner()
      if (goal && !isValidGoal(goal)) throw new ValidationError('Invalid goal')
      record.goal = goal && { ...goal }
    },

    async cancelBookingById(id) {
      await wait()
      const booking = findOwnBooking(requireOwner(), id)
      if (booking.status === 'cancelled') return
      assertNotStarted(booking, 'cancelled')
      cancel(booking)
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
      // The booking stays with the same professional.
      const slot = freeSlotAt(
        record,
        serviceOf(booking),
        start,
        [booking.professionalId],
        {
          ignoreBookingId: booking.id,
          byOwner: true,
        },
      )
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

    async listProfessionals() {
      await wait()
      const { business } = requireOwner()
      return professionals
        .filter((p) => p.businessId === business.id)
        .map((p) => ({ ...p }))
    },

    async createProfessional(input) {
      await wait()
      const { business } = requireOwner()
      assertValidProfessional(input)
      const professional: Professional = {
        id: crypto.randomUUID(),
        businessId: business.id,
        ...normalizeProfessionalInput(input),
      }
      professionals.push(professional)
      return { ...professional }
    },

    async updateProfessional(id, input) {
      await wait()
      const { business } = requireOwner()
      assertValidProfessional(input)
      const professional = professionals.find(
        (p) => p.id === id && p.businessId === business.id,
      )
      if (!professional) throw new NotFoundError('Professional')

      if (professional.active && !input.active) {
        const hasUpcoming = bookings.some(
          (b) =>
            b.professionalId === id &&
            b.status === 'confirmed' &&
            b.start.getTime() > Date.now(),
        )
        // Customers already booked with them: move or cancel those first.
        if (hasUpcoming) throw new ProfessionalHasBookingsError()
        if (activeProfessionals(business.id).length === 1)
          throw new LastProfessionalError()
      }
      Object.assign(professional, normalizeProfessionalInput(input))
      return { ...professional }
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

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_BYTES = 1024 * 1024

/** The mock keeps the image itself; Supabase Storage would keep a file and give a link. */
function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
