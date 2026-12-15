import { createContext, useContext, useEffect } from 'react'

/** Whose name and logo the top bar shows: a business on its own page. */
export interface SiteBrand {
  name: string
  logoUrl?: string
  /** Where the name leads: the business's booking page. */
  href: string
}

interface SiteBrandState {
  brand: SiteBrand | null
  setBrand: (brand: SiteBrand | null) => void
}

export const SiteBrandContext = createContext<SiteBrandState | null>(null)

function useSiteBrandState(): SiteBrandState {
  const state = useContext(SiteBrandContext)
  if (!state) throw new Error('Site brand hooks must be used inside <App>')
  return state
}

/** For the top bar: the brand to show, or null for the system's own. */
export function useCurrentSiteBrand(): SiteBrand | null {
  return useSiteBrandState().brand
}

/**
 * Puts a business's name and logo in the top bar while this page is open,
 * and takes them away when it closes (the effect's cleanup).
 */
export function useSiteBrand({ name, logoUrl, href }: SiteBrand) {
  const { setBrand } = useSiteBrandState()
  // Plain values as dependencies: a new object each render would rerun the effect.
  useEffect(() => {
    setBrand({ name, logoUrl, href })
    return () => setBrand(null)
  }, [setBrand, name, logoUrl, href])
}
