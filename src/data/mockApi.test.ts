import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApi, DEMO_BUSINESS, DEMO_LOGIN } from './mockApi'
import {
  NotSignedInError,
  SlotUnavailableError,
  ValidationError,
  WrongCredentialsError,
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

/** A valid request: a haircut on Tuesday 15 December at 09:00 in São Paulo. */
function request(overrides: Partial<NewBooking> = {}): NewBooking {
  return {
    businessId: DEMO_BUSINESS.id,
    serviceId: 'haircut',
    // One agenda, so these tests are about time, not about the team.
    professionalId: 'pro-joao',
    start: new Date('2026-12-15T12:00:00Z'),
    customer: { name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' },
    ...overrides,
  }
}

describe('mock back end: createBooking', () => {
  it('accepts a free slot and returns a cancel token', async () => {
    const api = createMockApi({ bookings: [] })
    const { cancelToken } = await api.createBooking(request())
    expect(cancelToken).toMatch(/^[0-9a-f-]{36}$/)
    expect((await api.getBookingByToken(cancelToken))?.status).toBe('confirmed')
  })

  // The browser already hides these times, but a request can be sent by hand.
  it.each([
    ['a time that overlaps another booking', '2026-12-15T12:00:00Z', true],
    ['a time in the past', '2026-12-14T12:00:00Z', false],
    ['a day the shop is closed (Sunday)', '2026-12-20T12:00:00Z', false],
    ['a blocked date (Christmas)', '2026-12-25T12:00:00Z', false],
    ['the lunch break', '2026-12-15T15:00:00Z', false],
    ['a time that does not match the slot grid', '2026-12-15T12:10:00Z', false],
  ])('refuses %s', async (_, start, bookFirst) => {
    const api = createMockApi({ bookings: [] })
    if (bookFirst) await api.createBooking(request())
    await expect(api.createBooking(request({ start: new Date(start) }))).rejects.toThrow(
      SlotUnavailableError,
    )
  })

  it('refuses invalid customer details', async () => {
    const api = createMockApi({ bookings: [] })
    const customer = { name: '', phone: '123', email: 'nope' }
    await expect(api.createBooking(request({ customer }))).rejects.toThrow(
      ValidationError,
    )
  })

  it('frees the time again after cancelling', async () => {
    const api = createMockApi({ bookings: [] })
    const { cancelToken } = await api.createBooking(request())
    await api.cancelBooking(cancelToken)
    await expect(api.createBooking(request())).resolves.toHaveProperty('cancelToken')
  })

  it('does not expose customer data in busy times', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(request())
    const busy = await api.listBusyTimes(
      DEMO_BUSINESS.id,
      new Date('2026-12-15T00:00:00Z'),
      new Date('2026-12-16T00:00:00Z'),
    )
    expect(busy).toHaveLength(1)
    expect(Object.keys(busy[0]).sort()).toEqual([
      'end',
      'professionalId',
      'start',
      'status',
    ])
  })
})

describe('mock back end: owner access', () => {
  it('refuses every owner call without signing in', async () => {
    const api = createMockApi({ bookings: [] })
    const calls = [
      () => api.getMyBusiness(),
      () => api.listBookings(new Date(0), new Date()),
      () => api.cancelBookingById('x'),
      () => api.rescheduleBooking('x', new Date()),
      () => api.listAllServices(),
      () =>
        api.createService({
          name: 'Teste',
          durationMin: 30,
          priceCents: 0,
          active: true,
        }),
      () =>
        api.updateService('haircut', {
          name: 'X',
          durationMin: 30,
          priceCents: 0,
          active: true,
        }),
      () => api.getOwnerSchedule(),
      () => api.saveWorkingHours([]),
      () => api.addBlockedDate({ date: '2026-12-31', reason: '' }),
      () => api.removeBlockedDate('2026-12-25'),
    ]
    for (const call of calls) {
      await expect(call()).rejects.toThrow(NotSignedInError)
    }
  })

  it('signs in only with the right password, and signs out', async () => {
    const api = createMockApi({ bookings: [] })
    const changes: (string | null)[] = []
    api.onAuthChange((session) => changes.push(session?.email ?? null))

    await expect(api.signIn(DEMO_LOGIN.email, 'errada')).rejects.toThrow(
      WrongCredentialsError,
    )
    await api.signIn(` ${DEMO_LOGIN.email.toUpperCase()} `, DEMO_LOGIN.password)
    expect(await api.getSession()).toMatchObject({ email: DEMO_LOGIN.email })
    await api.signOut()
    expect(await api.getSession()).toBeNull()
    expect(changes).toEqual([DEMO_LOGIN.email, null])
  })
})

describe('mock back end: owner actions', () => {
  async function signedInWithBooking() {
    const api = createMockApi({ bookings: [], signedInAs: 'owner' })
    await api.createBooking(request())
    const [booking] = await api.listBookings(new Date(0), new Date('2027-01-01'))
    return { api, booking }
  }

  it('lists bookings with customer details for the owner', async () => {
    const { booking } = await signedInWithBooking()
    expect(booking.customer.name).toBe('Ana Souza')
    expect(booking.service.name).toBe('Corte')
  })

  it('moves a booking to a free time, including a time that overlaps itself', async () => {
    const { api, booking } = await signedInWithBooking()
    // 09:00 → 09:30 overlaps nothing but the booking being moved.
    await api.rescheduleBooking(booking.id, new Date('2026-12-15T12:30:00Z'))
    const [moved] = await api.listBookings(new Date(0), new Date('2027-01-01'))
    expect(moved.start.toISOString()).toBe('2026-12-15T12:30:00.000Z')
    expect(moved.end.toISOString()).toBe('2026-12-15T13:00:00.000Z')
  })

  it('does not move a booking onto another booking', async () => {
    const { api, booking } = await signedInWithBooking()
    await api.createBooking(request({ start: new Date('2026-12-15T13:00:00Z') }))
    await expect(
      api.rescheduleBooking(booking.id, new Date('2026-12-15T13:00:00Z')),
    ).rejects.toThrow(SlotUnavailableError)
  })

  it('does not move a cancelled booking', async () => {
    const { api, booking } = await signedInWithBooking()
    await api.cancelBookingById(booking.id)
    await expect(
      api.rescheduleBooking(booking.id, new Date('2026-12-15T13:00:00Z')),
    ).rejects.toThrow(ValidationError)
  })

  it('does not move a booking that already started', async () => {
    const { api, booking } = await signedInWithBooking()
    vi.setSystemTime(new Date('2026-12-15T12:10:00Z')) // 09:10, during the booking
    await expect(
      api.rescheduleBooking(booking.id, new Date('2026-12-16T12:00:00Z')),
    ).rejects.toThrow(ValidationError)
  })

  it('refuses a blocked date that does not exist', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'owner' })
    await expect(api.addBlockedDate({ date: '2026-02-30', reason: '' })).rejects.toThrow(
      ValidationError,
    )
  })

  it('hides an inactive service and refuses bookings for it', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'owner' })
    const corte = (await api.listAllServices()).find((s) => s.id === 'haircut')!
    await api.updateService('haircut', { ...corte, active: false })

    const active = await api.listActiveServices(DEMO_BUSINESS.id)
    expect(active.map((s) => s.id)).not.toContain('haircut')
    await expect(api.createBooking(request())).rejects.toThrow(ValidationError)
  })

  it('refuses invalid services and working hours', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'owner' })
    await expect(
      api.createService({ name: '', durationMin: 30, priceCents: 100, active: true }),
    ).rejects.toThrow(ValidationError)
    await expect(
      api.saveWorkingHours([{ weekday: 2, opens: '18:00', closes: '09:00' }]),
    ).rejects.toThrow(ValidationError)
  })

  it('closes the public page on a blocked date', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'owner' })
    await api.addBlockedDate({ date: '2026-12-15', reason: 'Folga' })
    expect((await api.getSchedule(DEMO_BUSINESS.id)).blockedDates).toContain('2026-12-15')
    await expect(api.createBooking(request())).rejects.toThrow(SlotUnavailableError)
  })
})
