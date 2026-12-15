import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_NOTE_LENGTH } from '../booking/note'
import { createMockApi, DEMO_CLINIC, DEMO_CLINIC_LOGIN, DEMO_LOGIN } from './mockApi'
import { ValidationError, type NewBooking } from './types'

// Monday 14 December 2026, 10:00 in São Paulo.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T13:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

const NOTE = 'Tenho sensibilidade no dente do siso.'
const range = [new Date(0), new Date('2027-01-01')] as const

/** A check-up on Wednesday 09:00, a day and more ahead as the clinic asks. */
function checkup(overrides: Partial<NewBooking> = {}): NewBooking {
  return {
    businessId: DEMO_CLINIC.id,
    serviceId: 'clinic-checkup',
    professionalId: 'pro-ana',
    start: new Date('2026-12-16T12:00:00Z'),
    customer: { name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' },
    note: `  ${NOTE}  `,
    ...overrides,
  }
}

async function clinicOwnerView(api: ReturnType<typeof createMockApi>) {
  await api.signIn(DEMO_CLINIC_LOGIN.email, DEMO_CLINIC_LOGIN.password)
  return api.listBookings(...range)
}

describe('mock back end: booking note', () => {
  it("shows the note, cleaned, to the business's owner", async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(checkup())
    const [booking] = await clinicOwnerView(api)
    expect(booking.note).toBe(NOTE)
  })

  it('stores no note when it is left blank', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(checkup({ note: '   ' }))
    const [booking] = await clinicOwnerView(api)
    expect(booking.note).toBeUndefined()
  })

  it('refuses a note over the limit', async () => {
    const api = createMockApi({ bookings: [] })
    await expect(
      api.createBooking(checkup({ note: 'a'.repeat(MAX_NOTE_LENGTH + 1) })),
    ).rejects.toThrow(ValidationError)
  })

  it('never shows the note on public calls or to the customer', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'customer' })
    const { cancelToken } = await api.createBooking(checkup())

    // The cancel link can be forwarded, so it must not carry health details.
    expect(JSON.stringify(await api.getBookingByToken(cancelToken))).not.toContain('siso')
    expect(JSON.stringify(await api.listMyBookings())).not.toContain('siso')
    const busy = await api.listBusyTimes(DEMO_CLINIC.id, ...range)
    expect(JSON.stringify(busy)).not.toContain('siso')
  })

  it("does not show it to another business's owner", async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(checkup())
    await api.signIn(DEMO_LOGIN.email, DEMO_LOGIN.password)
    expect(JSON.stringify(await api.listBookings(...range))).not.toContain('siso')
  })

  it('erases the note when the booking is cancelled, however it is cancelled', async () => {
    const api = createMockApi({ bookings: [] })
    const { cancelToken } = await api.createBooking(checkup())
    await api.cancelBooking(cancelToken)

    const ownerApi = createMockApi({ bookings: [] })
    await ownerApi.createBooking(checkup())
    const [byOwner] = await clinicOwnerView(ownerApi)
    await ownerApi.cancelBookingById(byOwner.id)

    const customerApi = createMockApi({ bookings: [], signedInAs: 'customer' })
    await customerApi.createBooking(checkup())
    const [mine] = await customerApi.listMyBookings()
    await customerApi.cancelMyBooking(mine.id)
    await customerApi.signOut()

    for (const each of [api, ownerApi, customerApi]) {
      const [booking] = await clinicOwnerView(each)
      expect(booking.status).toBe('cancelled')
      expect(booking.note).toBeUndefined()
    }
  })
})
