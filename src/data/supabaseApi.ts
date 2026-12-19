import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { normalizeCustomer, validateContact, validateCustomer } from '../booking/customer'
import { isValidBookingRules } from '../scheduling/bookingRules'
import { isDateString } from '../scheduling/time'
import type { WorkingHours } from '../scheduling/types'
import { validateWorkingHours } from '../scheduling/workingHours'
import {
  normalizeProfessionalInput,
  validateProfessionalInput,
} from './professionalInput'
import { isValidGoal } from './goalInput'
import { validateServiceInput } from './serviceInput'
import {
  EmailNotConfirmedError,
  EmailTakenError,
  LastProfessionalError,
  NotAllowedError,
  NotFoundError,
  NotSignedInError,
  ProfessionalHasBookingsError,
  SamePasswordError,
  SlotUnavailableError,
  TooManyAttemptsError,
  ValidationError,
  WrongCredentialsError,
  type Api,
  type BookingDetails,
  type Business,
  type CustomerBooking,
  type Goal,
  type OwnerBooking,
  type Professional,
  type ProfessionalInput,
  type PublicProfessional,
  type Role,
  type Service,
  type ServiceInput,
  type Session,
} from './types'

// ---------- Rows as the database returns them ----------

const BUSINESS_COLUMNS =
  'id, slug, name, category, address, time_zone, tagline, logo_url, cover_url, theme'
const SERVICE_COLUMNS = 'id, business_id, name, duration_min, price_cents, active'
const PROFESSIONAL_COLUMNS =
  'id, business_id, name, specialty, bio, photo_url, portrait_url, active'

interface BusinessRow {
  id: string
  slug: string
  name: string
  category: string
  address: string
  time_zone: string
  tagline: string | null
  logo_url: string | null
  cover_url: string | null
  theme: Business['theme'] | null
}

interface ServiceRow {
  id: string
  business_id: string
  name: string
  duration_min: number
  price_cents: number
  active: boolean
}

interface ProfessionalRow {
  id: string
  business_id: string
  name: string
  specialty: string
  bio: string
  photo_url: string | null
  portrait_url: string | null
  active: boolean
}

/** The most rows one request to Supabase can answer with. */
const PAGE_SIZE = 1000

interface OwnerBookingRow {
  id: string
  status: OwnerBooking['status']
  attendance: OwnerBooking['attendance']
  start_at: string
  end_at: string
  price_cents: number
  customer_name: string
  customer_phone: string
  customer_email: string | null
  service: { id: string; name: string; duration_min: number }
  professional: { id: string; name: string }
  booking_notes: { note: string } | { note: string }[] | null
}

interface OwnerCustomerRow {
  phone: string
  name: string
  email: string | null
  visits: number
  missed: number
  spent_cents: number
  last_visit: string | null
  next_visit: string | null
  favorite_service: string | null
}

/** Dates travel as text in JSON; the app works with Date objects. */
interface DetailsJson extends Omit<BookingDetails, 'start' | 'end'> {
  start: string
  end: string
}

// ---------- Turning rows into the app's shapes ----------

/** The database says null for "nothing"; the app's types say undefined. */
function optional<T>(value: T | null): T | undefined {
  return value ?? undefined
}

function toBusiness(row: BusinessRow): Business {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    address: row.address,
    timeZone: row.time_zone,
    tagline: optional(row.tagline),
    logoUrl: optional(row.logo_url),
    coverUrl: optional(row.cover_url),
    theme: optional(row.theme),
  }
}

function toService(row: ServiceRow): Service {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    durationMin: row.duration_min,
    priceCents: row.price_cents,
    active: row.active,
  }
}

function toProfessional(row: ProfessionalRow): Professional {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    specialty: row.specialty,
    bio: row.bio,
    photoUrl: optional(row.photo_url),
    portraitUrl: optional(row.portrait_url),
    active: row.active,
  }
}

function toDetails(json: DetailsJson): BookingDetails {
  return { ...json, start: new Date(json.start), end: new Date(json.end) }
}

/** "09:00:00" from Postgres → "09:00" for the app. */
const hhmm = (time: string | null) => (time ? time.slice(0, 5) : undefined)

function toWorkingHours(row: {
  weekday: number
  opens: string
  closes: string
  break_start?: string | null
  break_end?: string | null
  breakStart?: string | null
  breakEnd?: string | null
}): WorkingHours {
  const hours: WorkingHours = {
    weekday: row.weekday as WorkingHours['weekday'],
    opens: hhmm(row.opens)!,
    closes: hhmm(row.closes)!,
  }
  const breakStart = hhmm(row.break_start ?? row.breakStart ?? null)
  const breakEnd = hhmm(row.break_end ?? row.breakEnd ?? null)
  if (breakStart && breakEnd) Object.assign(hours, { breakStart, breakEnd })
  return hours
}

// ---------- Errors ----------

interface DatabaseError {
  message: string
  code?: string
}

/**
 * The database functions raise short codes ("slot_unavailable"); RLS and
 * privileges answer with Postgres codes. Both become the app's own errors,
 * so the pages handle Supabase exactly as they handle the mock.
 */
function toAppError(error: DatabaseError): Error {
  switch (error.message) {
    case 'slot_unavailable':
      return new SlotUnavailableError()
    case 'invalid_input':
      return new ValidationError('Invalid input')
    case 'not_found':
      return new NotFoundError('Record')
    case 'not_allowed':
      return new NotAllowedError()
    case 'professional_has_bookings':
      return new ProfessionalHasBookingsError()
    case 'last_professional':
      return new LastProfessionalError()
  }
  if (error.code === '42501') return new NotAllowedError() // permission denied
  if (error.code === '23514' || error.code === '22P02') {
    return new ValidationError(error.message) // a check constraint or a bad value
  }
  return new Error(error.message)
}

/** Unwraps a Supabase answer: the data, or the matching app error. */
function check<T>(result: { data: T; error: DatabaseError | null }): T {
  if (result.error) throw toAppError(result.error)
  return result.data
}

// ---------- The API ----------

export interface SupabaseApiOptions {
  url: string
  /** The publishable (anon) key. Safe in the browser: RLS decides what it can do. */
  key: string
}

/** The same Api as the mock, backed by Supabase Auth, Postgres and Storage. */
export function createSupabaseApi({ url, key }: SupabaseApiOptions): Api {
  const supabase: SupabaseClient = createClient(url, key)

  /** The role and business live in public.profiles, which RLS lets each person read. */
  async function profileOf(user: User) {
    const { data } = await supabase
      .from('profiles')
      .select('role, business_id')
      .eq('user_id', user.id)
      .maybeSingle()
    return data as { role: Role; business_id: string | null } | null
  }

  async function sessionOf(user: User | null | undefined): Promise<Session | null> {
    if (!user) return null
    const profile = await profileOf(user)
    if (!profile) return null
    const photoUrl = user.user_metadata?.avatar_url as string | undefined
    return {
      userId: user.id,
      email: user.email ?? '',
      role: profile.role,
      ...(photoUrl && { photoUrl }),
    }
  }

  async function currentUser(): Promise<User> {
    const { data } = await supabase.auth.getUser()
    if (!data.user) throw new NotSignedInError()
    return data.user
  }

  /** The signed-in owner's business id. Every owner call starts here. */
  async function myBusinessId(): Promise<string> {
    const profile = await profileOf(await currentUser())
    if (profile?.role !== 'owner' || !profile.business_id) throw new NotAllowedError()
    return profile.business_id
  }

  function assertValidService(input: ServiceInput) {
    if (Object.keys(validateServiceInput(input)).length > 0) {
      throw new ValidationError('Invalid service')
    }
  }

  function assertValidProfessional(input: ProfessionalInput) {
    if (Object.keys(validateProfessionalInput(input)).length > 0) {
      throw new ValidationError('Invalid professional')
    }
  }

  /** Removes a photo the account no longer uses. Failing here is not worth an error. */
  async function removeOldPhoto(oldUrl: string | undefined) {
    const marker = '/storage/v1/object/public/avatars/'
    if (!oldUrl?.includes(marker)) return
    await supabase.storage.from('avatars').remove([oldUrl.split(marker)[1]])
  }

  return {
    // ---------- Public ----------

    async listBusinesses() {
      const rows = check(
        await supabase.from('businesses').select(BUSINESS_COLUMNS).order('created_at'),
      )
      return (rows as BusinessRow[]).map(toBusiness)
    },

    async getBusinessBySlug(slug) {
      const row = check(
        await supabase
          .from('businesses')
          .select(BUSINESS_COLUMNS)
          .eq('slug', slug)
          .maybeSingle(),
      )
      return row ? toBusiness(row as BusinessRow) : null
    },

    async listActiveServices(businessId) {
      const rows = check(
        await supabase
          .from('services')
          .select(SERVICE_COLUMNS)
          .eq('business_id', businessId)
          .eq('active', true)
          .order('sort_order'),
      )
      return (rows as ServiceRow[]).map(toService)
    },

    async listAllActiveServices() {
      const rows = check(
        await supabase
          .from('services')
          .select(SERVICE_COLUMNS)
          .eq('active', true)
          .order('sort_order'),
      )
      return (rows as ServiceRow[]).map(toService)
    },

    async listActiveProfessionals(businessId) {
      const rows = check(
        await supabase
          .from('professionals')
          .select(PROFESSIONAL_COLUMNS)
          .eq('business_id', businessId)
          .eq('active', true)
          .order('sort_order'),
      )
      return (rows as ProfessionalRow[]).map((row): PublicProfessional => {
        const {
          businessId: _business,
          active: _active,
          ...publicFields
        } = toProfessional(row)
        return publicFields
      })
    },

    async getSchedule(businessId) {
      const json = check(
        await supabase.rpc('get_schedule', { p_business_id: businessId }),
      ) as {
        workingHours: Parameters<typeof toWorkingHours>[0][]
        blockedDates: string[]
        rules: { minNoticeMin: number; bufferMin: number }
      } | null
      if (!json) throw new NotFoundError('Business')
      return {
        workingHours: json.workingHours.map(toWorkingHours),
        blockedDates: json.blockedDates,
        rules: json.rules,
      }
    },

    async listBusyTimes(businessId, from, to) {
      const rows = check(
        await supabase.rpc('busy_times', {
          p_business_id: businessId,
          p_from: from.toISOString(),
          p_to: to.toISOString(),
        }),
      ) as { start_at: string; end_at: string; professional_id: string }[]
      return rows.map((row) => ({
        start: new Date(row.start_at),
        end: new Date(row.end_at),
        status: 'confirmed' as const,
        professionalId: row.professional_id,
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
      if (Object.keys(validateCustomer(customer)).length > 0) {
        throw new ValidationError('Invalid customer details')
      }
      const { name, phone, email } = normalizeCustomer(customer)
      const token = check(
        await supabase.rpc('create_booking', {
          p_business_id: businessId,
          p_service_id: serviceId,
          p_start: start.toISOString(),
          p_name: name,
          p_phone: phone,
          p_email: email,
          p_professional_id: professionalId ?? null,
          p_note: note ?? null,
        }),
      ) as string
      return { cancelToken: token }
    },

    async getBookingByToken(token) {
      const { data, error } = await supabase.rpc('get_booking_by_token', {
        p_token: token,
      })
      // A link that is not even a uuid is simply a link to nothing.
      if (error?.code === '22P02') return null
      if (error) throw toAppError(error)
      return data ? toDetails(data as DetailsJson) : null
    },

    async cancelBooking(token) {
      check(await supabase.rpc('cancel_booking_by_token', { p_token: token }))
    },

    // ---------- Auth ----------

    async getSession() {
      const { data } = await supabase.auth.getSession()
      return sessionOf(data.session?.user)
    },

    async signIn(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })
      if (error?.code === 'email_not_confirmed') throw new EmailNotConfirmedError()
      if (error?.status === 429) throw new TooManyAttemptsError()
      // Same error for an unknown e-mail and a wrong password.
      if (error || !data.user) throw new WrongCredentialsError()
      const session = await sessionOf(data.user)
      if (!session) throw new WrongCredentialsError()
      return session
    },

    async signUp({ password, ...details }) {
      if (Object.keys(validateCustomer(details)).length > 0 || password.length < 8) {
        throw new ValidationError('Invalid account details')
      }
      const profile = normalizeCustomer(details)
      const { data, error } = await supabase.auth.signUp({
        email: profile.email,
        password,
        // Read by the database trigger that creates the customer's profile.
        options: { data: { name: profile.name, phone: profile.phone } },
      })
      if (error) {
        if (error.code === 'user_already_exists') throw new EmailTakenError()
        // Each sign-up sends an e-mail, and Supabase limits how many per hour.
        if (error.status === 429) throw new TooManyAttemptsError()
        throw new Error(error.message)
      }
      // With e-mail confirmation on, Supabase answers without a session and
      // with no identities for an e-mail that already has an account.
      if (data.user && data.user.identities?.length === 0) throw new EmailTakenError()
      // No session yet: the project asks new accounts to confirm their e-mail first.
      if (!data.session) return null
      return sessionOf(data.session.user)
    },

    async signOut() {
      const { error } = await supabase.auth.signOut()
      if (error) throw new Error(error.message)
    },

    async requestPasswordReset(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        // Must be on the project's list of allowed redirect addresses.
        { redirectTo: `${window.location.origin}/nova-senha` },
      )
      if (error?.status === 429) throw new TooManyAttemptsError()
      if (error) throw new Error(error.message)
    },

    async updatePassword(password) {
      if (password.length < 8) throw new ValidationError('Password too short')
      const { error } = await supabase.auth.updateUser({ password })
      if (!error) return
      if (error.code === 'same_password') throw new SamePasswordError()
      if (error.code === 'weak_password') throw new ValidationError(error.message)
      if (error.status === 429) throw new TooManyAttemptsError()
      if (error.name === 'AuthSessionMissingError') throw new NotSignedInError()
      throw new Error(error.message)
    },

    onAuthChange(listener) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        // Supabase asks not to call it again from inside this callback, so the
        // profile is read right after it returns.
        setTimeout(() => {
          sessionOf(session?.user).then(listener, () => listener(null))
        }, 0)
      })
      return () => data.subscription.unsubscribe()
    },

    // ---------- Customer ----------

    async getMyProfile() {
      const user = await currentUser()
      const row = check(
        await supabase
          .from('profiles')
          .select('role, name, phone, email')
          .eq('user_id', user.id)
          .single(),
      ) as { role: Role; name: string; phone: string; email: string }
      if (row.role !== 'customer') throw new NotAllowedError()
      return { name: row.name, phone: row.phone, email: row.email }
    },

    async setMyPhoto(photo) {
      const user = await currentUser()
      const oldUrl = user.user_metadata?.avatar_url as string | undefined
      let newUrl: string | null = null
      if (photo) {
        // A new name each time, so browsers never show a cached old photo.
        const extension = photo.type.split('/')[1]
        const path = `${user.id}/${crypto.randomUUID()}.${extension}`
        check(
          await supabase.storage
            .from('avatars')
            .upload(path, photo, { contentType: photo.type }),
        )
        newUrl = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
      }
      // Changing the user's metadata fires onAuthStateChange, which updates the top bar.
      const { error } = await supabase.auth.updateUser({ data: { avatar_url: newUrl } })
      if (error) throw new Error(error.message)
      await removeOldPhoto(oldUrl)
      return newUrl
    },

    async listMyBookings() {
      const rows = check(await supabase.rpc('my_bookings')) as (DetailsJson & {
        id: string
        cancelToken: string
      })[]
      return rows.map((row): CustomerBooking => ({
        ...toDetails(row),
        id: row.id,
        cancelToken: row.cancelToken,
      }))
    },

    async cancelMyBooking(id) {
      check(await supabase.rpc('cancel_my_booking', { p_id: id }))
    },

    // ---------- Owner ----------

    async getMyBusiness() {
      const id = await myBusinessId()
      const row = check(
        await supabase.from('businesses').select(BUSINESS_COLUMNS).eq('id', id).single(),
      )
      return toBusiness(row as BusinessRow)
    },

    async listBookings(from, to) {
      const id = await myBusinessId()
      const page = async (first: number) =>
        check(
          await supabase
            .from('bookings')
            .select(
              `id, status, attendance, start_at, end_at, price_cents,
               customer_name, customer_phone, customer_email,
               service:services (id, name, duration_min),
               professional:professionals (id, name),
               booking_notes (note)`,
            )
            .eq('business_id', id)
            .lt('start_at', to.toISOString())
            .gt('end_at', from.toISOString())
            // The id breaks ties, so no row is skipped or repeated between pages.
            .order('start_at')
            .order('id')
            .range(first, first + PAGE_SIZE - 1),
        ) as unknown as OwnerBookingRow[]

      // The API never answers with more than PAGE_SIZE rows, and says nothing
      // when it cuts the list. Two busy months can pass that, so keep asking.
      const rows = await page(0)
      for (let got = rows.length; got === PAGE_SIZE;) {
        const next = await page(rows.length)
        rows.push(...next)
        got = next.length
      }
      return rows.map((row): OwnerBooking => {
        // A one-to-one relation comes back as an object; be ready for a list too.
        const notes = row.booking_notes
        const note = Array.isArray(notes) ? notes[0]?.note : notes?.note
        return {
          id: row.id,
          status: row.status,
          attendance: row.attendance,
          start: new Date(row.start_at),
          end: new Date(row.end_at),
          customer: {
            name: row.customer_name,
            phone: row.customer_phone,
            email: optional(row.customer_email),
          },
          priceCents: row.price_cents,
          service: {
            id: row.service.id,
            name: row.service.name,
            durationMin: row.service.duration_min,
          },
          professional: { id: row.professional.id, name: row.professional.name },
          ...(note && { note }),
        }
      })
    },

    async cancelBookingById(id) {
      check(await supabase.rpc('owner_cancel_booking', { p_id: id }))
    },

    async rescheduleBooking(id, start) {
      check(
        await supabase.rpc('owner_reschedule_booking', {
          p_id: id,
          p_start: start.toISOString(),
        }),
      )
    },

    async createOwnerBooking({ serviceId, professionalId, start, customer }) {
      if (Object.keys(validateContact(customer)).length > 0) {
        throw new ValidationError('Invalid customer details')
      }
      return check(
        await supabase.rpc('owner_create_booking', {
          p_service_id: serviceId,
          p_professional_id: professionalId,
          p_start: start.toISOString(),
          p_name: customer.name,
          p_phone: customer.phone,
          p_email: customer.email ?? null,
        }),
      ) as string
    },

    async setAttendance(id, attendance) {
      check(
        await supabase.rpc('owner_set_attendance', {
          p_id: id,
          p_attendance: attendance,
        }),
      )
    },

    async listCustomers() {
      const rows = check(await supabase.rpc('owner_customers')) as OwnerCustomerRow[]
      return rows.map((row) => ({
        phone: row.phone,
        name: row.name,
        email: optional(row.email),
        visits: row.visits,
        missed: row.missed,
        spentCents: row.spent_cents,
        lastVisit: row.last_visit ? new Date(row.last_visit) : undefined,
        nextVisit: row.next_visit ? new Date(row.next_visit) : undefined,
        favoriteService: optional(row.favorite_service),
      }))
    },

    async getGoal() {
      return check(
        await supabase
          .from('business_goals')
          .select('kind, target')
          .eq('business_id', await myBusinessId())
          .maybeSingle(),
      ) as Goal | null
    },

    async saveGoal(goal) {
      const id = await myBusinessId()
      if (goal === null) {
        check(await supabase.from('business_goals').delete().eq('business_id', id))
        return
      }
      if (!isValidGoal(goal)) throw new ValidationError('Invalid goal')
      check(
        await supabase
          .from('business_goals')
          .upsert({ business_id: id, kind: goal.kind, target: goal.target }),
      )
    },

    async listAllServices() {
      const id = await myBusinessId()
      const rows = check(
        await supabase
          .from('services')
          .select(SERVICE_COLUMNS)
          .eq('business_id', id)
          .order('sort_order'),
      )
      return (rows as ServiceRow[]).map(toService)
    },

    async createService(input) {
      assertValidService(input)
      const id = await myBusinessId()
      const row = check(
        await supabase
          .from('services')
          .insert({
            business_id: id,
            name: input.name.trim(),
            duration_min: input.durationMin,
            price_cents: input.priceCents,
            active: input.active,
          })
          .select(SERVICE_COLUMNS)
          .single(),
      )
      return toService(row as ServiceRow)
    },

    async updateService(id, input) {
      assertValidService(input)
      const row = check(
        await supabase
          .from('services')
          .update({
            name: input.name.trim(),
            duration_min: input.durationMin,
            price_cents: input.priceCents,
            active: input.active,
          })
          .eq('id', id)
          .eq('business_id', await myBusinessId())
          .select(SERVICE_COLUMNS)
          .maybeSingle(),
      )
      if (!row) throw new NotFoundError('Service')
      return toService(row as ServiceRow)
    },

    async listProfessionals() {
      const id = await myBusinessId()
      const rows = check(
        await supabase
          .from('professionals')
          .select(PROFESSIONAL_COLUMNS)
          .eq('business_id', id)
          .order('sort_order'),
      )
      return (rows as ProfessionalRow[]).map(toProfessional)
    },

    async createProfessional(input) {
      assertValidProfessional(input)
      const id = await myBusinessId()
      const row = check(
        await supabase
          .from('professionals')
          .insert({ business_id: id, ...normalizeProfessionalInput(input) })
          .select(PROFESSIONAL_COLUMNS)
          .single(),
      )
      return toProfessional(row as ProfessionalRow)
    },

    async updateProfessional(id, input) {
      assertValidProfessional(input)
      const row = check(
        await supabase
          .from('professionals')
          .update(normalizeProfessionalInput(input))
          .eq('id', id)
          .eq('business_id', await myBusinessId())
          .select(PROFESSIONAL_COLUMNS)
          .maybeSingle(),
      )
      if (!row) throw new NotFoundError('Professional')
      return toProfessional(row as ProfessionalRow)
    },

    async getOwnerSchedule() {
      const id = await myBusinessId()
      const [hours, blocked, business] = await Promise.all([
        supabase
          .from('working_hours')
          .select('weekday, opens, closes, break_start, break_end')
          .eq('business_id', id)
          .order('weekday'),
        supabase
          .from('blocked_dates')
          .select('date, reason')
          .eq('business_id', id)
          .order('date'),
        supabase
          .from('businesses')
          .select('min_notice_min, buffer_min')
          .eq('id', id)
          .single(),
      ])
      const rules = check(business) as { min_notice_min: number; buffer_min: number }
      return {
        workingHours: (check(hours) as Parameters<typeof toWorkingHours>[0][]).map(
          toWorkingHours,
        ),
        blockedDates: check(blocked) as { date: string; reason: string }[],
        rules: { minNoticeMin: rules.min_notice_min, bufferMin: rules.buffer_min },
      }
    },

    async saveWorkingHours(hours) {
      if (Object.keys(validateWorkingHours(hours)).length > 0) {
        throw new ValidationError('Invalid working hours')
      }
      check(await supabase.rpc('save_working_hours', { p_hours: hours }))
    },

    async saveBookingRules(rules) {
      if (!isValidBookingRules(rules)) throw new ValidationError('Invalid booking rules')
      check(
        await supabase
          .from('businesses')
          .update({ min_notice_min: rules.minNoticeMin, buffer_min: rules.bufferMin })
          .eq('id', await myBusinessId()),
      )
    },

    async addBlockedDate({ date, reason }) {
      if (!isDateString(date) || reason.length > 80) {
        throw new ValidationError('Invalid blocked date')
      }
      const id = await myBusinessId()
      // Replaces the day if it is already there, with its new reason.
      check(
        await supabase
          .from('blocked_dates')
          .delete()
          .eq('business_id', id)
          .eq('date', date),
      )
      check(
        await supabase
          .from('blocked_dates')
          .insert({ business_id: id, date, reason: reason.trim() }),
      )
    },

    async removeBlockedDate(date) {
      const id = await myBusinessId()
      check(
        await supabase
          .from('blocked_dates')
          .delete()
          .eq('business_id', id)
          .eq('date', date),
      )
    },
  }
}
