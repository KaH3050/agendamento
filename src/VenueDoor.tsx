import { useRef, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useApi } from './data/apiContext'
import type { Business } from './data/types'
import { formatDayWord } from './lib/format'
import { useAsync } from './lib/useAsync'
import { useNow } from './lib/useNow'
import { morphTo } from './lib/viewTransition'
import { findNextFree } from './scheduling/nextFree'
import { describeOpenStatus } from './scheduling/openStatus'
import { getTeamSlots } from './scheduling/team'
import { addDays, dateIn, zonedTimeToUtc } from './scheduling/time'

/** How far ahead a door looks for the next free time. */
const LOOK_AHEAD_DAYS = 14

/** Downloads the booking page early, so opening a door does not have to wait. */
const preloadBookingPage = () => {
  import('./booking/BookingPage').catch(() => {
    // Offline for a moment: the click will try again.
  })
}

/**
 * One business on the home page, shown as its front door: the photo of the
 * place, its name in its own lettering and, live, whether it is open and when
 * the next free time is.
 */
export function VenueDoor({ business }: { business: Business }) {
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
              // The shortest service fits in the most places.
              serviceDurationMin: Math.min(...live.services.map((s) => s.durationMin)),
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

  function open(event: MouseEvent<HTMLAnchorElement>) {
    // Ctrl, Cmd, Shift or the middle button open a tab or window: leave them alone.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
    const started = morphTo({
      from: coverRef.current,
      name: 'venue-cover',
      waitFor: '.venue__cover',
      // The page gets what is already known, so it can draw the photo at once.
      update: () => navigate(`/${business.slug}`, { state: { business } }),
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
          decoding="async"
        />
      )}
      <div className="door__body">
        <p className="door__category">{business.category}</p>
        <h3 className="door__name">{business.name}</h3>
        {business.tagline && <p className="door__tagline">{business.tagline}</p>}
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
                {formatDayWord(next.date, today)}, {next.slots[0].label}
              </strong>
            </span>
          )}
        </p>
        {/* Its ::after covers the whole door, so a tap anywhere opens the page. */}
        <Link
          className="door__link"
          to={`/${business.slug}`}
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
