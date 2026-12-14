import { useOutletContext } from 'react-router'
import type { Business } from '../data/types'

/** The signed-in owner's business, provided by OwnerLayout through <Outlet context>. */
export function useOwnerBusiness(): Business {
  return useOutletContext<Business>()
}
