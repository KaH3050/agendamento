import type { ReactNode } from 'react'
import type { Business, Schedule } from '../data/types'
import { useNow } from '../lib/useNow'
import { useSiteBrand } from '../siteBrand'
import { useBusinessTheme } from '../useBusinessTheme'
import { BusinessHeader } from './BusinessHeader'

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
