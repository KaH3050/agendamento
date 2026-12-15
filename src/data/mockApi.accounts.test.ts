import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApi, DEMO_BUSINESS, DEMO_CUSTOMER_LOGIN, DEMO_LOGIN } from './mockApi'
import {
  EmailTakenError,
  NotAllowedError,
  NotSignedInError,
  ValidationError,
  type NewBooking,
  type SignUpInput,
} from './types'

// Monday 14 December 2026, 10:00 in São Paulo.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-14T13:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

const newAccount: SignUpInput = {
  name: 'Ana Souza',
  phone: '(11) 91234-5678',
  email: 'Ana@Exemplo.com ',
  password: 'senha-forte',
}

/** A haircut on Tuesday 15 December at 09:00 in São Paulo. */
function request(overrides: Partial<NewBooking> = {}): NewBooking {
  return {
    businessId: DEMO_BUSINESS.id,
    serviceId: 'haircut',
    start: new Date('2026-12-15T12:00:00Z'),
    customer: { name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' },
    ...overrides,
  }
}

describe('mock back end: customer accounts', () => {
  it('creates an account, signs the customer in and keeps the profile', async () => {
    const api = createMockApi({ bookings: [] })
    const session = await api.signUp(newAccount)

    expect(session).toMatchObject({ role: 'customer', email: 'ana@exemplo.com' })
    expect(await api.getSession()).toMatchObject({ role: 'customer' })
    expect(await api.getMyProfile()).toEqual({
      name: 'Ana Souza',
      phone: '11912345678', // stored as digits, shown formatted
      email: 'ana@exemplo.com',
    })

    // The new password works after signing out.
    await api.signOut()
    await api.signIn('ana@exemplo.com', 'senha-forte')
    expect(await api.getSession()).toMatchObject({ role: 'customer' })
  })

  it('refuses an e-mail that already has an account, the owner one included', async () => {
    const api = createMockApi({ bookings: [] })
    await api.signUp(newAccount)
    await expect(api.signUp(newAccount)).rejects.toThrow(EmailTakenError)
    await expect(api.signUp({ ...newAccount, email: DEMO_LOGIN.email })).rejects.toThrow(
      EmailTakenError,
    )
  })

  it.each([
    ['a short password', { password: 'curta' }],
    ['a missing name', { name: ' ' }],
    ['an invalid e-mail', { email: 'ana' }],
    ['an invalid phone', { phone: '123' }],
  ])('refuses %s', async (_, override) => {
    const api = createMockApi({ bookings: [] })
    await expect(api.signUp({ ...newAccount, ...override })).rejects.toThrow(
      ValidationError,
    )
  })

  it('links bookings made while signed in to the account', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(request()) // made before the account existed
    await api.signUp(newAccount)
    await api.createBooking(request({ start: new Date('2026-12-15T13:00:00Z') }))

    const mine = await api.listMyBookings()
    expect(mine).toHaveLength(1)
    expect(mine[0]).toMatchObject({
      status: 'confirmed',
      start: new Date('2026-12-15T13:00:00Z'),
      service: { name: 'Corte' },
    })
  })

  it('lets a customer cancel only their own upcoming bookings', async () => {
    const api = createMockApi({ bookings: [] })
    await api.createBooking(request()) // someone else's
    await api.signUp(newAccount)
    await api.createBooking(request({ start: new Date('2026-12-15T13:00:00Z') }))
    const [mine] = await api.listMyBookings()

    await api.cancelMyBooking(mine.id)
    expect((await api.listMyBookings())[0].status).toBe('cancelled')

    // Another customer's booking looks the same as one that does not exist.
    await api.signOut()
    await api.signIn(DEMO_LOGIN.email, DEMO_LOGIN.password)
    const others = await api.listBookings(new Date(0), new Date('2027-01-01'))
    const notMine = others.find(
      (b) => b.customer.email === 'ana@exemplo.com' && b.status === 'confirmed',
    )
    await api.signOut()
    await api.signIn('ana@exemplo.com', 'senha-forte')
    await expect(api.cancelMyBooking(notMine!.id)).rejects.toThrow()
  })

  it('keeps customers out of the owner panel and owners out of customer calls', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'customer' })
    await expect(api.getMyBusiness()).rejects.toThrow(NotAllowedError)
    await expect(api.listBookings(new Date(0), new Date())).rejects.toThrow(
      NotAllowedError,
    )

    await api.signOut()
    await expect(api.listMyBookings()).rejects.toThrow(NotSignedInError)

    await api.signIn(DEMO_LOGIN.email, DEMO_LOGIN.password)
    await expect(api.listMyBookings()).rejects.toThrow(NotAllowedError)
  })

  it('has a demo customer account with an upcoming booking', async () => {
    const api = createMockApi()
    const session = await api.signIn(
      DEMO_CUSTOMER_LOGIN.email,
      DEMO_CUSTOMER_LOGIN.password,
    )
    expect(session.role).toBe('customer')
    const mine = await api.listMyBookings()
    expect(mine.some((b) => b.status === 'confirmed')).toBe(true)
  })
})
