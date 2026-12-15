import { useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/authContext'
import { useApi } from '../data/apiContext'
import { summarizeHours } from '../scheduling/hoursSummary'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import {
  SlotUnavailableError,
  type Business,
  type Customer,
  type PublicProfessional,
  type Schedule,
  type Service,
} from '../data/types'
import { formatDuration, formatLongDate, formatPhone, formatPrice } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useNow } from '../lib/useNow'
import { describeNotice } from '../scheduling/bookingRules'
import { monthBounds, monthGrid, monthOf, type Month } from '../scheduling/calendar'
import { getTeamSlots, type TeamSlot } from '../scheduling/team'
import { addDays, dateIn, zonedTimeToUtc } from '../scheduling/time'
import type { DateString } from '../scheduling/types'
import { NotFoundPage } from '../NotFoundPage'
import { CustomerForm } from './CustomerForm'
import { MonthCalendar } from './MonthCalendar'
import { ProfessionalPicker } from './ProfessionalPicker'
import { ServicePicker } from './ServicePicker'
import { SlotPicker } from './SlotPicker'

/** How far ahead customers can book. */
const BOOKING_WINDOW_DAYS = 60

/** Loads the business, then hands over to the booking flow. */
export function BookingPage() {
  const { slug = '' } = useParams()
  const api = useApi()
  const auth = useAuth()
  const isCustomer = auth.status === 'signedIn' && auth.session.role === 'customer'

  const page = useAsync(async () => {
    const business = await api.getBusinessBySlug(slug)
    if (!business) return null
    const [services, professionals, schedule, account] = await Promise.all([
      api.listActiveServices(business.id),
      api.listActiveProfessionals(business.id),
      api.getSchedule(business.id),
      // Signed in as a customer: their details fill the form.
      // If that fails, booking still works with an empty form.
      isCustomer ? api.getMyProfile().catch(() => null) : null,
    ])
    return { business, services, professionals, schedule, account }
  }, [api, slug, isCustomer])

  // Wait to know who is signed in, so the form does not appear empty and then fill up.
  if (page.status === 'loading' || auth.status === 'loading') {
    return <p className="page-status">Carregando…</p>
  }
  if (page.status === 'error') {
    return (
      <p className="page-status">
        Não foi possível carregar a página. Tente de novo em instantes.
      </p>
    )
  }
  if (!page.data) return <NotFoundPage />

  return <BookingFlow {...page.data} />
}

interface BookingFlowProps {
  business: Business
  services: Service[]
  /** The team, in the order the owner listed them. */
  professionals: PublicProfessional[]
  schedule: Schedule
  /** The signed-in customer's details, or null when booking without an account. */
  account: Customer | null
}

function BookingFlow({
  business,
  services,
  professionals,
  schedule,
  account,
}: BookingFlowProps) {
  useDocumentTitle(`Agendar em ${business.name}`)
  const api = useApi()
  const navigate = useNavigate()
  const location = useLocation()
  const formSectionRef = useRef<HTMLElement>(null)

  const now = useNow()
  const today = dateIn(now, business.timeZone)
  const lastBookableDate = addDays(today, BOOKING_WINDOW_DAYS)

  // Only the choices are state. Everything else is calculated from them on each render.
  const [serviceId, setServiceId] = useState<string | null>(null)
  // null is "no preference": the default, and the one with the most free times.
  const [professionalId, setProfessionalId] = useState<string | null>(null)
  const [date, setDate] = useState<DateString | null>(null)
  const [slotStart, setSlotStart] = useState<number | null>(null)
  const [month, setMonth] = useState<Month>(monthOf(today))
  const [notice, setNotice] = useState<string | null>(null)
  const [customer, setCustomer] = useState<Customer>(() =>
    account
      ? { ...account, phone: formatPhone(account.phone) }
      : { name: '', phone: '', email: '' },
  )
  const [note, setNote] = useState('')
  // Times the server refused, hidden at once instead of waiting for a reload.
  const [refusedStarts, setRefusedStarts] = useState<number[]>([])

  const service = services.find((s) => s.id === serviceId) ?? null
  const professional = professionals.find((p) => p.id === professionalId) ?? null
  // With only one person there is nothing to choose, so the step is skipped.
  const hasTeamChoice = professionals.length > 1
  // Whose agendas to look at. Kept in useMemo so the slot lists below are not
  // worked out again on every render just because this array is new.
  const lookAt = useMemo(
    () => (professionalId ? [professionalId] : professionals.map((p) => p.id)),
    [professionalId, professionals],
  )
  const stepOffset = hasTeamChoice ? 1 : 0

  const busy = useAsync(() => {
    const { first, last } = monthBounds(month)
    return api.listBusyTimes(
      business.id,
      zonedTimeToUtc(first, 0, business.timeZone),
      zonedTimeToUtc(addDays(last, 1), 0, business.timeZone),
    )
  }, [api, business.id, business.timeZone, month.year, month.month])

  // Free slots for every day of the visible month. useMemo skips the work
  // when nothing it depends on has changed since the last render.
  const busyBookings = busy.status === 'success' ? busy.data : null
  const slotsByDate = useMemo(() => {
    const result = new Map<DateString, TeamSlot[]>()
    if (!service || !busyBookings) return result
    for (const day of monthGrid(month)) {
      if (!day || day < today || day > lastBookableDate) continue
      result.set(
        day,
        getTeamSlots({
          date: day,
          timeZone: business.timeZone,
          serviceDurationMin: service.durationMin,
          workingHours: schedule.workingHours,
          blockedDates: schedule.blockedDates,
          minNoticeMin: schedule.rules.minNoticeMin,
          bufferMin: schedule.rules.bufferMin,
          bookings: busyBookings,
          professionalIds: lookAt,
          now,
        }),
      )
    }
    return result
  }, [
    service,
    busyBookings,
    month,
    now,
    today,
    lastBookableDate,
    business.timeZone,
    schedule,
    lookAt,
  ])

  // The chosen day has its own request, so paging the calendar to another
  // month never changes the times already on screen.
  const dayBusy = useAsync(() => {
    if (!date) return Promise.resolve([])
    return api.listBusyTimes(
      business.id,
      zonedTimeToUtc(date, 0, business.timeZone),
      zonedTimeToUtc(addDays(date, 1), 0, business.timeZone),
    )
  }, [api, business.id, business.timeZone, date])

  const dayBookings = dayBusy.status === 'success' ? dayBusy.data : null
  const daySlots = useMemo(() => {
    if (!service || !date || !dayBookings) return []
    return getTeamSlots({
      date,
      timeZone: business.timeZone,
      serviceDurationMin: service.durationMin,
      workingHours: schedule.workingHours,
      blockedDates: schedule.blockedDates,
      minNoticeMin: schedule.rules.minNoticeMin,
      bufferMin: schedule.rules.bufferMin,
      bookings: dayBookings,
      professionalIds: lookAt,
      now,
    }).filter((s) => !refusedStarts.includes(s.start.getTime()))
  }, [
    service,
    date,
    dayBookings,
    business.timeZone,
    schedule,
    now,
    refusedStarts,
    lookAt,
  ])
  const slot = daySlots.find((s) => s.start.getTime() === slotStart) ?? null

  function chooseService(id: string) {
    setServiceId(id)
    setSlotStart(null)
    setNotice(null)
  }

  function chooseProfessional(id: string | null) {
    setProfessionalId(id)
    setSlotStart(null)
    setNotice(null)
    // A time refused for one person may be free with another.
    setRefusedStarts([])
  }

  function chooseDate(day: DateString) {
    setDate(day)
    setSlotStart(null)
    setNotice(null)
  }

  function chooseSlot(start: number) {
    setSlotStart(start)
    setNotice(null)
    // On phones the form is below the agenda, so bring it into view. Wait one frame:
    // the form only appears after React renders the new choice.
    const isSingleColumn = window.matchMedia?.('(max-width: 59.99rem)').matches
    if (!isSingleColumn) return
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      })
    })
  }

  async function confirm(details: Customer, bookingNote: string | undefined) {
    if (!service || !slot) return
    try {
      const { cancelToken } = await api.createBooking({
        businessId: business.id,
        serviceId: service.id,
        // Left out for "no preference": the back end picks someone free.
        professionalId: professional?.id,
        start: slot.start,
        customer: details,
        note: bookingNote,
      })
      navigate(`/agendamento/${cancelToken}`, { state: { justBooked: true } })
    } catch (error) {
      if (error instanceof SlotUnavailableError) {
        setRefusedStarts((current) => [...current, slot.start.getTime()])
        setSlotStart(null)
        setNotice('Esse horário não está mais disponível. Escolha outro horário.')
        busy.reload()
        dayBusy.reload()
      } else {
        setNotice('Não foi possível confirmar o agendamento. Tente de novo.')
      }
    }
  }

  const dateLabel = date ? formatLongDate(date) : ''
  const hours = summarizeHours(schedule.workingHours)
  const noticeLine = describeNotice(schedule.rules.minNoticeMin)

  return (
    <div className="booking">
      <header className="booking__header">
        <p className="demo-note">Demonstração com dados fictícios</p>
        <h1>{business.name}</h1>
        <dl className="letterhead">
          <div>
            <dt>Endereço</dt>
            <dd>{business.address}</dd>
          </div>
          {hours.length > 0 && (
            <div>
              <dt>Horário</dt>
              <dd>
                <ul className="letterhead__hours">
                  {hours.map((line) => (
                    <li key={line.days}>
                      <span>{line.days}</span> <span>{line.hours}</span>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>
      </header>

      <div className="booking__columns">
        <div className="booking__column">
          <section className="step" aria-labelledby="step-service">
            <h2 id="step-service">
              <span className="step__number">1</span> Serviço
            </h2>
            <ServicePicker
              services={services}
              selectedId={serviceId}
              onSelect={chooseService}
            />
          </section>

          {service && hasTeamChoice && (
            <section className="step" aria-labelledby="step-professional">
              <h2 id="step-professional">
                <span className="step__number">2</span> Profissional
              </h2>
              <ProfessionalPicker
                professionals={professionals}
                selectedId={professionalId}
                onSelect={chooseProfessional}
              />
              {professionals.some((p) => p.photoUrl) && (
                <p className="team-picker__credit">
                  Pessoas e fotos fictícias, geradas por IA para a demonstração.
                </p>
              )}
            </section>
          )}

          {service && (
            <section className="step" aria-labelledby="step-day">
              <h2 id="step-day">
                <span className="step__number">{2 + stepOffset}</span> Dia
              </h2>
              {/* Explains why today, or tomorrow, can show no times at all. */}
              {noticeLine && <p className="step__hint">{noticeLine}</p>}
              {busy.status === 'error' ? (
                <p className="empty">
                  Não foi possível carregar os horários. Tente de novo.
                </p>
              ) : (
                <MonthCalendar
                  month={month}
                  minMonth={monthOf(today)}
                  maxMonth={monthOf(lastBookableDate)}
                  today={today}
                  selectedDate={date}
                  isLoading={busy.status === 'loading'}
                  isAvailable={(day) => (slotsByDate.get(day)?.length ?? 0) > 0}
                  onMonthChange={setMonth}
                  onSelect={chooseDate}
                />
              )}
            </section>
          )}
        </div>

        <div className="booking__column">
          {!(service && date) && (
            // Only shown on wide screens, where this column would otherwise start empty.
            <div className="agenda-placeholder">
              <p className="agenda-placeholder__title">Horários livres</p>
              <p>
                {service
                  ? 'Escolha um dia no calendário.'
                  : 'Escolha um serviço primeiro.'}
              </p>
            </div>
          )}

          {service && date && (
            <section className="step" aria-labelledby="step-time">
              <h2 id="step-time">
                <span className="step__number">{3 + stepOffset}</span> Horário
              </h2>
              {notice && (
                <p className="notice" role="alert">
                  {notice}
                </p>
              )}
              {dayBusy.status === 'loading' && (
                <p className="empty">Carregando horários…</p>
              )}
              {dayBusy.status === 'error' && (
                <p className="empty">
                  Não foi possível carregar os horários. Tente de novo.
                </p>
              )}
              {dayBusy.status === 'success' && (
                <SlotPicker
                  slots={daySlots}
                  dateLabel={dateLabel}
                  selectedStart={slotStart}
                  onSelect={chooseSlot}
                />
              )}
            </section>
          )}

          <section
            ref={formSectionRef}
            className="step"
            aria-labelledby="step-details"
            hidden={!(service && slot)}
          >
            <h2 id="step-details">
              <span className="step__number">{4 + stepOffset}</span> Seus dados
            </h2>
            {account ? (
              <p className="account-note">
                Agendando com a sua conta. O horário vai aparecer em{' '}
                <Link to="/conta">Minha conta</Link>.
              </p>
            ) : (
              <p className="account-note">
                Tem conta?{' '}
                <Link to="/conta/entrar" state={{ from: location.pathname }}>
                  Entre
                </Link>{' '}
                para guardar este horário em Minha conta. Sem conta também funciona.
              </p>
            )}
            {service && slot && (
              <CustomerForm
                values={customer}
                onValuesChange={setCustomer}
                note={note}
                onNoteChange={setNote}
                businessName={business.name}
                onSubmit={confirm}
                summary={
                  <dl className="summary">
                    <div>
                      <dt>Serviço</dt>
                      <dd>
                        {service.name}, {formatDuration(service.durationMin)}
                      </dd>
                    </div>
                    {hasTeamChoice && (
                      <div>
                        <dt>Com</dt>
                        <dd>{professional ? professional.name : 'Quem estiver livre'}</dd>
                      </div>
                    )}
                    <div>
                      <dt>Quando</dt>
                      <dd>
                        {dateLabel}, às {slot.label}
                      </dd>
                    </div>
                    <div>
                      <dt>Valor</dt>
                      <dd>{formatPrice(service.priceCents)}, pago no local</dd>
                    </div>
                  </dl>
                }
              />
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
