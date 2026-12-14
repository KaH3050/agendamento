import type { ReactNode } from 'react'
import { ApiContext } from './apiContext'
import type { BookingApi } from './types'

export function ApiProvider({ api, children }: { api: BookingApi; children: ReactNode }) {
  return <ApiContext value={api}>{children}</ApiContext>
}
