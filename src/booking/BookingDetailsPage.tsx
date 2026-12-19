import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useApi } from '../data/apiContext'
import { formatDuration, formatLongDate, formatPrice } from '../lib/format'
import { buildIcs } from '../lib/ics'
import { useAsync } from '../lib/useAsync'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useNow } from '../lib/useNow'
import { dateIn, formatTimeIn } from '../scheduling/time'
import './ticket.css'

/**
 * The page behind the cancel link. Right after booking it doubles as the
 * confirmation screen; later the customer can come back to cancel.
 */
export function BookingDetailsPage() {
  const { token = '' } = useParams()
  const location = useLocation()
  const api = useApi()
  const justBooked =
    (location.state as { justBooked?: boolean } | null)?.justBooked === true

  const now = useNow()
  const booking = useAsync(() => api.getBookingByToken(token), [api, token])
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false)
  const [isCancelling, setIsCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  useDocumentTitle(
    booking.status !== 'success'
      ? null
      : !booking.data
        ? 'Agendamento não encontrado'
        : booking.data.status === 'cancelled'
          ? 'Agendamento cancelado'
          : justBooked
            ? 'Agendamento confirmado'
            : 'Seu agendamento',
  )

  if (booking.status === 'loading') return <p className="page-status">Carregando…</p>
  if (booking.status === 'error') {
    return (
      <p className="page-status">
        Não foi possível carregar o agendamento. Tente de novo.
      </p>
    )
  }
  if (!booking.data) {
    return (
      <div className="details">
        <h1>Agendamento não encontrado</h1>
        <p>Confira se o link está completo, do jeito que você recebeu.</p>
      </div>
    )
  }

  const { status, start, end, service, professional, business } = booking.data
  const isCancelled = status === 'cancelled'
  const hasStarted = start.getTime() <= now.getTime()
  const date = dateIn(start, business.timeZone)

  async function cancel() {
    setIsCancelling(true)
    setCancelError(null)
    try {
      await api.cancelBooking(token)
      setIsConfirmingCancel(false)
      booking.reload()
    } catch {
      setCancelError('Não foi possível cancelar. Tente de novo.')
    } finally {
      setIsCancelling(false)
    }
  }

  function addToCalendar() {
    const ics = buildIcs({
      uid: `${token}@agendamento`,
      title: `${service.name}, ${business.name}`,
      start,
      end,
      location: business.address,
      description: `Com ${professional.name}. Para cancelar: ${window.location.href}`,
    })
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'agendamento.ics'
    link.click()
    URL.revokeObjectURL(url)
  }

  const title = isCancelled
    ? 'Agendamento cancelado'
    : justBooked
      ? 'Agendamento confirmado'
      : 'Seu agendamento'

  return (
    <div
      className="details"
      data-status={status}
      data-fresh={justBooked && !isCancelled ? '' : undefined}
    >
      {justBooked && !isCancelled && (
        <svg className="details__check" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="21" pathLength="1" />
          <path d="M14.5 24.5l6.5 6.5 12.5-13.5" pathLength="1" />
        </svg>
      )}
      <h1>{title}</h1>

      <dl className="summary summary--ticket">
        <div>
          <dt>Quando</dt>
          <dd>
            {formatLongDate(date)}, das {formatTimeIn(start, business.timeZone)} às{' '}
            {formatTimeIn(end, business.timeZone)}
          </dd>
        </div>
        <div>
          <dt>Serviço</dt>
          <dd>
            {service.name}, {formatDuration(service.durationMin)}
          </dd>
        </div>
        <div>
          <dt>Com</dt>
          <dd>{professional.name}</dd>
        </div>
        <div>
          <dt>Onde</dt>
          <dd>
            {business.name}, {business.address}
          </dd>
        </div>
        <div>
          <dt>Valor</dt>
          <dd>{formatPrice(service.priceCents)}, pago no local</dd>
        </div>
      </dl>

      <p className="details__demo">Demonstração com dados fictícios.</p>

      {isCancelled && <p>O horário ficou livre para outra pessoa.</p>}

      {!isCancelled && justBooked && (
        <p>
          Guarde o endereço desta página. É por ele que você pode cancelar o agendamento
          depois.
        </p>
      )}

      {!isCancelled && !hasStarted && (
        <button
          type="button"
          className="primary-button details__calendar"
          onClick={addToCalendar}
        >
          Adicionar à minha agenda
        </button>
      )}

      {!isCancelled && !hasStarted && (
        <div className="cancel">
          {isConfirmingCancel ? (
            <>
              <p>Cancelar este agendamento? O horário fica livre para outra pessoa.</p>
              <div className="cancel__actions">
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
                  onClick={() => setIsConfirmingCancel(false)}
                  disabled={isCancelling}
                >
                  Manter agendamento
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="secondary-button"
              data-tone="danger"
              onClick={() => setIsConfirmingCancel(true)}
            >
              Cancelar agendamento
            </button>
          )}
          {cancelError && (
            <p className="notice" role="alert">
              {cancelError}
            </p>
          )}
        </div>
      )}

      <p>
        <Link to={`/${business.slug}`}>Fazer outro agendamento</Link>
      </p>
    </div>
  )
}
