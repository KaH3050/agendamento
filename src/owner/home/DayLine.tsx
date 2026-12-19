import { useEffect, useRef, type CSSProperties } from 'react'
import { Avatar } from '../../booking/Avatar'
import { formatPrice, pluralize } from '../../lib/format'
import { formatMinutes, formatTimeIn } from '../../scheduling/time'
import { bookingState, STATE_LABEL, type BookingState } from '../bookingState'
import type { DayLine as DayLineData, Stretch } from './buildDayLine'

/** What is open under the line: a booking, or a free time to fill. */
export type Selection =
  | { kind: 'booking'; id: string }
  | { kind: 'free'; professionalId: string; start: Date; label: string }

interface DayLineProps {
  line: DayLineData
  timeZone: string
  now: Date
  selection: Selection | null
  onSelect: (selection: Selection) => void
}

/** Positions become CSS variables: the stylesheet decides if the line lies down or stands. */
const place = ({ at, length }: Stretch) =>
  ({ '--at': at, '--length': length }) as CSSProperties

/**
 * The day as a line: one track per professional, with the bookings where they
 * happen and a marker that moves with the clock. It lies across a computer
 * screen and stands up on a phone, where hours go down the page.
 */
export function DayLine({ line, timeZone, now, selection, onSelect }: DayLineProps) {
  const scroller = useRef<HTMLDivElement>(null)

  // On a phone the line scrolls in its own box, so open it at the current hour.
  const startAt = line.now
  const opened = useRef(false)
  useEffect(() => {
    const box = scroller.current
    if (!box || opened.current || startAt === null) return
    opened.current = true
    box.scrollTop = startAt * box.scrollHeight - box.clientHeight / 3
  }, [startAt])

  return (
    <>
      <div className="day-line" ref={scroller}>
        <div
          className="day-line__grid"
          style={
            { '--hours': line.hourCount, '--rows': line.rows.length } as CSSProperties
          }
        >
          <div className="day-line__ruler" aria-hidden="true">
            {line.hours.map(({ minute, at }) => (
              <span
                key={minute}
                // The clock takes the place of the hour it would cover.
                hidden={
                  line.now !== null && Math.abs(line.now - at) * line.hourCount < 0.45
                }
                style={{ '--at': at } as CSSProperties}
              >
                {formatMinutes(minute)}
              </span>
            ))}
            {line.now !== null && (
              <span
                className="day-line__clock"
                style={{ '--at': line.now } as CSSProperties}
              >
                {formatTimeIn(now, timeZone)}
              </span>
            )}
          </div>

          {line.rows.map(({ professional, bookings, free }) => (
            <section
              key={professional.id}
              className="day-line__row"
              aria-label={professional.name}
            >
              <header className="day-line__person">
                <Avatar person={professional} size="small" />
                <h3>{professional.name}</h3>
                <p>
                  {pluralize(bookings.length, 'marcado', 'marcados')}
                  {free.length > 0 && `, ${pluralize(free.length, 'livre', 'livres')}`}
                </p>
              </header>

              <div className="day-line__track">
                {line.breakTime && (
                  <span className="day-line__break" style={place(line.breakTime)}>
                    Intervalo
                  </span>
                )}
                {free.map((cell) => {
                  const isOpen =
                    selection?.kind === 'free' &&
                    selection.professionalId === professional.id &&
                    selection.label === cell.label
                  return (
                    <button
                      key={cell.label}
                      type="button"
                      className="day-line__free"
                      style={place(cell)}
                      aria-label={`Marcar às ${cell.label} com ${professional.name}`}
                      aria-expanded={isOpen}
                      onClick={() =>
                        onSelect({
                          kind: 'free',
                          professionalId: professional.id,
                          start: cell.start,
                          label: cell.label,
                        })
                      }
                    >
                      <span aria-hidden="true">{cell.label}</span>
                    </button>
                  )
                })}
                {/* Before the bookings, so that it passes behind their names. */}
                {line.now !== null && (
                  <span
                    className="day-line__now"
                    style={{ '--at': line.now } as CSSProperties}
                    aria-hidden="true"
                  />
                )}
                {bookings.map(({ booking, ...stretch }) => {
                  const state = bookingState(booking, now)
                  const start = formatTimeIn(booking.start, timeZone)
                  return (
                    <button
                      key={booking.id}
                      type="button"
                      className="day-line__booking"
                      style={place(stretch)}
                      data-state={state}
                      title={`${start} ${booking.customer.name}, ${booking.service.name}`}
                      aria-label={`${start}, ${booking.customer.name}, ${booking.service.name}, ${formatPrice(booking.priceCents)}, ${STATE_LABEL[state].toLowerCase()}`}
                      aria-expanded={
                        selection?.kind === 'booking' && selection.id === booking.id
                      }
                      onClick={() => onSelect({ kind: 'booking', id: booking.id })}
                    >
                      <StateMark state={state} />
                      <span className="day-line__name">
                        {/* A short block only has room for the first name. */}
                        {booking.customer.name.split(' ')[0]}
                        <span>
                          {' '}
                          {booking.customer.name.split(' ').slice(1).join(' ')}
                        </span>
                      </span>
                      <span className="day-line__service">{booking.service.name}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
      <DayLegend line={line} now={now} />
    </>
  )
}

const LEGEND_ORDER: BookingState[] = [
  'attended',
  'toConfirm',
  'missed',
  'inProgress',
  'upcoming',
]

/** Says what the colours mean, only for the states on the line right now. */
function DayLegend({ line, now }: { line: DayLineData; now: Date }) {
  const shown = new Set(
    line.rows.flatMap((row) => row.bookings.map((b) => bookingState(b.booking, now))),
  )
  if (shown.size === 0) return null
  // Hidden from screen readers: each booking already says its own state.
  return (
    <p className="day-legend" aria-hidden="true">
      {LEGEND_ORDER.filter((state) => shown.has(state)).map((state) => (
        <span key={state} data-state={state}>
          {STATE_LABEL[state]}
        </span>
      ))}
    </p>
  )
}

/** A shape as well as a colour, so the state never depends on colour alone. */
function StateMark({ state }: { state: BookingState }) {
  const path = { attended: 'M3 8.5 6.5 12 13 4.5', missed: 'M4 4l8 8M12 4l-8 8' }[
    state as string
  ]
  if (path) {
    return (
      <svg className="state-mark" viewBox="0 0 16 16" aria-hidden="true">
        <path d={path} pathLength={1} />
      </svg>
    )
  }
  return state === 'toConfirm' ? (
    <span className="state-mark state-mark--ask" aria-hidden="true">
      ?
    </span>
  ) : null
}
