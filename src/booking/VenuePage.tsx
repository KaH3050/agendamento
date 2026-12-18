import { useEffect, type ReactNode } from 'react'
import type { Business, Schedule } from '../data/types'
import { useNow } from '../lib/useNow'
import { useSiteBrand } from '../siteBrand'
import { BusinessHeader } from './BusinessHeader'

/**
 * Gives the whole page the business's own look while it is open. The theme
 * goes on <html> so the page background and the top bar change too.
 */
function useBusinessTheme(theme: Business['theme']) {
  useEffect(() => {
    if (!theme) return
    const root = document.documentElement
    root.dataset.theme = theme
    return () => {
      delete root.dataset.theme
    }
  }, [theme])
}

interface VenuePageProps {
  business: Business
  /** Missing while it loads, when the page opens from the home page. */
  schedule?: Schedule
  children: ReactNode
}

/**
 * The frame of a business's page: its look, its logo in the top bar and its
 * photo. It stays in place while what is inside loads.
 */
export function VenuePage({ business, schedule, children }: VenuePageProps) {
  const now = useNow()
  useBusinessTheme(business.theme)
  useSiteBrand({
    name: business.name,
    logoUrl: business.logoUrl,
    href: `/${business.slug}`,
  })

  return (
    <div className="booking">
      <BusinessHeader business={business} schedule={schedule} now={now} />
      {children}
    </div>
  )
}
