import type { BookingRules } from '../scheduling/bookingRules'
import type { TeamBooking } from '../scheduling/team'
import type { BookingStatus, DateString, WorkingHours } from '../scheduling/types'

export interface Business {
  id: string
  /** Used in the public URL, for example /barbearia-exemplo. */
  slug: string
  name: string
  /** What kind of business it is, shown in the list: "Barbearia", "Odontologia". */
  category: string
  address: string
  timeZone: string
  /** One line under the name on the booking page. */
  tagline?: string
  /** The business's logo, square, shown in the top bar of its booking page. */
  logoUrl?: string
  /** A photo of the place, shown at the top of the booking page. */
  coverUrl?: string
  /** The booking page's look. Without one, it uses the system's own. */
  theme?: BusinessTheme
}

/** The looks a business can pick for its booking page. */
export type BusinessTheme = 'barbearia' | 'clinica'

export interface Service {
  id: string
  businessId: string
  name: string
  durationMin: number
  /** Stored in cents (4000 = R$ 40,00) so money never goes through floating point. */
  priceCents: number
  active: boolean
}

/** Someone who attends customers. Each has their own agenda. */
export interface Professional {
  id: string
  businessId: string
  name: string
  /** What they do, shown under the name: "Barbeiro, especialista em degradê". */
  specialty: string
  /** A few words for customers choosing who to book with. */
  bio: string
  /** Profile photo, if any. Without one, the initials are shown. */
  photoUrl?: string
  /** A larger photo in portrait (4:5), for the professional shown in the spotlight. */
  portraitUrl?: string
  /** Inactive professionals keep their past bookings but take no new ones. */
  active: boolean
}

/** What the owner fills in to add or change a professional. */
export type ProfessionalInput = Pick<
  Professional,
  'name' | 'specialty' | 'bio' | 'active'
>

/** What customers see of a professional: just who they are. */
export type PublicProfessional = Pick<
  Professional,
  'id' | 'name' | 'specialty' | 'bio' | 'photoUrl' | 'portraitUrl'
>

/** What the owner fills in to add or change a service. */
export type ServiceInput = Pick<Service, 'name' | 'durationMin' | 'priceCents' | 'active'>

/** The opening hours the public page needs. Reasons for days off stay private. */
export interface Schedule {
  workingHours: WorkingHours[]
  blockedDates: DateString[]
  rules: BookingRules
}

export interface BlockedDate {
  date: DateString
  /** Optional note for the owner, such as "Natal" or "Férias". */
  reason: string
}

export interface OwnerSchedule {
  workingHours: WorkingHours[]
  blockedDates: BlockedDate[]
  rules: BookingRules
}

export interface Customer {
  name: string
  phone: string
  email: string
}

/** A customer as the owner knows them. Who books by phone may have no e-mail. */
export type Contact = Omit<Customer, 'email'> & { email?: string }

export interface NewBooking {
  businessId: string
  serviceId: string
  /** Who attends. Left out for "no preference": the back end picks someone free. */
  professionalId?: string
  start: Date
  customer: Customer
  /**
   * Optional note for the business, such as the reason for a visit. Only that
   * business's owner ever sees it, and it is erased if the booking is cancelled.
   */
  note?: string
}

/** What the person holding the cancel link can see about their booking. */
export interface BookingDetails {
  status: BookingStatus
  start: Date
  end: Date
  customerName: string
  service: Pick<Service, 'name' | 'durationMin' | 'priceCents'>
  professional: Pick<Professional, 'name'>
  business: Pick<Business, 'name' | 'slug' | 'address' | 'timeZone'>
}

/** Whether the customer came. Null until the owner says. */
export type Attendance = 'attended' | 'missed' | null

/** A booking as the owner sees it in the agenda, customer details included. */
export interface OwnerBooking {
  id: string
  status: BookingStatus
  start: Date
  end: Date
  attendance: Attendance
  customer: Contact
  /** The price when it was booked. The service may cost something else today. */
  priceCents: number
  service: Pick<Service, 'id' | 'name' | 'durationMin'>
  professional: Pick<Professional, 'id' | 'name'>
  /** The customer's note. Only the owner's own calls return it. */
  note?: string
}

/** What the owner fills in to book for someone who called or walked in. */
export interface OwnerNewBooking {
  serviceId: string
  professionalId: string
  start: Date
  customer: Contact
}

/** What the business wants to reach each month: money, or people attended. */
export interface Goal {
  kind: 'revenue' | 'visits'
  /** Cents for revenue, how many for visits. */
  target: number
}

/** Everyone who booked with the same phone number, as one person. */
export interface OwnerCustomer {
  phone: string
  name: string
  email?: string
  visits: number
  missed: number
  spentCents: number
  lastVisit?: Date
  nextVisit?: Date
  favoriteService?: string
}

/** Owners run a business; customers only book. Every account has exactly one. */
export type Role = 'owner' | 'customer'

export interface Session {
  userId: string
  email: string
  role: Role
  /**
   * The account's profile photo, if any. It lives on the session (as
   * Supabase keeps avatar_url in the user's metadata) so the top bar can show
   * it and every page hears when it changes.
   */
  photoUrl?: string
}

/** What a customer fills in to create an account. */
export interface SignUpInput extends Customer {
  password: string
}

/** A booking in the customer's own list, under "Minha conta". */
export interface CustomerBooking extends BookingDetails {
  id: string
  /** Opens the same page as the link in the confirmation. */
  cancelToken: string
}

/**
 * Everything the public pages need from the back end. Anyone can call these,
 * so none of them may return another customer's details.
 */
export interface BookingApi {
  /** Every business that takes bookings, for the home page. */
  listBusinesses(): Promise<Business[]>
  getBusinessBySlug(slug: string): Promise<Business | null>
  listActiveServices(businessId: string): Promise<Service[]>
  /** The active services of every business, for the search on the home page. */
  listAllActiveServices(): Promise<Service[]>
  /** The people customers can choose from, in the order the owner listed them. */
  listActiveProfessionals(businessId: string): Promise<PublicProfessional[]>
  getSchedule(businessId: string): Promise<Schedule>
  /** Times already taken and by whom on the team, without any customer data. */
  listBusyTimes(businessId: string, from: Date, to: Date): Promise<TeamBooking[]>
  /** Returns the secret token used in the cancel link. */
  createBooking(booking: NewBooking): Promise<{ cancelToken: string }>
  getBookingByToken(token: string): Promise<BookingDetails | null>
  cancelBooking(token: string): Promise<void>
}

/** Signing in and out, for owners and customers. Shaped like Supabase Auth. */
export interface AuthApi {
  getSession(): Promise<Session | null>
  signIn(email: string, password: string): Promise<Session>
  /**
   * Creates a customer account. Owners are never created here. Answers with
   * the new session, or with null when the account must first be confirmed
   * through a link sent by e-mail.
   */
  signUp(input: SignUpInput): Promise<Session | null>
  signOut(): Promise<void>
  /**
   * Sends a link to choose a new password. Answers the same way whether or not
   * the e-mail has an account, so it cannot be used to find out who does.
   */
  requestPasswordReset(email: string): Promise<void>
  /** Changes the password of whoever is signed in. The link in the e-mail signs them in. */
  updatePassword(password: string): Promise<void>
  /** Calls the listener whenever the user signs in or out. Returns an unsubscribe function. */
  onAuthChange(listener: (session: Session | null) => void): () => void
}

/**
 * The owner's panel. Every call needs a signed-in owner and only ever touches
 * that owner's business, which is why no business id is passed in.
 */
export interface OwnerApi {
  getMyBusiness(): Promise<Business>
  listBookings(from: Date, to: Date): Promise<OwnerBooking[]>
  cancelBookingById(id: string): Promise<void>
  rescheduleBooking(id: string, start: Date): Promise<void>
  /**
   * Books for a customer. The minimum notice does not apply, but the time must
   * be free like any other. Answers with the new booking's id.
   */
  createOwnerBooking(booking: OwnerNewBooking): Promise<string>
  /** Only once the booking has started. Null takes the answer back. */
  setAttendance(id: string, attendance: Attendance): Promise<void>
  /** The latest booking first. */
  listCustomers(): Promise<OwnerCustomer[]>
  getGoal(): Promise<Goal | null>
  /** Null removes the goal. */
  saveGoal(goal: Goal | null): Promise<void>
  listAllServices(): Promise<Service[]>
  createService(input: ServiceInput): Promise<Service>
  updateService(id: string, input: ServiceInput): Promise<Service>
  listProfessionals(): Promise<Professional[]>
  createProfessional(input: ProfessionalInput): Promise<Professional>
  /** Refuses to deactivate someone with upcoming bookings, or the last active person. */
  updateProfessional(id: string, input: ProfessionalInput): Promise<Professional>
  getOwnerSchedule(): Promise<OwnerSchedule>
  saveWorkingHours(hours: WorkingHours[]): Promise<void>
  saveBookingRules(rules: BookingRules): Promise<void>
  addBlockedDate(blocked: BlockedDate): Promise<void>
  removeBlockedDate(date: DateString): Promise<void>
}

/**
 * "Minha conta". Every call needs a signed-in customer and only ever sees
 * that customer's own bookings.
 */
export interface CustomerApi {
  getMyProfile(): Promise<Customer>
  /**
   * Sets the profile photo, or removes it with null. Takes an image already
   * cropped and shrunk on the device; answers with the new photo's address.
   */
  setMyPhoto(photo: Blob | null): Promise<string | null>
  listMyBookings(): Promise<CustomerBooking[]>
  cancelMyBooking(id: string): Promise<void>
}

/** The whole back end, as the app sees it. */
export type Api = BookingApi & AuthApi & OwnerApi & CustomerApi

/** The time is no longer free: usually someone else booked it first. */
export class SlotUnavailableError extends Error {
  constructor() {
    super('This time slot is not available')
    this.name = 'SlotUnavailableError'
  }
}

/** The request itself is wrong, for example a missing customer name. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export class WrongCredentialsError extends Error {
  constructor() {
    super('Wrong e-mail or password')
    this.name = 'WrongCredentialsError'
  }
}

/** Signed in, but with an account that may not do this (a customer in the panel). */
export class NotAllowedError extends Error {
  constructor() {
    super('This account cannot do this')
    this.name = 'NotAllowedError'
  }
}

/** The account exists, but its e-mail address has not been confirmed yet. */
export class EmailNotConfirmedError extends Error {
  constructor() {
    super('Confirm your e-mail before signing in')
    this.name = 'EmailNotConfirmedError'
  }
}

/** Too many attempts in a short time; the back end asks to wait. */
export class TooManyAttemptsError extends Error {
  constructor() {
    super('Too many attempts, try again in a minute')
    this.name = 'TooManyAttemptsError'
  }
}

/** The new password is the one the account already has. */
export class SamePasswordError extends Error {
  constructor() {
    super('The new password must be different from the current one')
    this.name = 'SamePasswordError'
  }
}

export class EmailTakenError extends Error {
  constructor() {
    super('There is already an account with this e-mail')
    this.name = 'EmailTakenError'
  }
}

/** A call that needs an account was made without signing in. */
export class NotSignedInError extends Error {
  constructor() {
    super('Sign in to do this')
    this.name = 'NotSignedInError'
  }
}

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'NotFoundError'
  }
}

/** The professional still has upcoming bookings, so they cannot be deactivated yet. */
export class ProfessionalHasBookingsError extends Error {
  constructor() {
    super('This professional has upcoming bookings')
    this.name = 'ProfessionalHasBookingsError'
  }
}

/** A business needs at least one active professional to take bookings. */
export class LastProfessionalError extends Error {
  constructor() {
    super('At least one professional must stay active')
    this.name = 'LastProfessionalError'
  }
}
