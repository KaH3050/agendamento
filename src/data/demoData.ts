import { DEMO_CLINIC_LOGIN, DEMO_CUSTOMER_LOGIN, DEMO_LOGIN } from './demoLogins'
import { addDays, dateIn, parseTime, weekdayOf, zonedTimeToUtc } from '../scheduling/time'
import type { BookingRules } from '../scheduling/bookingRules'
import type { BookingStatus, DateString, WorkingHours } from '../scheduling/types'
import type {
  Attendance,
  BlockedDate,
  Business,
  Contact,
  Customer,
  Goal,
  Professional,
  Role,
  Service,
} from './types'

/**
 * The fictional businesses, accounts and bookings of the demo. They only
 * exist in the browser's memory; Supabase replaces them in step 5.
 */

/** A booking as the mock "database" stores it. */
export interface StoredBooking {
  id: string
  businessId: string
  serviceId: string
  /** Whose agenda it is on. */
  professionalId: string
  start: Date
  end: Date
  customer: Contact
  status: BookingStatus
  attendance?: Attendance
  /** The price when it was booked. Left out, it is the service's own. */
  priceCents?: number
  cancelToken: string
  /** The customer account that made it, when the customer was signed in. */
  accountId?: string
  /** Only for the business's owner. See booking/note.ts. */
  note?: string
}

/** An account as the mock stores it. Supabase Auth keeps only a hash of the password. */
export interface StoredAccount {
  userId: string
  email: string
  password: string
  role: Role
  /** Owners only: the one business they run. */
  businessId?: string
  /** Customers only: the details used to fill the booking form. */
  profile?: Customer
  /** The profile photo, as the image itself (a data URL) in this mock. */
  photoUrl?: string
}

const TIME_ZONE = 'America/Sao_Paulo'

// ---------- Barbearia Exemplo ----------

export const DEMO_BUSINESS: Business = {
  id: 'business-1',
  slug: 'barbearia-exemplo',
  name: 'Barbearia Exemplo',
  category: 'Barbearia',
  address: 'Rua Exemplo, 120, São Paulo, SP',
  timeZone: TIME_ZONE,
  tagline: 'Corte na tesoura e na máquina, barba na toalha quente.',
  logoUrl: '/logos/barbearia.svg',
  coverUrl: '/covers/barbearia.webp',
  theme: 'barbearia',
}

export const DEMO_SERVICES: Service[] = [
  { id: 'haircut', name: 'Corte', durationMin: 30, priceCents: 4000 },
  { id: 'beard', name: 'Barba', durationMin: 30, priceCents: 3000 },
  { id: 'haircut-beard', name: 'Corte e barba', durationMin: 60, priceCents: 6500 },
  { id: 'kids', name: 'Corte infantil', durationMin: 30, priceCents: 3500 },
].map((service) => ({ ...service, businessId: DEMO_BUSINESS.id, active: true }))

const BARBERSHOP_WEEKDAY = {
  opens: '09:00',
  closes: '19:00',
  breakStart: '12:00',
  breakEnd: '13:00',
}

export const DEMO_WORKING_HOURS: WorkingHours[] = [
  { weekday: 2, ...BARBERSHOP_WEEKDAY },
  { weekday: 3, ...BARBERSHOP_WEEKDAY },
  { weekday: 4, ...BARBERSHOP_WEEKDAY },
  { weekday: 5, ...BARBERSHOP_WEEKDAY },
  { weekday: 6, opens: '08:00', closes: '17:00' },
]

export const DEMO_BLOCKED_DATES: BlockedDate[] = [
  { date: '2026-12-25', reason: 'Natal' },
  { date: '2027-01-01', reason: 'Ano-novo' },
]

// ---------- Clínica Sorriso ----------

export const DEMO_CLINIC: Business = {
  id: 'business-2',
  slug: 'clinica-sorriso',
  name: 'Clínica Sorriso',
  category: 'Odontologia',
  address: 'Avenida Exemplo, 455, sala 12, São Paulo, SP',
  timeZone: TIME_ZONE,
  tagline: 'Clínica geral e estética dental, com atendimento sem pressa.',
  logoUrl: '/logos/clinica.svg',
  coverUrl: '/covers/clinica.webp',
  theme: 'clinica',
}

const CLINIC_SERVICES: Service[] = [
  {
    id: 'clinic-checkup',
    name: 'Consulta de avaliação',
    durationMin: 30,
    priceCents: 12000,
  },
  { id: 'clinic-cleaning', name: 'Limpeza', durationMin: 60, priceCents: 25000 },
  { id: 'clinic-filling', name: 'Restauração', durationMin: 60, priceCents: 30000 },
  {
    id: 'clinic-whitening',
    name: 'Clareamento, sessão',
    durationMin: 90,
    priceCents: 60000,
  },
].map((service) => ({ ...service, businessId: DEMO_CLINIC.id, active: true }))

const CLINIC_WEEKDAY = {
  opens: '08:00',
  closes: '18:00',
  breakStart: '12:00',
  breakEnd: '13:30',
}

const CLINIC_WORKING_HOURS: WorkingHours[] = [1, 2, 3, 4, 5].map((weekday) => ({
  weekday: weekday as WorkingHours['weekday'],
  ...CLINIC_WEEKDAY,
}))

// ---------- Everything the mock starts with ----------

/** One business with what it starts with in the demo. */
export interface DemoBusinessSeed {
  business: Business
  owner: { userId: string; email: string; password: string }
  services: Service[]
  /** Fictional people who attend, in the order customers see them. */
  professionals: Professional[]
  workingHours: WorkingHours[]
  blockedDates: BlockedDate[]
  rules: BookingRules
  goal: Goal | null
  /**
   * The times of a full day, none overlapping. Each open day gets some of
   * them: `busy` is the chance, from 0 to 1, that a time is taken.
   */
  pattern: { time: string; serviceId: string; professionalId: string; busy: number }[]
  /** Weekdays (0 = Sunday) with more or fewer people than usual. */
  rush: Partial<Record<number, number>>
  /** Fictional people for the pattern above. Each one has one phone number. */
  people: string[]
  /** A time the pattern leaves free, used for the demo customer's bookings. */
  customerSlot: {
    time: string
    serviceId: string
    professionalId: string
    daysAhead: number
  }
}

const LAST_NAMES =
  'Lima Souza Alves Martins Pereira Nunes Barros Moreira Castro Pinto Teixeira Freire Campos'

/** 80 made-up names: first and last names walk at different paces, so none repeats. */
function people(firstNames: string): string[] {
  const first = firstNames.split(' ')
  const last = LAST_NAMES.split(' ')
  return Array.from(
    { length: 80 },
    (_, i) => `${first[i % first.length]} ${last[i % last.length]}`,
  )
}

export const DEMO_SEEDS: DemoBusinessSeed[] = [
  {
    business: DEMO_BUSINESS,
    owner: { userId: 'owner-1', ...DEMO_LOGIN },
    services: DEMO_SERVICES,
    professionals: [
      {
        id: 'pro-joao',
        name: 'João Ribeiro',
        specialty: 'Barbeiro, especialista em degradê',
        bio: 'Nove anos de tesoura e máquina. Gosta de cortes clássicos com acabamento bem marcado.',
        photoUrl: '/team/pro-joao.webp',
        portraitUrl: '/team/pro-joao-portrait.webp',
      },
      {
        id: 'pro-pedro',
        name: 'Pedro Santos',
        specialty: 'Barbeiro, cortes infantis e cacheados',
        bio: 'Paciente com os pequenos e craque em cabelo cacheado. Explica cada passo antes de começar.',
        photoUrl: '/team/pro-pedro.webp',
        portraitUrl: '/team/pro-pedro-portrait.webp',
      },
    ].map((p) => ({ ...p, businessId: DEMO_BUSINESS.id, active: true })),
    workingHours: DEMO_WORKING_HOURS,
    blockedDates: DEMO_BLOCKED_DATES,
    // Walk-in friendly: book up to an hour before, no gap between clients.
    rules: { minNoticeMin: 60, bufferMin: 0 },
    goal: { kind: 'revenue', target: 750000 },
    pattern: [
      { time: '09:00', serviceId: 'haircut', professionalId: 'pro-joao', busy: 0.45 },
      { time: '10:00', serviceId: 'haircut', professionalId: 'pro-joao', busy: 0.8 },
      { time: '10:30', serviceId: 'beard', professionalId: 'pro-joao', busy: 0.7 },
      { time: '13:30', serviceId: 'haircut', professionalId: 'pro-joao', busy: 0.35 },
      {
        time: '14:00',
        serviceId: 'haircut-beard',
        professionalId: 'pro-joao',
        busy: 0.6,
      },
      { time: '15:30', serviceId: 'beard', professionalId: 'pro-joao', busy: 0.65 },
      { time: '16:30', serviceId: 'haircut', professionalId: 'pro-joao', busy: 0.8 },
      {
        time: '17:00',
        serviceId: 'haircut-beard',
        professionalId: 'pro-joao',
        busy: 0.9,
      },
      { time: '18:00', serviceId: 'haircut', professionalId: 'pro-joao', busy: 0.95 },
      { time: '18:30', serviceId: 'beard', professionalId: 'pro-joao', busy: 0.7 },
      { time: '09:30', serviceId: 'kids', professionalId: 'pro-pedro', busy: 0.4 },
      { time: '10:00', serviceId: 'kids', professionalId: 'pro-pedro', busy: 0.7 },
      { time: '11:00', serviceId: 'haircut', professionalId: 'pro-pedro', busy: 0.6 },
      { time: '13:00', serviceId: 'haircut', professionalId: 'pro-pedro', busy: 0.3 },
      { time: '14:30', serviceId: 'haircut', professionalId: 'pro-pedro', busy: 0.45 },
      { time: '16:00', serviceId: 'haircut', professionalId: 'pro-pedro', busy: 0.75 },
      { time: '16:30', serviceId: 'kids', professionalId: 'pro-pedro', busy: 0.6 },
      { time: '17:30', serviceId: 'haircut', professionalId: 'pro-pedro', busy: 0.9 },
      {
        time: '18:00',
        serviceId: 'haircut-beard',
        professionalId: 'pro-pedro',
        busy: 0.75,
      },
    ],
    // Fridays and Saturdays fill up; Tuesdays are slow.
    rush: { 2: 0.7, 5: 1.15, 6: 1.25 },
    people: people(
      'Carlos Rafael Bruno Diego Lucas Gustavo Felipe Thiago André Marcelo Vinícius Leandro Eduardo Renato Caio Igor Danilo',
    ),
    customerSlot: {
      time: '11:00',
      serviceId: 'haircut',
      professionalId: 'pro-joao',
      daysAhead: 2,
    },
  },
  {
    business: DEMO_CLINIC,
    owner: { userId: 'owner-2', ...DEMO_CLINIC_LOGIN },
    services: CLINIC_SERVICES,
    professionals: [
      {
        id: 'pro-ana',
        name: 'Dra. Ana Lima',
        specialty: 'Cirurgiã-dentista, clínica geral',
        bio: 'Cuida de prevenção e restaurações. Atende com calma quem tem receio de dentista.',
        photoUrl: '/team/pro-ana.webp',
        portraitUrl: '/team/pro-ana-portrait.webp',
      },
      {
        id: 'pro-paulo',
        name: 'Dr. Paulo Freitas',
        specialty: 'Cirurgião-dentista, estética dental',
        bio: 'Faz clareamentos e restaurações estéticas. Mostra o plano de tratamento antes de cada sessão.',
        photoUrl: '/team/pro-paulo.webp',
        portraitUrl: '/team/pro-paulo-portrait.webp',
      },
    ].map((p) => ({ ...p, businessId: DEMO_CLINIC.id, active: true })),
    workingHours: CLINIC_WORKING_HOURS,
    blockedDates: DEMO_BLOCKED_DATES,
    // A day ahead, and 10 minutes after each patient to get the room ready.
    rules: { minNoticeMin: 24 * 60, bufferMin: 10 },
    goal: { kind: 'visits', target: 130 },
    pattern: [
      {
        time: '08:00',
        serviceId: 'clinic-checkup',
        professionalId: 'pro-ana',
        busy: 0.5,
      },
      {
        time: '09:00',
        serviceId: 'clinic-cleaning',
        professionalId: 'pro-ana',
        busy: 0.8,
      },
      {
        time: '10:30',
        serviceId: 'clinic-filling',
        professionalId: 'pro-ana',
        busy: 0.65,
      },
      {
        time: '14:00',
        serviceId: 'clinic-checkup',
        professionalId: 'pro-ana',
        busy: 0.6,
      },
      {
        time: '15:00',
        serviceId: 'clinic-filling',
        professionalId: 'pro-ana',
        busy: 0.55,
      },
      {
        time: '17:00',
        serviceId: 'clinic-cleaning',
        professionalId: 'pro-ana',
        busy: 0.8,
      },
      {
        time: '08:00',
        serviceId: 'clinic-cleaning',
        professionalId: 'pro-paulo',
        busy: 0.55,
      },
      {
        time: '10:00',
        serviceId: 'clinic-whitening',
        professionalId: 'pro-paulo',
        busy: 0.5,
      },
      {
        time: '14:00',
        serviceId: 'clinic-cleaning',
        professionalId: 'pro-paulo',
        busy: 0.6,
      },
      {
        time: '15:30',
        serviceId: 'clinic-checkup',
        professionalId: 'pro-paulo',
        busy: 0.45,
      },
      {
        time: '16:30',
        serviceId: 'clinic-whitening',
        professionalId: 'pro-paulo',
        busy: 0.4,
      },
    ],
    rush: { 1: 1.15, 5: 0.75 },
    people: people(
      'Mariana Juliana Paulo Fernanda Camila Patrícia Roberto Beatriz Larissa Sônia Ricardo Aline Cláudia Marcos Débora Helena Vera',
    ),
    customerSlot: {
      time: '16:30',
      serviceId: 'clinic-checkup',
      professionalId: 'pro-ana',
      daysAhead: 4,
    },
  },
]

/** The fictional customer account of the demo, with bookings at both businesses. */

const DEMO_CUSTOMER: Customer = {
  name: 'Cliente Demonstração',
  phone: '11900000099',
  email: DEMO_CUSTOMER_LOGIN.email,
}

export function demoAccounts(): StoredAccount[] {
  return [
    ...DEMO_SEEDS.map((seed): StoredAccount => ({
      ...seed.owner,
      role: 'owner',
      businessId: seed.business.id,
    })),
    {
      userId: 'customer-demo',
      role: 'customer',
      ...DEMO_CUSTOMER_LOGIN,
      profile: { ...DEMO_CUSTOMER },
    },
  ]
}

function isOpenOn(seed: DemoBusinessSeed, date: DateString): boolean {
  return (
    seed.workingHours.some((h) => h.weekday === weekdayOf(date)) &&
    !seed.blockedDates.some((b) => b.date === date)
  )
}

/** The nearest open day, walking from `date` one day at a time in `step` direction. */
function nearestOpenDay(seed: DemoBusinessSeed, date: DateString, step: 1 | -1) {
  let day = date
  while (!isOpenOn(seed, day)) day = addDays(day, step)
  return day
}

function bookingAt(
  seed: DemoBusinessSeed,
  date: DateString,
  time: string,
  serviceId: string,
  professionalId: string,
  customer: Contact,
): StoredBooking {
  const service = seed.services.find((s) => s.id === serviceId)!
  const start = parseTime(time)
  return {
    id: `demo-${professionalId}-${date}-${time}`,
    businessId: seed.business.id,
    serviceId,
    professionalId,
    start: zonedTimeToUtc(date, start, seed.business.timeZone),
    end: zonedTimeToUtc(date, start + service.durationMin, seed.business.timeZone),
    customer,
    status: 'confirmed',
    cancelToken: `demo-token-${professionalId}-${date}-${time}`,
  }
}

/**
 * A number from 0 to 1 that looks random but is always the same for the same
 * text (the FNV-1a hash), so the demo does not change on every visit.
 */
function chance(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  }
  // FNV changes little in its high bits for similar texts, so mix them again.
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d)
  return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32
}

/** "Sônia Pinto" → "sonia.pinto" */
function plainName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(' ', '.')
}

const HISTORY_DAYS = 92
const DAYS_AHEAD = 14
/** Yesterday was recorded as a rule; the last few are left for the owner to confirm. */
const LEFT_TO_CONFIRM = 0.06

/**
 * Fills about three months back and two weeks ahead of every business, and
 * gives the demo customer an upcoming booking at each and one in the past.
 */
export function demoBookings(): StoredBooking[] {
  const bookings: StoredBooking[] = []
  const now = new Date()

  DEMO_SEEDS.forEach((seed, seedIndex) => {
    const { timeZone } = seed.business
    const today = dateIn(now, timeZone)
    const { time, serviceId, professionalId, daysAhead } = seed.customerSlot
    const forCustomer = (date: DateString) => ({
      ...bookingAt(seed, date, time, serviceId, professionalId, { ...DEMO_CUSTOMER }),
      accountId: 'customer-demo',
    })
    const customerDays = [nearestOpenDay(seed, addDays(today, daysAhead), 1)]
    if (seedIndex === 0) {
      customerDays.push(nearestOpenDay(seed, addDays(today, -3), -1))
    }
    bookings.push(...customerDays.map(forCustomer))

    for (let offset = -HISTORY_DAYS; offset < DAYS_AHEAD; offset++) {
      const date = addDays(today, offset)
      if (!isOpenOn(seed, date)) continue
      const hours = seed.workingHours.find((h) => h.weekday === weekdayOf(date))!
      // The further ahead, the fewer people have booked yet.
      const fill = (seed.rush[weekdayOf(date)] ?? 1) * (offset > 0 ? 1 - offset / 20 : 1)

      const hereToday = new Set<number>()
      for (const { time, serviceId, professionalId, busy } of seed.pattern) {
        const key = `${date} ${time} ${professionalId}`
        if (chance(key) > busy * fill) continue
        // Some come more often than others, but nobody twice on the same day.
        let person = Math.floor(chance(`who ${key}`) ** 1.25 * seed.people.length)
        while (hereToday.has(person)) person = (person + 1) % seed.people.length
        hereToday.add(person)
        const name = seed.people[person]
        const booking = bookingAt(seed, date, time, serviceId, professionalId, {
          name,
          phone: `119${seedIndex + 1}${String(person + 1).padStart(7, '0')}`,
          email: `${plainName(name)}@example.com`,
        })
        if (booking.end > zonedTimeToUtc(date, parseTime(hours.closes), timeZone))
          continue

        const luck = chance(`came ${key}`)
        if (luck < 0.07) booking.status = 'cancelled'
        else if (booking.end <= now) {
          if (luck < 0.14) booking.attendance = 'missed'
          else if (offset < -2 || luck < 1 - LEFT_TO_CONFIRM)
            booking.attendance = 'attended'
        }
        bookings.push(booking)
      }
    }
  })
  return bookings
}

export { DEMO_CLINIC_LOGIN, DEMO_CUSTOMER_LOGIN, DEMO_LOGIN }
