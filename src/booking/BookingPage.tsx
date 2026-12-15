import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useAuth } from '../auth/authContext'
import { useApi } from '../data/apiContext'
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
import { getTeamSlots, type TeamBooking, type TeamSlot } from '../scheduling/team'
import { addDays, dateIn, zonedTimeToUtc } from '../scheduling/time'
import type { DateString } from '../scheduling/types'
import { NotFoundPage } from '../NotFoundPage'
import { useSiteBrand } from '../siteBrand'
import { BusinessHeader } from './BusinessHeader'
import { CustomerForm } from './CustomerForm'
import { ProfessionalPicker, type NextFree } from './ProfessionalPicker'
import { ServicePicker } from './ServicePicker'
import { SlotPicker } from './SlotPicker'
import { WeekStrip } from './WeekStrip'

/** How far ahead customers can book. */
const BOOKING_WINDOW_DAYS = 60
/** How far each card looks for its person's next free time. */
const NEXT_FREE_DAYS = 21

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
  useBusinessTheme(business.theme)
  useSiteBrand({
    name: business.name,
    logoUrl: business.logoUrl,
    href: `/${business.slug}`,
  })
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
  const [weekStart, setWeekStart] = useState<DateString>(today)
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
  const allIds = useMemo(() => professionals.map((p) => p.id), [professionals])
  // Whose agendas to look at. Kept in useMemo so the slot lists below are not
  // worked out again on every render just because this array is new.
  const lookAt = useMemo(
    () => (professionalId ? [professionalId] : allIds),
    [professionalId, allIds],
  )

  // Every busy time in the booking window, in one request: the cards need to
  // look ahead for each person's next free time, and the week strip needs
  // every day's count. For a small business that is a short list.
  const busy = useAsync(
    () =>
      api.listBusyTimes(
        business.id,
        zonedTimeToUtc(today, 0, business.timeZone),
        zonedTimeToUtc(addDays(lastBookableDate, 1), 0, business.timeZone),
      ),
    [api, business.id, business.timeZone, today, lastBookableDate],
  )
  const busyBookings = busy.status === 'success' ? busy.data : null

  /**
   * The free times on one day for some of the team, or null while the agenda
   * loads. Rebuilt only when what it reads changes, thanks to useMemo.
   */
  const freeSlots = useMemo(() => {
    if (!service || !busyBookings) return null
    return (day: DateString, ids: string[]): TeamSlot[] =>
      getTeamSlots({
        date: day,
        timeZone: business.timeZone,
        serviceDurationMin: service.durationMin,
        workingHours: schedule.workingHours,
        blockedDates: schedule.blockedDates,
        minNoticeMin: schedule.rules.minNoticeMin,
        bufferMin: schedule.rules.bufferMin,
        bookings: busyBookings as TeamBooking[],
        professionalIds: ids,
        now,
      }).filter((s) => !refusedStarts.includes(s.start.getTime()))
  }, [service, busyBookings, business.timeZone, schedule, now, refusedStarts])

  const nextFree = useMemo(() => {
    const result = new Map<string, NextFree | null>()
    if (!freeSlots) return result
    const options: [string, string[]][] = [
      ['', allIds],
      ...allIds.map((id): [string, string[]] => [id, [id]]),
    ]
    for (const [key, ids] of options) {
      let found: NextFree | null = null
      for (let ahead = 0; ahead <= NEXT_FREE_DAYS; ahead++) {
        const day = addDays(today, ahead)
        if (day > lastBookableDate) break
        const slots = freeSlots(day, ids)
        if (slots.length > 0) {
          found = { date: day, slots: slots.slice(0, 3) }
          break
        }
      }
      result.set(key, found)
    }
    return result
  }, [freeSlots, allIds, today, lastBookableDate])

  const weekCounts = useMemo(() => {
    const counts = new Map<DateString, number>()
    if (!freeSlots) return counts
    for (let i = 0; i < 7; i++) {
      const day = addDays(weekStart, i)
      counts.set(day, day < today ? 0 : freeSlots(day, lookAt).length)
    }
    return counts
  }, [freeSlots, weekStart, today, lookAt])

  const daySlots = useMemo(
    () => (freeSlots && date ? freeSlots(date, lookAt) : []),
    [freeSlots, date, lookAt],
  )
  const slot = daySlots.find((s) => s.start.getTime() === slotStart) ?? null

  function bringFormIntoView() {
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
    bringFormIntoView()
  }

  /** A time tapped on a card: the person, the day and the time in one go. */
  function pickFromCard(id: string | null, day: DateString, start: number) {
    if (id !== professionalId) setRefusedStarts([])
    setProfessionalId(id)
    setDate(day)
    if (day < weekStart || day > addDays(weekStart, 6)) setWeekStart(day)
    setSlotStart(start)
    setNotice(null)
    bringFormIntoView()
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
      } else {
        setNotice('Não foi possível confirmar o agendamento. Tente de novo.')
      }
    }
  }

  const dateLabel = date ? formatLongDate(date) : ''
  const noticeLine = describeNotice(schedule.rules.minNoticeMin)
  const step = (n: number) => (hasTeamChoice ? n + 1 : n)

  return (
    <div className="booking">
      <BusinessHeader business={business} schedule={schedule} now={now} />

      <div className="booking__steps">
        <section
          className="step step--narrow"
          id="servico"
          aria-labelledby="step-service"
        >
          <h2 id="step-service">
            <span className="step__number">1</span> Serviço
          </h2>
          <ServicePicker
            services={services}
            selectedId={serviceId}
            onSelect={chooseService}
          />
        </section>

        {/* Full width: the spotlight puts text and a large portrait side by side. */}
        {service && hasTeamChoice && (
          <section className="step" id="profissional" aria-labelledby="step-professional">
            <h2 id="step-professional">
              <span className="step__number">2</span> Profissional
            </h2>
            <ProfessionalPicker
              professionals={professionals}
              selectedId={professionalId}
              onSelect={chooseProfessional}
              nextFree={nextFree}
              today={today}
              onPickSlot={pickFromCard}
            />
          </section>
        )}

        <div className="booking__columns">
          <div className="booking__column">
            {service && (
              <section className="step" id="dia" aria-labelledby="step-day">
                <h2 id="step-day">
                  <span className="step__number">{step(2)}</span> Dia e horário
                </h2>
                {/* Explains why today, or tomorrow, can show no times at all. */}
                {noticeLine && <p className="step__hint">{noticeLine}</p>}
                {busy.status === 'error' ? (
                  <p className="empty">
                    Não foi possível carregar os horários. Tente de novo.
                  </p>
                ) : (
                  <WeekStrip
                    start={weekStart}
                    today={today}
                    lastDate={lastBookableDate}
                    selectedDate={date}
                    freeCount={(day) => (freeSlots ? (weekCounts.get(day) ?? 0) : null)}
                    onWeekChange={setWeekStart}
                    onSelect={chooseDate}
                  />
                )}

                {notice && (
                  <p className="notice" role="alert">
                    {notice}
                  </p>
                )}
                {date && busy.status === 'loading' && (
                  <p className="empty">Carregando horários…</p>
                )}
                {date && freeSlots && (
                  <SlotPicker
                    slots={daySlots}
                    dateLabel={dateLabel}
                    selectedStart={slotStart}
                    onSelect={chooseSlot}
                  />
                )}
              </section>
            )}
          </div>

          <div className="booking__column">
            {service && !slot && (
              // Only shown on wide screens, where this column would otherwise sit empty.
              <div className="agenda-placeholder">
                <p className="agenda-placeholder__title">Seus dados</p>
                <p>Escolha um dia e um horário para preencher seus dados.</p>
              </div>
            )}

            <section
              ref={formSectionRef}
              className="step"
              id="dados"
              aria-labelledby="step-details"
              hidden={!(service && slot)}
            >
              <h2 id="step-details">
                <span className="step__number">{step(3)}</span> Seus dados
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
                          <dd>
                            {professional ? professional.name : 'Quem estiver livre'}
                          </dd>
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

      {service && (
        <BookingBar
          service={service}
          professional={professional}
          when={slot ? `${dateLabel}, ${slot.label}` : null}
          next={
            !date || !slot
              ? { label: date ? 'Escolher horário' : 'Escolher dia', target: 'dia' }
              : { label: 'Preencher dados', target: 'dados' }
          }
        />
      )}
    </div>
  )
}

interface BookingBarProps {
  service: Service
  professional: PublicProfessional | null
  when: string | null
  next: { label: string; target: string }
}

/**
 * Phones only: what has been chosen so far, always in sight, with a button
 * to the next step. On wide screens every step is already on screen.
 */
function BookingBar({ service, professional, when, next }: BookingBarProps) {
  function go() {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document
      .getElementById(next.target)
      ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <div className="booking-bar">
      <p className="booking-bar__summary">
        <span className="booking-bar__main">
          {service.name} · {formatPrice(service.priceCents)}
        </span>
        <span className="booking-bar__sub">
          {[professional && `com ${professional.name}`, when]
            .filter(Boolean)
            .join(' · ') || formatDuration(service.durationMin)}
        </span>
      </p>
      <button type="button" className="booking-bar__action" onClick={go}>
        {next.label}
      </button>
    </div>
  )
}
