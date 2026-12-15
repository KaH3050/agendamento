import { addDays, dateIn, parseTime, weekdayOf, zonedTimeToUtc } from '../scheduling/time'
import type { BookingRules } from '../scheduling/bookingRules'
import type { BookingStatus, DateString, WorkingHours } from '../scheduling/types'
import type {
  BlockedDate,
  Business,
  Customer,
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
  customer: Customer
  status: BookingStatus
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

export const DEMO_LOGIN = { email: 'dono@exemplo.com', password: 'demo1234' }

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

export const DEMO_CLINIC_LOGIN = { email: 'clinica@exemplo.com', password: 'demo1234' }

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
  /** Repeated on every open day of the next two weeks, so the agenda is not empty. */
  pattern: { time: string; serviceId: string; professionalId: string }[]
  /** Fictional people for the pattern above. */
  people: string[]
  /** A time the pattern leaves free, used for the demo customer's bookings. */
  customerSlot: {
    time: string
    serviceId: string
    professionalId: string
    daysAhead: number
  }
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
    pattern: [
      { time: '10:00', serviceId: 'haircut', professionalId: 'pro-joao' },
      { time: '14:00', serviceId: 'haircut-beard', professionalId: 'pro-joao' },
      { time: '15:30', serviceId: 'beard', professionalId: 'pro-joao' },
      { time: '10:00', serviceId: 'kids', professionalId: 'pro-pedro' },
      { time: '16:00', serviceId: 'haircut', professionalId: 'pro-pedro' },
    ],
    people: ['Carlos Lima', 'Rafael Souza', 'Bruno Alves', 'Diego Martins'],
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
    pattern: [
      { time: '09:00', serviceId: 'clinic-cleaning', professionalId: 'pro-ana' },
      { time: '14:00', serviceId: 'clinic-checkup', professionalId: 'pro-ana' },
      { time: '15:00', serviceId: 'clinic-filling', professionalId: 'pro-ana' },
      { time: '10:00', serviceId: 'clinic-whitening', professionalId: 'pro-paulo' },
      { time: '14:00', serviceId: 'clinic-cleaning', professionalId: 'pro-paulo' },
    ],
    people: ['Mariana Costa', 'Juliana Rocha', 'Paulo Mendes', 'Fernanda Dias'],
    customerSlot: {
      time: '16:30',
      serviceId: 'clinic-checkup',
      professionalId: 'pro-ana',
      daysAhead: 4,
    },
  },
]

/** The fictional customer account of the demo, with bookings at both businesses. */
export const DEMO_CUSTOMER_LOGIN = { email: 'cliente@exemplo.com', password: 'demo1234' }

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
  customer: Customer,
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
 * Fills the next two weeks of every business with a few bookings, and gives
 * the demo customer an upcoming booking at each business and one in the past.
 */
export function demoBookings(): StoredBooking[] {
  const bookings: StoredBooking[] = []

  DEMO_SEEDS.forEach((seed, seedIndex) => {
    const today = dateIn(new Date(), seed.business.timeZone)
    const { time, serviceId, professionalId, daysAhead } = seed.customerSlot
    const forCustomer = (date: DateString) => ({
      ...bookingAt(seed, date, time, serviceId, professionalId, { ...DEMO_CUSTOMER }),
      accountId: 'customer-demo',
    })

    bookings.push(forCustomer(nearestOpenDay(seed, addDays(today, daysAhead), 1)))
    if (seedIndex === 0) {
      bookings.push(forCustomer(nearestOpenDay(seed, addDays(today, -3), -1)))
    }

    for (let offset = 0; offset < 14; offset++) {
      const date = addDays(today, offset)
      if (!isOpenOn(seed, date)) continue
      seed.pattern.forEach(({ time, serviceId, professionalId }, index) => {
        const name = seed.people[(offset + index) % seed.people.length]
        bookings.push(
          bookingAt(seed, date, time, serviceId, professionalId, {
            name,
            phone: `119${seedIndex + 1}${String(offset * 10 + index).padStart(7, '0')}`,
            email: `${name.split(' ')[0].toLowerCase()}@example.com`,
          }),
        )
      })
    }
  })
  return bookings
}
