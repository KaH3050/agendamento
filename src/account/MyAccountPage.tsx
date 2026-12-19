import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/authContext'
import { useApi } from '../data/apiContext'
import type { CustomerBooking } from '../data/types'
import { formatLongDate, formatPhone, formatPrice } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useNow } from '../lib/useNow'
import { dateIn, formatTimeIn } from '../scheduling/time'
import { ProfilePhotoField } from './ProfilePhotoField'

/** "Minha conta": the customer's details and every booking made while signed in. */
export function MyAccountPage() {
  useDocumentTitle('Minha conta')
  const api = useApi()
  const auth = useAuth()
  const now = useNow()
  const profile = useAsync(() => api.getMyProfile(), [api])
  const bookings = useAsync(() => api.listMyBookings(), [api])
  const [signOutError, setSignOutError] = useState<string | null>(null)

  async function signOut() {
    setSignOutError(null)
    try {
      // AuthProvider hears about it and RequireRole sends the page to the login.
      await api.signOut()
    } catch {
      setSignOutError('Não foi possível sair. Tente de novo.')
    }
  }

  if (profile.status === 'loading') return <p className="page-status">Carregando…</p>
  if (profile.status === 'error') {
    return (
      <p className="page-status">Não foi possível carregar sua conta. Tente de novo.</p>
    )
  }

  // Derived from the list, not kept in state: it can never get out of sync.
  const list = bookings.status === 'success' ? bookings.data : []
  const isUpcoming = (b: CustomerBooking) =>
    b.status === 'confirmed' && b.start.getTime() > now.getTime()
  const upcoming = list.filter(isUpcoming)
  const past = list.filter((b) => !isUpcoming(b)).reverse()

  return (
    <div className="account">
      <header className="account__header">
        <p className="demo-note">Demonstração com dados fictícios</p>
        <ProfilePhotoField
          name={profile.data.name}
          photoUrl={auth.status === 'signedIn' ? auth.session.photoUrl : undefined}
        >
          <h1>Olá, {profile.data.name.split(' ')[0]}</h1>
        </ProfilePhotoField>
        <dl className="letterhead">
          <div>
            <dt>Seus dados</dt>
            <dd>
              {profile.data.name}
              <br />
              {formatPhone(profile.data.phone)}
              <br />
              {profile.data.email}
            </dd>
          </div>
          <div className="account__actions">
            <Link className="primary-button" to="/">
              Marcar horário
            </Link>
            <button type="button" className="secondary-button" onClick={signOut}>
              Sair
            </button>
          </div>
        </dl>
        {signOutError && (
          <p className="notice" role="alert">
            {signOutError}
          </p>
        )}
      </header>

      {bookings.status === 'loading' && <p className="page-status">Carregando…</p>}
      {bookings.status === 'error' && (
        <p className="notice" role="alert">
          Não foi possível carregar seus agendamentos. Tente de novo.
        </p>
      )}
      {bookings.status === 'success' && (
        <>
          <section className="account__section" aria-labelledby="upcoming-title">
            <h2 id="upcoming-title">Próximos horários</h2>
            {upcoming.length === 0 ? (
              <p className="empty">
                Nenhum horário marcado. <Link to="/">Marcar um horário</Link>
              </p>
            ) : (
              <ol className="entries">
                {upcoming.map((booking) => (
                  <AccountBooking
                    key={booking.id}
                    booking={booking}
                    canCancel
                    onChanged={bookings.reload}
                  />
                ))}
              </ol>
            )}
          </section>

          {past.length > 0 && (
            <section className="account__section" aria-labelledby="past-title">
              <h2 id="past-title">Anteriores e cancelados</h2>
              <ol className="entries">
                {past.map((booking) => (
                  <AccountBooking key={booking.id} booking={booking} />
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function AccountBooking({
  booking,
  canCancel = false,
  onChanged,
}: {
  booking: CustomerBooking
  canCancel?: boolean
  onChanged?: () => void
}) {
  const api = useApi()
  const [isConfirming, setIsConfirming] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { timeZone } = booking.business
  const isCancelled = booking.status === 'cancelled'

  async function cancel() {
    setIsCancelling(true)
    setError(null)
    try {
      await api.cancelMyBooking(booking.id)
      onChanged?.()
    } catch {
      setError('Não foi possível cancelar. Tente de novo.')
      setIsCancelling(false)
    }
  }

  return (
    <li className="entry" data-status={booking.status}>
      <div className="entry__time">
        <span>{formatTimeIn(booking.start, timeZone)}</span>
        <span className="entry__end">{formatTimeIn(booking.end, timeZone)}</span>
      </div>
      <div className="entry__body">
        <p className="entry__customer">
          {formatLongDate(dateIn(booking.start, timeZone))}
          {isCancelled && (
            <span className="tag" data-tone="danger">
              Cancelado
            </span>
          )}
        </p>
        <p className="entry__service">
          {booking.service.name} com {booking.professional.name},{' '}
          {formatPrice(booking.service.priceCents)}
        </p>
        <p className="entry__contact">
          {booking.business.name}
          <Link to={`/agendamento/${booking.cancelToken}`}>Detalhes</Link>
        </p>

        {canCancel && !isConfirming && (
          <div className="actions">
            <button
              type="button"
              className="secondary-button"
              data-tone="danger"
              onClick={() => setIsConfirming(true)}
            >
              Cancelar
            </button>
          </div>
        )}
        {canCancel && isConfirming && (
          <div className="confirm">
            <p>Cancelar este horário? Ele fica livre para outra pessoa.</p>
            <div className="actions">
              <button
                type="button"
                className="danger-button"
                onClick={cancel}
                disabled={isCancelling}
              >
                {isCancelling ? 'Cancelando…' : 'Sim, cancelar'}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setIsConfirming(false)}
                disabled={isCancelling}
              >
                Manter
              </button>
            </div>
          </div>
        )}
        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
      </div>
    </li>
  )
}
