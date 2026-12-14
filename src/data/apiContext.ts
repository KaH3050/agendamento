import { createContext, useContext } from 'react'
import type { Api } from './types'

export const ApiContext = createContext<Api | null>(null)

/** Gives a component the back end that the nearest ApiProvider supplies. */
export function useApi(): Api {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi must be used inside <ApiProvider>')
  return api
}
