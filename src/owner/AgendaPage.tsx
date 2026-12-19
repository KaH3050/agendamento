import { Link, useSearchParams } from 'react-router'
import { useApi } from '../data/apiContext'
import type { OwnerBooking } from '../data/types'
import { formatDateRange, formatLongDate, formatWeekday, pluralize } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useNow } from '../lib/useNow'
import { weekDates } from '../scheduling/calendar'
import {
  addDays,
  dateIn,
  formatTimeIn,
  isDateString,
  zonedTimeToUtc,
} from '../scheduling/time'
import type { DateString } from '../scheduling/types'
import { BookingCard } from './BookingCard'
import { bookingState, STATE_LABEL, STATE_TONE } from './bookingState'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useOwnerBusiness } from './ownerContext'

type View = 'day' | 'week'

/**
 * The owner's agenda. The day, the view and the person live in the URL
 * (?dia=2026-12-15&vista=semana&pessoa=pro-joao), so the back button and
 * shared links work.
 */
export function AgendaPage() {
  useDocumentTitle('Agenda')
  const api = useApi()
  const business = useOwnerBusiness()
  const now = useNow()
  const [params, setParams] = useSearchParams()

  const today = dateIn(now, business.timeZone)
  const dayParam = params.get('dia')
  const date: DateString = isDateString(dayParam) ? dayParam : today
  const view: View = params.get('vista') === 'semana' ? 'week' : 'day'
  const team = useAsync(() => api.listProfessionals(), [api])
  const people = team.status === 'success' ? team.data : []
  // An unknown id in the URL simply shows the whole team.
  const personParam = params.get('pessoa')
  const person = people.find((p) => p.id === personParam) ?? null
  const days = view === 'week' ? weekDates(date) : [date]
  const first = days[0]
  const last = days[days.length - 1]

  const bookings = useAsync(
    () =>
      api.listBookings(
        zonedTimeToUtc(first, 0, business.timeZone),
        zonedTimeToUtc(addDays(last, 1), 0, business.timeZone),
      ),
    [api, business.timeZone, first, last],
  )

  function go(
    nextDate: DateString,
    nextView: View = view,
    nextPerson: string | null = person?.id ?? null,
  ) {
    const next = new URLSearchParams()
    if (nextDate !== today) next.set('dia', nextDate)
    if (nextView === 'week') next.set('vista', 'semana')
    if (nextPerson) next.set('pessoa', nextPerson)
    setParams(next)
  }

  const step = view === 'week' ? 7 : 1
  const title = view === 'week' ? formatDateRange(first, last) : formatLongDate(date)

  const byDay = new Map<DateString, OwnerBooking[]>(days.map((day) => [day, []]))
  if (bookings.status === 'success') {
    for (const booking of bookings.data) {
      if (person && booking.professional.id !== person.id) continue
      byDay.get(dateIn(booking.start, business.timeZone))?.push(booking)
    }
  }

  return (
    <section className="agenda-page" aria-labelledby="agenda-title">
      <div className="toolbar">
        <h1 id="agenda-title" className="toolbar__title">
          {title}
        </h1>
        <div className="toolbar__controls">
          <div className="segmented" role="group" aria-label="Visualização">
            <button
              type="button"
              aria-pressed={view === 'day'}
              onClick={() => go(date, 'day')}
            >
              Dia
            </button>
            <button
              type="button"
              aria-pressed={view === 'week'}
              onClick={() => go(date, 'week')}
            >
              Semana
            </button>
          </div>
          {people.length > 1 && (
            <label className="agenda-filter">
              <span className="visually-hidden">Profissional</span>
              <select
                value={person?.id ?? ''}
                onChange={(event) => go(date, view, event.target.value || null)}
              >
                <option value="">Toda a equipe</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.active ? '' : ' (fora da agenda)'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="pager">
            <button
              type="button"
              className="icon-button"
              aria-label={view === 'week' ? 'Semana anterior' : 'Dia anterior'}
              onClick={() => go(addDays(date, -step))}
            >
              ‹
            </button>
            <button
              type="button"
              className="secondary-button secondary-button--small"
              onClick={() => go(today)}
              disabled={days.includes(today)}
            >
              Hoje
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={view === 'week' ? 'Próxima semana' : 'Próximo dia'}
              onClick={() => go(addDays(date, step))}
            >
              ›
            </button>
          </div>
        </div>
      </div>

      {bookings.status === 'loading' && <p className="page-status">Carregando agenda…</p>}
      {bookings.status === 'error' && (
        <p className="notice" role="alert">
          Não foi possível carregar a agenda. Tente de novo.
        </p>
      )}

      {bookings.status === 'success' && view === 'day' && (
        <DayList
          bookings={byDay.get(date) ?? []}
          timeZone={business.timeZone}
          now={now}
          onChanged={bookings.reload}
        />
      )}

      {bookings.status === 'success' && view === 'week' && (
        <ol className="week">
          {days.map((day) => (
            <WeekDay
              now={now}
              key={day}
              day={day}
              isToday={day === today}
              bookings={byDay.get(day) ?? []}
              timeZone={business.timeZone}
              href={`?${new URLSearchParams({
                ...(day === today ? {} : { dia: day }),
                ...(person ? { pessoa: person.id } : {}),
              })}`}
            />
          ))}
        </ol>
      )}
    </section>
  )
}

function DayList({
  bookings,
  timeZone,
  now,
  onChanged,
}: {
  bookings: OwnerBooking[]
  timeZone: string
  now: Date
  onChanged: () => void
}) {
  if (bookings.length === 0) return <p className="empty">Nenhum agendamento neste dia.</p>
  const confirmed = bookings.filter((b) => b.status === 'confirmed').length
  return (
    <div className="day-block">
      <p className="day-block__count">
        {pluralize(confirmed, 'agendamento', 'agendamentos')}
      </p>
      <ol className="entries">
        {bookings.map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            timeZone={timeZone}
            now={now}
            onChanged={onChanged}
          />
        ))}
      </ol>
    </div>
  )
}

/** One column of the week: a quick overview. The day view has the details and actions. */
function WeekDay({
  now,
  day,
  isToday,
  bookings,
  timeZone,
  href,
}: {
  now: Date
  day: DateString
  isToday: boolean
  bookings: OwnerBooking[]
  timeZone: string
  href: string
}) {
  return (
    <li className="week-day" data-today={isToday || undefined}>
      <Link to={href} className="week-day__title">
        <span className="week-day__weekday">{formatWeekday(day)}</span>{' '}
        <span className="week-day__date">{Number(day.slice(8))}</span>
        {/* The visible words come first, so voice control can use them. */}
        <span className="visually-hidden">, {formatLongDate(day)}</span>
      </Link>
      {bookings.length === 0 ? (
        <p className="week-day__empty">Livre</p>
      ) : (
        <ul className="week-day__list">
          {bookings.map((booking) => {
            const state = bookingState(booking, now)
            return (
              <li key={booking.id} data-status={booking.status}>
                <span className="week-day__time">
                  {formatTimeIn(booking.start, timeZone)}
                </span>
                <span className="week-day__name">{booking.customer.name}</span>
                {state !== 'cancelled' && (
                  <span className="week-day__service">{booking.service.name}</span>
                )}
                {STATE_TONE[state] && (
                  <span className="week-day__state" data-tone={STATE_TONE[state]}>
                    {STATE_LABEL[state]}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </li>
  )
}
