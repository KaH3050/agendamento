import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApi, DEMO_BUSINESS, DEMO_CLINIC, DEMO_LOGIN } from './mockApi'
import {
  LastProfessionalError,
  NotFoundError,
  ProfessionalHasBookingsError,
  SlotUnavailableError,
  ValidationError,
  type NewBooking,
} from './types'

// Monday 14 December 2026, 10:00 in São Paulo.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T13:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

const TUESDAY_9 = new Date('2026-12-15T12:00:00Z')
const range = [new Date(0), new Date('2027-01-01')] as const

function haircut(overrides: Partial<NewBooking> = {}): NewBooking {
  return {
    businessId: DEMO_BUSINESS.id,
    serviceId: 'haircut',
    start: TUESDAY_9,
    customer: { name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' },
    ...overrides,
  }
}

async function asOwner(api = createMockApi({ bookings: [] })) {
  await api.signIn(DEMO_LOGIN.email, DEMO_LOGIN.password)
  return api
}

describe('mock back end: professionals', () => {
  it("lists each business's own team", async () => {
    const api = createMockApi({ bookings: [] })
    const barbers = await api.listActiveProfessionals(DEMO_BUSINESS.id)
    expect(barbers.map((p) => p.name)).toEqual(['João Ribeiro', 'Pedro Santos'])
    expect(barbers[0]).toMatchObject({
      id: 'pro-joao',
      specialty: expect.any(String),
      bio: expect.any(String),
      photoUrl: '/team/pro-joao.webp',
      cutoutUrl: '/team/pro-joao-cutout.webp',
    })
    // The public list never says who is off the agenda, or which business they belong to.
    expect(barbers[0]).not.toHaveProperty('active')
    expect(barbers[0]).not.toHaveProperty('businessId')
    const clinic = await api.listActiveProfessionals(DEMO_CLINIC.id)
    expect(clinic.map((p) => p.name)).toEqual(['Dra. Ana Lima', 'Dr. Paulo Freitas'])
  })

  it('books two people at the same time when two professionals are free', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(haircut())
    await api.createBooking(haircut())
    // Both barbers are busy at 09:00 now.
    await expect(api.createBooking(haircut())).rejects.toThrow(SlotUnavailableError)

    const owner = await asOwner(api)
    const names = (await owner.listBookings(...range)).map((b) => b.professional.name)
    expect(names.sort()).toEqual(['João Ribeiro', 'Pedro Santos'])
  })

  it('keeps a chosen professional, even when someone else is free', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(haircut({ professionalId: 'pro-pedro' }))
    await expect(
      api.createBooking(haircut({ professionalId: 'pro-pedro' })),
    ).rejects.toThrow(SlotUnavailableError)
  })

  it('shares out "no preference" bookings across the day', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(haircut({ professionalId: 'pro-joao' }))
    // 10:00, both free: Pedro has fewer bookings today, so he gets it.
    await api.createBooking(haircut({ start: new Date('2026-12-15T13:00:00Z') }))
    const owner = await asOwner(api)
    const [, second] = await owner.listBookings(...range)
    expect(second.professional.name).toBe('Pedro Santos')
  })

  it('refuses a professional from another business, or an unknown one', async () => {
    const api = createMockApi({ bookings: [] })
    await expect(
      api.createBooking(haircut({ professionalId: 'pro-ana' })),
    ).rejects.toThrow(ValidationError)
    await expect(
      api.createBooking(haircut({ professionalId: 'nobody' })),
    ).rejects.toThrow(ValidationError)
  })

  it('shows the professional to the customer with the link', async () => {
    const api = createMockApi({ bookings: [] })
    const { cancelToken } = await api.createBooking(
      haircut({ professionalId: 'pro-pedro' }),
    )
    expect((await api.getBookingByToken(cancelToken))?.professional).toEqual({
      name: 'Pedro Santos',
    })
  })

  it('moves a booking only within its own professional agenda', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(haircut({ professionalId: 'pro-joao' }))
    const ten = new Date('2026-12-15T13:00:00Z')
    await api.createBooking(haircut({ professionalId: 'pro-joao', start: ten }))
    await api.createBooking(haircut({ professionalId: 'pro-pedro', start: ten }))
    const owner = await asOwner(api)
    const joaoAtNine = (await owner.listBookings(...range))[0]

    // João is busy at 10:00, even though Pedro is too: no move.
    await expect(owner.rescheduleBooking(joaoAtNine.id, ten)).rejects.toThrow(
      SlotUnavailableError,
    )
  })
})

describe('mock back end: managing the team', () => {
  it('lets the owner add and rename people on their own team', async () => {
    const api = await asOwner()
    const added = await api.createProfessional({
      name: '  Lucas Prado ',
      specialty: '',
      bio: '',
      active: true,
    })
    expect(added).toMatchObject({ name: 'Lucas Prado', businessId: DEMO_BUSINESS.id })
    await api.updateProfessional(added.id, {
      name: 'Lucas P. Prado',
      specialty: '',
      bio: '',
      active: true,
    })

    const team = await api.listActiveProfessionals(DEMO_BUSINESS.id)
    expect(team.map((p) => p.name)).toContain('Lucas P. Prado')
    expect((await api.listActiveProfessionals(DEMO_CLINIC.id)).length).toBe(2)
  })

  it('refuses a name that is too short', async () => {
    const api = await asOwner()
    await expect(
      api.createProfessional({ name: ' x ', specialty: '', bio: '', active: true }),
    ).rejects.toThrow(ValidationError)
  })

  it("does not reach another business's professionals", async () => {
    const api = await asOwner()
    await expect(
      api.updateProfessional('pro-ana', {
        name: 'Hackeada',
        specialty: '',
        bio: '',
        active: false,
      }),
    ).rejects.toThrow(NotFoundError)
  })

  it('deactivates someone only without upcoming bookings', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(haircut({ professionalId: 'pro-pedro' }))
    await asOwner(api)
    await expect(
      api.updateProfessional('pro-pedro', {
        name: 'Pedro Santos',
        specialty: '',
        bio: '',
        active: false,
      }),
    ).rejects.toThrow(ProfessionalHasBookingsError)

    await api.updateProfessional('pro-joao', {
      name: 'João Ribeiro',
      specialty: '',
      bio: '',
      active: false,
    })
    expect(
      (await api.listActiveProfessionals(DEMO_BUSINESS.id)).map((p) => p.id),
    ).toEqual(['pro-pedro'])
    // Pedro is the only one left, so new bookings go to him.
    await expect(
      api.createBooking(haircut({ professionalId: 'pro-joao' })),
    ).rejects.toThrow(ValidationError)
  })

  it('keeps at least one person active', async () => {
    const api = await asOwner()
    await api.updateProfessional('pro-joao', {
      name: 'João Ribeiro',
      specialty: '',
      bio: '',
      active: false,
    })
    await expect(
      api.updateProfessional('pro-pedro', {
        name: 'Pedro Santos',
        specialty: '',
        bio: '',
        active: false,
      }),
    ).rejects.toThrow(LastProfessionalError)
  })
})
