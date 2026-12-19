import type { OwnerBooking } from '../data/types'
import { formatPhone, formatPrice } from '../lib/format'
import { formatTimeIn } from '../scheduling/time'
import { BookingActions } from './BookingActions'
import { bookingState, STATE_LABEL, STATE_TONE } from './bookingState'

interface BookingCardProps {
  booking: OwnerBooking
  timeZone: string
  now: Date
  onChanged: () => void
}

/** One line of the owner's agenda, with the actions that fit its state. */
export function BookingCard({ booking, timeZone, now, onChanged }: BookingCardProps) {
  const { customer } = booking
  const state = bookingState(booking, now)

  return (
    <li className="entry" data-status={booking.status}>
      <div className="entry__time">
        <span>{formatTimeIn(booking.start, timeZone)}</span>
        <span className="entry__end">{formatTimeIn(booking.end, timeZone)}</span>
      </div>

      <div className="entry__body">
        <p className="entry__customer">
          {customer.name}
          {/* The buttons already show "Atendido" and "Faltou". */}
          {(state === 'cancelled' || state === 'toConfirm' || state === 'inProgress') && (
            <span className="tag" data-state={state} data-tone={STATE_TONE[state]}>
              {STATE_LABEL[state]}
            </span>
          )}
        </p>
        <p className="entry__service">
          {booking.service.name}, {formatPrice(booking.priceCents)}
        </p>
        <p className="entry__professional">Com {booking.professional.name}</p>
        {booking.note && (
          <p className="entry__note">
            <strong>Observação: </strong>
            {booking.note}
          </p>
        )}
        <p className="entry__contact">
          <a href={`tel:+55${customer.phone}`}>{formatPhone(customer.phone)}</a>
          {customer.email && <a href={`mailto:${customer.email}`}>{customer.email}</a>}
        </p>

        <BookingActions
          booking={booking}
          timeZone={timeZone}
          now={now}
          onChanged={onChanged}
        />
      </div>
    </li>
  )
}
