import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApi, DEMO_BUSINESS, DEMO_CLINIC, DEMO_CLINIC_LOGIN } from './mockApi'
import {
  NotAllowedError,
  NotSignedInError,
  SlotUnavailableError,
  ValidationError,
  type NewBooking,
} from './types'

// Monday 14 December 2026, 10:00 in São Paulo (UTC-3).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T13:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

/** A São Paulo wall-clock time as an instant. */
const sp = (date: string, time: string) => new Date(`${date}T${time}:00-03:00`)

function checkup(start: Date): NewBooking {
  return {
    businessId: DEMO_CLINIC.id,
    serviceId: 'clinic-checkup',
    professionalId: 'pro-ana',
    start,
    customer: { name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' },
  }
}

async function clinicOwner() {
  const api = createMockApi({ bookings: [] })
  await api.signIn(DEMO_CLINIC_LOGIN.email, DEMO_CLINIC_LOGIN.password)
  return api
}

describe('mock back end: booking rules', () => {
  it('gives each business its own rules', async () => {
    const api = createMockApi({ bookings: [] })
    expect((await api.getSchedule(DEMO_BUSINESS.id)).rules).toEqual({
      minNoticeMin: 60,
      bufferMin: 0,
    })
    expect((await api.getSchedule(DEMO_CLINIC.id)).rules).toEqual({
      minNoticeMin: 24 * 60,
      bufferMin: 10,
    })
  })

  it('refuses a booking that starts sooner than the notice', async () => {
    const api = createMockApi({ bookings: [] })
    // Tuesday 09:00 is 23 hours away; the clinic asks for a day.
    await expect(api.createBooking(checkup(sp('2026-12-15', '09:00')))).rejects.toThrow(
      SlotUnavailableError,
    )
    await expect(
      api.createBooking(checkup(sp('2026-12-15', '10:00'))),
    ).resolves.toHaveProperty('cancelToken')
  })

  it('keeps the buffer free after each booking', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(checkup(sp('2026-12-16', '09:00')))
    // 09:00 to 09:30, plus 10 minutes to get the room ready.
    await expect(api.createBooking(checkup(sp('2026-12-16', '09:30')))).rejects.toThrow(
      SlotUnavailableError,
    )
    await expect(
      api.createBooking(checkup(sp('2026-12-16', '10:00'))),
    ).resolves.toHaveProperty('cancelToken')
  })

  it('lets the owner change the rules of their own business only', async () => {
    const api = await clinicOwner()
    await api.saveBookingRules({ minNoticeMin: 0, bufferMin: 0 })
    expect((await api.getOwnerSchedule()).rules).toEqual({
      minNoticeMin: 0,
      bufferMin: 0,
    })
    expect((await api.getSchedule(DEMO_BUSINESS.id)).rules.minNoticeMin).toBe(60)

    // With no notice left, a check-up in two hours is fine.
    await api.signOut()
    await expect(
      api.createBooking(checkup(sp('2026-12-14', '14:00'))),
    ).resolves.toHaveProperty('cancelToken')
  })

  it('refuses rules the panel does not offer', async () => {
    const api = await clinicOwner()
    await expect(
      api.saveBookingRules({ minNoticeMin: 45, bufferMin: 0 }),
    ).rejects.toThrow(ValidationError)
  })

  it('only lets an owner change the rules', async () => {
    const rules = { minNoticeMin: 0, bufferMin: 0 }
    await expect(createMockApi().saveBookingRules(rules)).rejects.toThrow(
      NotSignedInError,
    )
    await expect(
      createMockApi({ signedInAs: 'customer' }).saveBookingRules(rules),
    ).rejects.toThrow(NotAllowedError)
  })

  it('lets the owner move a booking to a time inside the notice', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(checkup(sp('2026-12-16', '09:00')))
    await api.signIn(DEMO_CLINIC_LOGIN.email, DEMO_CLINIC_LOGIN.password)
    const [booking] = await api.listBookings(new Date(0), new Date('2027-01-01'))

    // The notice protects the owner from last-minute customers, not from themselves.
    await api.rescheduleBooking(booking.id, sp('2026-12-14', '14:00'))
    const [moved] = await api.listBookings(new Date(0), new Date('2027-01-01'))
    expect(moved.start).toEqual(sp('2026-12-14', '14:00'))
  })
})
