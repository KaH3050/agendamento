import type { OwnerBooking } from '../../data/types'
import { formatPhone, formatPrice } from '../../lib/format'
import { whatsAppLink } from '../../lib/whatsApp'
import { formatTimeIn } from '../../scheduling/time'
import { BookingActions } from '../BookingActions'
import { bookingState, STATE_LABEL, STATE_TONE } from '../bookingState'

interface BookingDetailsProps {
  booking: OwnerBooking
  timeZone: string
  now: Date
  onChanged: () => void
}

/** What opens when the owner picks a booking on the day line. */
export function BookingDetails(props: BookingDetailsProps) {
  const { booking, timeZone, now } = props
  const state = bookingState(booking, now)
  return (
    <div className="booking-details">
      <div className="booking-details__facts">
        <p>
          <span className="tag" data-state={state} data-tone={STATE_TONE[state]}>
            {STATE_LABEL[state]}
          </span>{' '}
          {formatTimeIn(booking.start, timeZone)} às {formatTimeIn(booking.end, timeZone)}
          , com {booking.professional.name}
        </p>
        <p>
          {booking.service.name}, <strong>{formatPrice(booking.priceCents)}</strong>
        </p>
        {booking.note && (
          <p className="entry__note">
            <strong>Observação: </strong>
            {booking.note}
          </p>
        )}
        <p className="entry__contact">
          <a href={`tel:+55${booking.customer.phone}`}>
            {formatPhone(booking.customer.phone)}
          </a>
          <a href={whatsAppLink(booking.customer.phone)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </p>
      </div>
      <div className="booking-details__actions">
        <BookingActions {...props} />
      </div>
    </div>
  )
}
