import type { OwnerBooking } from '../../data/types'
import { formatPrice, formatShortDay } from '../../lib/format'
import { dateIn, formatTimeIn } from '../../scheduling/time'
import { BookingActions } from '../BookingActions'

interface ToConfirmProps {
  bookings: OwnerBooking[]
  timeZone: string
  now: Date
  onChanged: () => void
}

const SHOWN = 4

/** Past bookings nobody answered for. Until then they do not count as revenue. */
export function ToConfirm({ bookings, timeZone, now, onChanged }: ToConfirmProps) {
  const today = dateIn(now, timeZone)
  const hidden = bookings.length - SHOWN
  return (
    <section className="panel" aria-labelledby="to-confirm-title">
      <div className="panel__head">
        <h2 id="to-confirm-title">A confirmar</h2>
        {bookings.length > 0 && (
          <p className="tag" data-tone="warn">
            {bookings.length}
          </p>
        )}
      </div>
      {bookings.length === 0 ? (
        <p className="empty">
          Tudo em dia. Horários que passam sem resposta aparecem aqui.
        </p>
      ) : (
        <ul className="to-confirm">
          {bookings.slice(0, SHOWN).map((booking) => (
            <li key={booking.id}>
              <p className="to-confirm__name">{booking.customer.name}</p>
              <p className="to-confirm__when">
                {formatShortDay(dateIn(booking.start, timeZone), today)} às{' '}
                {formatTimeIn(booking.start, timeZone)}, {formatPrice(booking.priceCents)}
              </p>
              <BookingActions
                booking={booking}
                timeZone={timeZone}
                now={now}
                onChanged={onChanged}
              />
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && (
        <p className="panel__aside">
          {hidden === 1 ? 'Mais 1 depois destes.' : `Mais ${hidden} depois destes.`}
        </p>
      )}
    </section>
  )
}
