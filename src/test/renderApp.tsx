import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, vi } from 'vitest'
import App from '../App'
import { ApiProvider } from '../data/ApiProvider'
import { createMockApi, DEMO_BUSINESS, type StoredBooking } from '../data/mockApi'
import type { Role, Session } from '../data/types'
import { AuthProvider } from '../auth/AuthProvider'

/**
 * Monday 14 December 2026, 10:00 in São Paulo. The shop is closed on Mondays
 * and open Tuesday to Saturday.
 */
export const NOW = new Date('2026-12-14T13:00:00Z')

/** Freezes the clock at NOW for every test in the file. Only Date is faked, so timers still run. */
export function freezeClock() {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })
  afterEach(() => {
    vi.useRealTimers()
  })
}

export function storedBooking(
  overrides: Partial<StoredBooking> & Pick<StoredBooking, 'start' | 'end'>,
): StoredBooking {
  return {
    id: `booking-${overrides.start.toISOString()}`,
    businessId: DEMO_BUSINESS.id,
    serviceId: 'haircut',
    professionalId: 'pro-joao',
    customer: { name: 'Outra pessoa', phone: '11900000000', email: 'outra@exemplo.com' },
    status: 'confirmed',
    cancelToken: `token-${overrides.start.toISOString()}`,
    ...overrides,
  }
}

/** Renders the whole app at a path, with its own fresh mock back end. */
export function renderApp({
  path = '/barbearia-exemplo',
  bookings = [] as StoredBooking[],
  signedInAs = undefined as Role | undefined,
  /** A session for someone other than the demo accounts. */
  session = undefined as Session | undefined,
} = {}) {
  const api = createMockApi({ bookings, signedInAs })
  if (session) api.getSession = async () => session
  const { unmount } = render(
    <MemoryRouter initialEntries={[path]}>
      <ApiProvider api={api}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ApiProvider>
    </MemoryRouter>,
  )
  return { api, user: userEvent.setup(), unmount }
}
