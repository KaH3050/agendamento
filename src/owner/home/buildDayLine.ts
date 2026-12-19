import type { OwnerBooking, OwnerSchedule, Professional } from '../../data/types'
import { getTeamSlots } from '../../scheduling/team'
import { addDays, parseTime, weekdayOf } from '../../scheduling/time'
import type { DateString } from '../../scheduling/types'
import { isOpenOn, minuteOfDay } from './metrics'

/** A stretch of the line, as shares (0 to 1) of the whole day shown. */
export interface Stretch {
  at: number
  length: number
}

export interface DayRow {
  professional: Pick<Professional, 'id' | 'name' | 'photoUrl'>
  bookings: (Stretch & { booking: OwnerBooking })[]
  /** Each one is a start time the owner can book. */
  free: (Stretch & { start: Date; label: string })[]
}

export interface DayLine {
  /** Hours written along the line, as minutes since midnight. */
  hours: { minute: number; at: number }[]
  hourCount: number
  breakTime: Stretch | null
  /** Where the clock is now, or null when it is outside the line. */
  now: number | null
  rows: DayRow[]
}

const CELL_MIN = 30

interface DayLineInput {
  date: DateString
  isToday: boolean
  /** Any bookings; only confirmed ones are drawn. They must all be on `date`. */
  bookings: OwnerBooking[]
  team: Professional[]
  schedule: OwnerSchedule
  /** The shortest service, which decides whether a short gap is worth offering. */
  shortestMin: number
  timeZone: string
  now: Date
}

/** Works out where everything goes on the line of one day. */
export function buildDayLine(input: DayLineInput): DayLine {
  const { date, schedule, timeZone, now } = input
  const bookings = input.bookings.filter((b) => b.status === 'confirmed')
  const hours = schedule.workingHours.find((h) => h.weekday === weekdayOf(date))

  // Normally the opening hours. If they changed after someone booked, the line
  // stretches so that no booking is ever hidden.
  const starts = bookings.map((b) => minuteOfDay(b.start, timeZone))
  const ends = bookings.map((b, i) => starts[i] + minutesOf(b))
  const from = floorHour(Math.min(...(hours ? [parseTime(hours.opens)] : []), ...starts))
  const to = ceilHour(Math.max(...(hours ? [parseTime(hours.closes)] : []), ...ends))
  const at = (minute: number) => (minute - from) / (to - from)
  const stretch = (minute: number, length: number): Stretch => ({
    at: at(minute),
    length: length / (to - from),
  })

  const people = input.team.filter(
    (p) => p.active || bookings.some((b) => b.professional.id === p.id),
  )
  const nowMinute = minuteOfDay(now, timeZone)

  return {
    hourCount: (to - from) / 60,
    hours: Array.from({ length: (to - from) / 60 }, (_, i) => ({
      minute: from + i * 60,
      at: at(from + i * 60),
    })),
    breakTime:
      hours?.breakStart && hours.breakEnd
        ? stretch(
            parseTime(hours.breakStart),
            parseTime(hours.breakEnd) - parseTime(hours.breakStart),
          )
        : null,
    now: input.isToday && nowMinute >= from && nowMinute <= to ? at(nowMinute) : null,
    rows: people.map((professional) => {
      const own = bookings.filter((b) => b.professional.id === professional.id)
      return {
        professional,
        bookings: own.map((booking) => ({
          ...stretch(minuteOfDay(booking.start, timeZone), minutesOf(booking)),
          booking,
        })),
        free: !professional.active
          ? []
          : getTeamSlots({
              date,
              timeZone,
              serviceDurationMin: Math.min(CELL_MIN, input.shortestMin),
              workingHours: schedule.workingHours,
              blockedDates: schedule.blockedDates.map((b) => b.date),
              // No minimum notice: the owner may book someone at the counter.
              bufferMin: schedule.rules.bufferMin,
              bookings: own.map((b) => ({ ...b, professionalId: professional.id })),
              professionalIds: [professional.id],
              now,
            }).map(({ start, label }) => ({
              ...stretch(parseTime(label), CELL_MIN),
              start,
              label,
            })),
      }
    }),
  }
}

/** Today, or the next day it opens when it is closed and nobody is booked. */
export function dayToShow(
  today: DateString,
  schedule: OwnerSchedule,
  hasBookingsToday: boolean,
): DateString | null {
  if (hasBookingsToday || isOpenOn(schedule, today)) return today
  for (let ahead = 1; ahead <= 14; ahead++) {
    const date = addDays(today, ahead)
    if (isOpenOn(schedule, date)) return date
  }
  return null
}

const minutesOf = (b: OwnerBooking) => (b.end.getTime() - b.start.getTime()) / 60_000
const floorHour = (minute: number) => Math.floor(minute / 60) * 60
const ceilHour = (minute: number) => Math.ceil(minute / 60) * 60
