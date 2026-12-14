import type {
  BookingStatus,
  DateString,
  ExistingBooking,
  WorkingHours,
} from '../scheduling/types'

export interface Business {
  id: string
  /** Used in the public URL, for example /barbearia-exemplo. */
  slug: string
  name: string
  address: string
  timeZone: string
}

export interface Service {
  id: string
  businessId: string
  name: string
  durationMin: number
  /** Stored in cents (4000 = R$ 40,00) so money never goes through floating point. */
  priceCents: number
  active: boolean
}

export interface Schedule {
  workingHours: WorkingHours[]
  blockedDates: DateString[]
}

export interface Customer {
  name: string
  phone: string
  email: string
}

export interface NewBooking {
  businessId: string
  serviceId: string
  start: Date
  customer: Customer
}

/** What the person holding the cancel link can see about their booking. */
export interface BookingDetails {
  status: BookingStatus
  start: Date
  end: Date
  customerName: string
  service: Pick<Service, 'name' | 'durationMin' | 'priceCents'>
  business: Pick<Business, 'name' | 'slug' | 'address' | 'timeZone'>
}

/**
 * Everything the public pages need from the back end.
 * The mock and, later, the Supabase version both implement this,
 * so the components never know which one they are talking to.
 */
export interface BookingApi {
  getBusinessBySlug(slug: string): Promise<Business | null>
  listActiveServices(businessId: string): Promise<Service[]>
  getSchedule(businessId: string): Promise<Schedule>
  /** Times already taken, without any customer data. */
  listBusyTimes(businessId: string, from: Date, to: Date): Promise<ExistingBooking[]>
  /** Returns the secret token used in the cancel link. */
  createBooking(booking: NewBooking): Promise<{ cancelToken: string }>
  getBookingByToken(token: string): Promise<BookingDetails | null>
  cancelBooking(token: string): Promise<void>
}

/** The time is no longer free: usually someone else booked it first. */
export class SlotUnavailableError extends Error {
  constructor() {
    super('This time slot is not available')
    this.name = 'SlotUnavailableError'
  }
}

/** The request itself is wrong, for example a missing customer name. */
export class InvalidBookingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidBookingError'
  }
}
