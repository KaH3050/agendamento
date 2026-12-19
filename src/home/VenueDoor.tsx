import { useRef, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApi } from '../data/apiContext'
import type { Business, Service } from '../data/types'
import { formatPrice, formatShortDay } from '../lib/format'
import { useAsync } from '../lib/useAsync'
import { useNow } from '../lib/useNow'
import { morphTo } from '../lib/viewTransition'
import { findNextFree } from '../scheduling/nextFree'
import { describeOpenStatus } from '../scheduling/openStatus'
import { getTeamSlots } from '../scheduling/team'
import { addDays, dateIn, zonedTimeToUtc } from '../scheduling/time'

/** How far ahead a door looks for the next free time. */
const LOOK_AHEAD_DAYS = 14

/** Downloads the booking page early, so opening a door does not have to wait. */
const preloadBookingPage = () => {
  import('../booking/BookingPage').catch(() => {
    // Offline for a moment: the click will try again.
  })
}

/**
 * One business on the home page, shown as its front door. Doors line up in
 * rows, so the list can grow. Each has the photo of the place, its name in its
 * own lettering and, live, whether it is open and when the next free time is.
 */
export function VenueDoor({
  business,
  service = null,
}: {
  business: Business
  /** What was searched for: shown with its price and already chosen inside. */
  service?: Service | null
}) {
  const api = useApi()
  const navigate = useNavigate()
  const now = useNow()
  const coverRef = useRef<HTMLImageElement>(null)
  const today = dateIn(now, business.timeZone)

  const agenda = useAsync(async () => {
    const [services, team, schedule, busy] = await Promise.all([
      api.listActiveServices(business.id),
      api.listActiveProfessionals(business.id),
      api.getSchedule(business.id),
      api.listBusyTimes(
        business.id,
        zonedTimeToUtc(today, 0, business.timeZone),
        zonedTimeToUtc(addDays(today, LOOK_AHEAD_DAYS + 1), 0, business.timeZone),
      ),
    ])
    return { services, team, schedule, busy }
  }, [api, business.id, business.timeZone, today])

  // If this fails the door still works; it just says nothing about times.
  const live = agenda.status === 'success' ? agenda.data : null
  const status =
    live &&
    describeOpenStatus(
      live.schedule.workingHours,
      live.schedule.blockedDates,
      now,
      business.timeZone,
    )
  const next =
    live && live.services.length > 0
      ? findNextFree(
          (day) =>
            getTeamSlots({
              date: day,
              timeZone: business.timeZone,
              // Without a search, the shortest service: it fits in the most places.
              serviceDurationMin:
                service?.durationMin ??
                Math.min(...live.services.map((s) => s.durationMin)),
              workingHours: live.schedule.workingHours,
              blockedDates: live.schedule.blockedDates,
              minNoticeMin: live.schedule.rules.minNoticeMin,
              bufferMin: live.schedule.rules.bufferMin,
              bookings: live.busy,
              professionalIds: live.team.map((p) => p.id),
              now,
            }),
          today,
          addDays(today, LOOK_AHEAD_DAYS),
        )
      : null

  const address = `/${business.slug}${service ? `?servico=${service.id}` : ''}`

  function open(event: MouseEvent<HTMLAnchorElement>) {
    // Ctrl, Cmd, Shift or the middle button open a tab or window: leave them alone.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
    const started = morphTo({
      from: coverRef.current,
      name: 'venue-cover',
      waitFor: '.venue__cover',
      // The page gets what is already known, so it can draw the photo at once.
      update: () => navigate(address, { state: { business } }),
    })
    if (started) event.preventDefault()
  }

  return (
    <li
      className="door"
      data-venue={business.theme}
      onPointerEnter={preloadBookingPage}
      onFocus={preloadBookingPage}
    >
      {business.coverUrl && (
        <img
          ref={coverRef}
          className="door__photo"
          src={business.coverUrl}
          alt=""
          width={1280}
          height={720}
          loading="lazy"
          decoding="async"
        />
      )}
      <div className="door__body">
        <p className="door__category">{business.category}</p>
        <h2 className="door__name">{business.name}</h2>
        {service && (
          <p className="door__service">
            {service.name}, {formatPrice(service.priceCents)}
          </p>
        )}
        <p className="door__live" data-ready={live ? '' : undefined}>
          {status && (
            <span className={status.isOpen ? 'door__status is-open' : 'door__status'}>
              {status.text}
            </span>
          )}
          {next && (
            <span>
              Próximo horário:{' '}
              <strong>
                {formatShortDay(next.date, today)}, {next.slots[0].label}
              </strong>
            </span>
          )}
        </p>
        {/* Its ::after covers the whole door, so a tap anywhere opens the page. */}
        <Link
          className="door__link"
          to={address}
          state={{ business }}
          onClick={open}
          aria-label={`Marcar horário em ${business.name}`}
        >
          Marcar horário
        </Link>
      </div>
    </li>
  )
}
