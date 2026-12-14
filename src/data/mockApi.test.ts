import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApi, DEMO_BUSINESS } from './mockApi'
import { InvalidBookingError, SlotUnavailableError, type NewBooking } from './types'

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
      InvalidBookingError,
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
    expect(Object.keys(busy[0]).sort()).toEqual(['end', 'start', 'status'])
  })
})
