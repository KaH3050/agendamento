import { useState } from 'react'
import { Link } from 'react-router'
import { useApi } from '../../data/apiContext'
import {
  formatDayMonth,
  formatLongDate,
  formatMonth,
  formatPrice,
  pluralize,
} from '../../lib/format'
import { useAsync } from '../../lib/useAsync'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useNow } from '../../lib/useNow'
import { addMonths, monthBounds, monthOf } from '../../scheduling/calendar'
import { getTeamSlots } from '../../scheduling/team'
import { addDays, dateIn, formatTimeIn, zonedTimeToUtc } from '../../scheduling/time'
import { bookingState } from '../bookingState'
import { useOwnerBusiness } from '../ownerContext'
import { BookingDetails } from './BookingDetails'
import { buildDayLine, dayToShow } from './buildDayLine'
import { BusyHours } from './BusyHours'
import { DayLine, type Selection } from './DayLine'
import { DaySheet } from './DaySheet'
import { GoalPanel } from './GoalPanel'
import {
  busyGrid,
  daysBetween,
  goalProgress,
  runningTotal,
  summarize,
  topServices,
} from './metrics'
import { QuickBooking } from './QuickBooking'
import { RevenueChart } from './RevenueChart'
import { ToConfirm } from './ToConfirm'
import { TopServices } from './TopServices'

/**
 * "Início": the day first, because that is what the owner opens the panel for,
 * then the month. One request brings the bookings of both months, and every
 * number and chart is worked out from that same list, so they always agree.
 */
export function OwnerHomePage() {
  useDocumentTitle('Início')
  const api = useApi()
  const { timeZone } = useOwnerBusiness()
  const now = useNow()
  const [selection, setSelection] = useState<Selection | null>(null)
  const [message, setMessage] = useState('')

  const today = dateIn(now, timeZone)
  const thisMonth = monthBounds(monthOf(today))
  const previous = monthBounds(addMonths(monthOf(today), -1))
  // The next open day may already be in the next month.
  const lastDay = [thisMonth.last, addDays(today, 14)].sort()[1]

  const home = useAsync(async () => {
    const [bookings, schedule, team, services, goal] = await Promise.all([
      api.listBookings(
        zonedTimeToUtc(previous.first, 0, timeZone),
        zonedTimeToUtc(addDays(lastDay, 1), 0, timeZone),
      ),
      api.getOwnerSchedule(),
      api.listProfessionals(),
      api.listAllServices(),
      api.getGoal(),
    ])
    return { bookings, schedule, team, services, goal }
  }, [api, timeZone, previous.first, lastDay])

  if (home.status === 'loading') return <p className="page-status">Carregando o dia…</p>
  if (home.status === 'error') {
    return (
      <div className="page-status" role="alert">
        <p>Não foi possível carregar o início do painel.</p>
        <button type="button" className="secondary-button" onClick={home.reload}>
          Tentar de novo
        </button>
      </div>
    )
  }

  const { bookings, schedule, team, goal } = home.data
  const services = home.data.services.filter((s) => s.active)
  const activeTeam = team.filter((p) => p.active)

  // ---------- The day ----------
  const onDay = (date: string) =>
    bookings.filter((b) => dateIn(b.start, timeZone) === date && b.status === 'confirmed')
  const date = dayToShow(today, schedule, onDay(today).length > 0)
  const dayBookings = date ? onDay(date) : []
  const line =
    date &&
    buildDayLine({
      date,
      isToday: date === today,
      bookings: dayBookings,
      team,
      schedule,
      shortestMin: Math.min(30, ...services.map((s) => s.durationMin)),
      timeZone,
      now,
    })
  const next = dayBookings.find((b) => b.start > now)
  const picked =
    selection?.kind === 'booking' ? bookings.find((b) => b.id === selection.id) : null

  // ---------- The month ----------
  const days = daysBetween(thisMonth.first, thisMonth.last)
  const previousDays = daysBetween(previous.first, previous.last)
  const month = summarize(bookings, days, timeZone, now)
  const lastMonth = summarize(bookings, previousDays, timeZone, now)
  const monthName = formatMonth(monthOf(today).year, monthOf(today).month)
    .split(' ')[0]
    .toLowerCase()

  // Against last month up to the same day: 19 days never beat 30.
  const sameDay = Math.min(days.indexOf(today), previousDays.length - 1)
  const difference =
    month.doneCents - runningTotal(lastMonth.days.map((d) => d.doneCents))[sameDay]
  const pastDays = daysBetween(previous.first, addDays(today, -1))
  const toConfirm = bookings.filter((b) => bookingState(b, now) === 'toConfirm')

  function toggle(wanted: Selection) {
    setMessage('')
    const isSame = JSON.stringify(wanted) === JSON.stringify(selection)
    setSelection(isSame ? null : wanted)
  }

  return (
    <div className="owner-home">
      <section className="day" aria-labelledby="day-title">
        <div className="day__head">
          <div>
            <h1 id="day-title">
              {date === null
                ? 'Sem dias abertos pela frente'
                : date === today
                  ? 'Hoje'
                  : 'Fechado hoje'}
            </h1>
            <p className="day__date">
              {date === null
                ? 'Confira os dias de atendimento em Horários.'
                : date === today
                  ? formatLongDate(today)
                  : `O próximo dia é ${formatLongDate(date)}.`}
            </p>
          </div>
          <p className="day__next">
            {date === today && next && (
              <>
                A seguir: <strong>{next.customer.name}</strong> às{' '}
                {formatTimeIn(next.start, timeZone)}
              </>
            )}
            {date === today && !next && dayBookings.length > 0 && (
              <>Ninguém mais marcado para hoje.</>
            )}
          </p>
          <Link to={date ? `/painel/agenda?dia=${date}` : '/painel/agenda'}>
            Ver na agenda
          </Link>
        </div>

        {line && (
          <DayLine
            line={line}
            timeZone={timeZone}
            now={now}
            selection={selection}
            onSelect={toggle}
          />
        )}
        <p className="status-message" role="status">
          {message}
        </p>

        {picked && (
          <DaySheet
            key={picked.id}
            title={picked.customer.name}
            onClose={() => setSelection(null)}
          >
            <BookingDetails
              booking={picked}
              timeZone={timeZone}
              now={now}
              onChanged={home.reload}
            />
          </DaySheet>
        )}
        {selection?.kind === 'free' && date && (
          <DaySheet
            key={`${selection.professionalId}-${selection.label}`}
            title={`Marcar às ${selection.label} com ${
              team.find((p) => p.id === selection.professionalId)?.name
            }`}
            onClose={() => setSelection(null)}
          >
            <QuickBooking
              professionalId={selection.professionalId}
              start={selection.start}
              services={services}
              fits={(service) =>
                getTeamSlots({
                  date,
                  timeZone,
                  serviceDurationMin: service.durationMin,
                  workingHours: schedule.workingHours,
                  blockedDates: schedule.blockedDates.map((b) => b.date),
                  bufferMin: schedule.rules.bufferMin,
                  bookings: dayBookings.map((b) => ({
                    ...b,
                    professionalId: b.professional.id,
                  })),
                  professionalIds: [selection.professionalId],
                  now,
                }).some((slot) => slot.start.getTime() === selection.start.getTime())
              }
              onBooked={() => {
                setSelection(null)
                setMessage(`Horário das ${selection.label} marcado.`)
                home.reload()
              }}
              onTaken={home.reload}
            />
          </DaySheet>
        )}
      </section>

      <dl className="month-numbers" aria-label={`Números de ${monthName}`}>
        <div className="month-numbers__main">
          <dt>Realizado em {monthName}</dt>
          <dd>{formatPrice(month.doneCents)}</dd>
          {lastMonth.doneCents > 0 && (
            <dd className="month-numbers__note">
              {formatPrice(Math.abs(difference))} {difference >= 0 ? 'a mais' : 'a menos'}{' '}
              que até {formatDayMonth(previousDays[sameDay])}
            </dd>
          )}
        </div>
        <div>
          <dt>Previsto até o dia {days.length}</dt>
          <dd>{formatPrice(month.expectedCents)}</dd>
          <dd className="month-numbers__note">
            em {pluralize(month.upcoming + month.toConfirm, 'horário', 'horários')}
          </dd>
        </div>
        <div>
          <dt>Atendidos</dt>
          <dd>{month.attended}</dd>
          <dd className="month-numbers__note">
            {lastMonth.attended} no mês passado inteiro
          </dd>
        </div>
        <div>
          <dt>Faltas</dt>
          <dd>{month.missed}</dd>
          <dd className="month-numbers__note">
            {month.missedRate === null
              ? 'nenhuma presença marcada'
              : `${Math.round(month.missedRate * 100)}% dos horários`}
          </dd>
        </div>
      </dl>

      <div className="owner-home__grid">
        <section className="panel panel--wide" aria-labelledby="revenue-title">
          <div className="panel__head">
            <h2 id="revenue-title">Faturamento do mês</h2>
          </div>
          <RevenueChart
            month={month}
            lastMonth={lastMonth}
            today={today}
            goalCents={goal?.kind === 'revenue' ? goal.target : null}
          />
        </section>
        <GoalPanel
          progress={goal && goalProgress(goal, month, schedule, today)}
          monthName={monthName}
          onChanged={home.reload}
        />
        <ToConfirm
          bookings={toConfirm}
          timeZone={timeZone}
          now={now}
          onChanged={home.reload}
        />
        <section className="panel" aria-labelledby="services-title">
          <div className="panel__head">
            <h2 id="services-title">Serviços mais vendidos</h2>
            <p className="panel__aside">em {monthName}</p>
          </div>
          <TopServices services={topServices(bookings, days, timeZone)} />
        </section>
        <section className="panel" aria-labelledby="busy-title">
          <div className="panel__head">
            <h2 id="busy-title">Horários mais cheios</h2>
            <p className="panel__aside">do mês passado até ontem</p>
          </div>
          <BusyHours
            grid={busyGrid(bookings, pastDays, schedule, activeTeam.length, timeZone)}
          />
        </section>
      </div>
    </div>
  )
}
