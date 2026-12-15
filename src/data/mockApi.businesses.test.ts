import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createMockApi,
  DEMO_BUSINESS,
  DEMO_CLINIC,
  DEMO_CLINIC_LOGIN,
  DEMO_LOGIN,
} from './mockApi'
import { NotFoundError, ValidationError, type NewBooking } from './types'

// Monday 14 December 2026, 10:00 in São Paulo.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T13:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

/**
 * Wednesday 16 December, 09:00 in São Paulo: open at both businesses, and far
 * enough ahead for the clinic's one day of notice.
 */
const WEDNESDAY_9 = new Date('2026-12-16T12:00:00Z')

function haircut(overrides: Partial<NewBooking> = {}): NewBooking {
  return {
    businessId: DEMO_BUSINESS.id,
    serviceId: 'haircut',
    start: WEDNESDAY_9,
    customer: { name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' },
    ...overrides,
  }
}

function checkup(overrides: Partial<NewBooking> = {}): NewBooking {
  return haircut({
    businessId: DEMO_CLINIC.id,
    serviceId: 'clinic-checkup',
    ...overrides,
  })
}

async function signInAsClinic() {
  const api = createMockApi({ bookings: [] })
  await api.createBooking(haircut())
  await api.createBooking(checkup())
  await api.signIn(DEMO_CLINIC_LOGIN.email, DEMO_CLINIC_LOGIN.password)
  return api
}

describe('mock back end: several businesses', () => {
  it('lists every business with its category', async () => {
    const api = createMockApi({ bookings: [] })
    const list = await api.listBusinesses()
    expect(list.map((b) => [b.name, b.category])).toEqual([
      ['Barbearia Exemplo', 'Barbearia'],
      ['Clínica Sorriso', 'Odontologia'],
    ])
    expect(await api.getBusinessBySlug('clinica-sorriso')).toMatchObject({
      id: DEMO_CLINIC.id,
    })
  })

  it('keeps services and opening hours apart', async () => {
    const api = createMockApi({ bookings: [] })
    const clinicServices = await api.listActiveServices(DEMO_CLINIC.id)
    expect(clinicServices.map((s) => s.name)).toContain('Limpeza')
    expect(clinicServices.map((s) => s.name)).not.toContain('Corte')

    // The clinic opens on Mondays; the barbershop does not.
    const clinic = await api.getSchedule(DEMO_CLINIC.id)
    const barbershop = await api.getSchedule(DEMO_BUSINESS.id)
    expect(clinic.workingHours.some((h) => h.weekday === 1)).toBe(true)
    expect(barbershop.workingHours.some((h) => h.weekday === 1)).toBe(false)
  })

  it('lets both businesses take a booking at the same time', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(haircut())
    await expect(api.createBooking(checkup())).resolves.toHaveProperty('cancelToken')
  })

  it('refuses a service from another business', async () => {
    const api = createMockApi({ bookings: [] })
    await expect(api.createBooking(checkup({ serviceId: 'haircut' }))).rejects.toThrow(
      ValidationError,
    )
  })

  it('shows each owner only their own business', async () => {
    const api = await signInAsClinic()
    expect((await api.getMyBusiness()).slug).toBe('clinica-sorriso')

    const bookings = await api.listBookings(new Date(0), new Date('2027-01-01'))
    expect(bookings).toHaveLength(1)
    expect(bookings[0].service.name).toBe('Consulta de avaliação')

    const services = await api.listAllServices()
    expect(services.every((s) => s.businessId === DEMO_CLINIC.id)).toBe(true)
  })

  it('does not let one owner touch the other business', async () => {
    const api = await signInAsClinic()
    await api.signOut()
    await api.signIn(DEMO_LOGIN.email, DEMO_LOGIN.password)
    const [barbershopBooking] = await api.listBookings(
      new Date(0),
      new Date('2027-01-01'),
    )
    await api.signOut()
    await api.signIn(DEMO_CLINIC_LOGIN.email, DEMO_CLINIC_LOGIN.password)

    await expect(api.cancelBookingById(barbershopBooking.id)).rejects.toThrow(
      NotFoundError,
    )
    await expect(
      api.updateService('haircut', {
        name: 'Hackeado',
        durationMin: 30,
        priceCents: 0,
        active: true,
      }),
    ).rejects.toThrow(NotFoundError)

    // Changing the clinic's hours leaves the barbershop's alone.
    await api.saveWorkingHours([{ weekday: 1, opens: '10:00', closes: '12:00' }])
    expect((await api.getSchedule(DEMO_BUSINESS.id)).workingHours).toHaveLength(5)
  })

  it('gives the customer one list across businesses, with each business name', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'customer' })
    await api.createBooking(haircut())
    await api.createBooking(checkup())
    const mine = await api.listMyBookings()
    expect(mine.map((b) => b.business.name).sort()).toEqual([
      'Barbearia Exemplo',
      'Clínica Sorriso',
    ])
  })

  it('gives the demo a few bookings at each business', async () => {
    const api = createMockApi()
    const busy = (id: string) =>
      api.listBusyTimes(
        id,
        new Date('2026-12-14T00:00:00Z'),
        new Date('2026-12-28T00:00:00Z'),
      )
    expect((await busy(DEMO_BUSINESS.id)).length).toBeGreaterThan(0)
    expect((await busy(DEMO_CLINIC.id)).length).toBeGreaterThan(0)
  })
})
