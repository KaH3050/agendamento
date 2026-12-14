import { createContext, useContext } from 'react'
import type { BookingApi } from './types'

export const ApiContext = createContext<BookingApi | null>(null)

/** Gives a component the back end that the nearest ApiProvider supplies. */
export function useApi(): BookingApi {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi must be used inside <ApiProvider>')
  return api
}
