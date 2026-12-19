import type { Goal, OwnerBooking, OwnerSchedule } from '../../data/types'
import { addDays, dateIn, parseTime, weekdayOf } from '../../scheduling/time'
import type { DateString, Weekday } from '../../scheduling/types'
import { bookingState } from '../bookingState'

/*
 * Everything the numbers and charts of "Início" show. Plain functions: they
 * take bookings and give numbers, know nothing about React, and are tested
 * on their own.
 *
 * Two words matter. "Done" is money from customers the owner marked as
 * attended. "Expected" is what is booked but not attended yet, including
 * past bookings still to confirm. No-shows and cancellations are neither.
 */

export function daysBetween(first: DateString, last: DateString): DateString[] {
  const days: DateString[] = []
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day)
  return days
}

export interface DayRevenue {
  date: DateString
  doneCents: number
  expectedCents: number
}

export interface PeriodSummary {
  doneCents: number
  expectedCents: number
  attended: number
  missed: number
  toConfirm: number
  /** Still ahead, or happening now. */
  upcoming: number
  /** Share of no-shows among the answers given, or null without any answer. */
  missedRate: number | null
  days: DayRevenue[]
}

/** Adds up the bookings that fall on `days`. Others are ignored. */
export function summarize(
  bookings: OwnerBooking[],
  days: DateString[],
  timeZone: string,
  now: Date,
): PeriodSummary {
  const byDate = new Map<DateString, DayRevenue>(
    days.map((date) => [date, { date, doneCents: 0, expectedCents: 0 }]),
  )
  const count = { attended: 0, missed: 0, toConfirm: 0, upcoming: 0 }

  for (const booking of bookings) {
    const day = byDate.get(dateIn(booking.start, timeZone))
    const state = bookingState(booking, now)
    if (!day || state === 'cancelled') continue
    if (state === 'attended') day.doneCents += booking.priceCents
    else if (state !== 'missed') day.expectedCents += booking.priceCents
    count[state === 'inProgress' ? 'upcoming' : state] += 1
  }

  const revenue = [...byDate.values()]
  const answered = count.attended + count.missed
  return {
    ...count,
    doneCents: revenue.reduce((sum, d) => sum + d.doneCents, 0),
    expectedCents: revenue.reduce((sum, d) => sum + d.expectedCents, 0),
    missedRate: answered === 0 ? null : count.missed / answered,
    days: revenue,
  }
}

/** [3, 0, 5] → [3, 3, 8] */
export function runningTotal(values: number[]): number[] {
  let total = 0
  return values.map((value) => (total += value))
}

export function isOpenOn(schedule: OwnerSchedule, date: DateString): boolean {
  return (
    schedule.workingHours.some((h) => h.weekday === weekdayOf(date)) &&
    !schedule.blockedDates.some((b) => b.date === date)
  )
}

export type Pace = 'reached' | 'booked' | 'onTrack' | 'behind'

export interface GoalProgress {
  goal: Goal
  done: number
  expected: number
  missing: number
  /** Open days left this month, today included. */
  openDaysLeft: number
  /** What each open day left must bring, rounded up. Null without days left. */
  perDay: number | null
  pace: Pace
}

/**
 * Reached: done is enough. Booked: it will be, if everyone booked comes.
 * Otherwise the pace compares what is done with the share of open days that
 * already passed, so a closed Monday does not look like a bad day.
 */
export function goalProgress(
  goal: Goal,
  month: PeriodSummary,
  schedule: OwnerSchedule,
  today: DateString,
): GoalProgress {
  const isMoney = goal.kind === 'revenue'
  const done = isMoney ? month.doneCents : month.attended
  const expected = isMoney ? month.expectedCents : month.toConfirm + month.upcoming
  const missing = Math.max(0, goal.target - done)

  const openDays = month.days.filter((d) => isOpenOn(schedule, d.date))
  const passed = openDays.filter((d) => d.date < today).length
  const openDaysLeft = openDays.length - passed
  const shouldHave = openDays.length === 0 ? 0 : (goal.target * passed) / openDays.length

  let pace: Pace = done >= shouldHave ? 'onTrack' : 'behind'
  if (done + expected >= goal.target) pace = 'booked'
  if (missing === 0) pace = 'reached'

  return {
    goal,
    done,
    expected,
    missing,
    openDaysLeft,
    perDay: openDaysLeft === 0 ? null : Math.ceil(missing / openDaysLeft),
    pace,
  }
}

export interface ServiceSales {
  id: string
  name: string
  count: number
  cents: number
}

/** What was booked on `days`, without no-shows and cancellations, the most popular first. */
export function topServices(
  bookings: OwnerBooking[],
  days: DateString[],
  timeZone: string,
): ServiceSales[] {
  const wanted = new Set(days)
  const byId = new Map<string, ServiceSales>()
  for (const { status, attendance, start, service, priceCents } of bookings) {
    if (status === 'cancelled' || attendance === 'missed') continue
    if (!wanted.has(dateIn(start, timeZone))) continue
    const sales = byId.get(service.id) ?? { ...service, count: 0, cents: 0 }
    byId.set(service.id, {
      id: service.id,
      name: service.name,
      count: sales.count + 1,
      cents: sales.cents + priceCents,
    })
  }
  return [...byId.values()].sort((a, b) => b.count - a.count || b.cents - a.cents)
}

export interface BusyCell {
  weekday: Weekday
  hour: number
  /** Share of the team's time that was booked, 0 to 1. Null while closed. */
  share: number | null
}

export interface BusyGrid {
  weekdays: Weekday[]
  hours: number[]
  cells: BusyCell[]
}

/**
 * How full each hour of the week usually is: the minutes booked divided by the
 * minutes the team could have worked on `days`. Counting bookings instead
 * would make a 90-minute session look as light as a quick trim.
 */
export function busyGrid(
  bookings: OwnerBooking[],
  days: DateString[],
  schedule: OwnerSchedule,
  teamSize: number,
  timeZone: string,
): BusyGrid {
  const openDays = days.filter((d) => isOpenOn(schedule, d))
  const isOpenDay = new Set(openDays)
  const dayCount = new Map<number, number>()
  for (const day of openDays) {
    dayCount.set(weekdayOf(day), (dayCount.get(weekdayOf(day)) ?? 0) + 1)
  }

  const bookedMin = new Map<string, number>()
  for (const { status, start, end } of bookings) {
    const date = dateIn(start, timeZone)
    if (status === 'cancelled' || !isOpenDay.has(date)) continue
    const from = minuteOfDay(start, timeZone)
    const to = from + (end.getTime() - start.getTime()) / 60_000
    for (let hour = Math.floor(from / 60); hour * 60 < to; hour++) {
      const key = `${weekdayOf(date)}-${hour}`
      bookedMin.set(key, (bookedMin.get(key) ?? 0) + overlap(from, to, hour * 60))
    }
  }

  const week = schedule.workingHours.toSorted((a, b) => a.weekday - b.weekday)
  const first = Math.min(...week.map((h) => Math.floor(parseTime(h.opens) / 60)))
  const last = Math.max(...week.map((h) => Math.ceil(parseTime(h.closes) / 60)))
  const hours = week.length === 0 ? [] : range(first, last)

  return {
    weekdays: week.map((h) => h.weekday),
    hours,
    cells: week.flatMap((day) =>
      hours.map((hour) => {
        const at = hour * 60
        const openMin = overlap(parseTime(day.opens), parseTime(day.closes), at)
        const breakMin =
          day.breakStart && day.breakEnd
            ? overlap(parseTime(day.breakStart), parseTime(day.breakEnd), at)
            : 0
        const capacity =
          (openMin - breakMin) * teamSize * (dayCount.get(day.weekday) ?? 0)
        const booked = bookedMin.get(`${day.weekday}-${hour}`) ?? 0
        return {
          weekday: day.weekday,
          hour,
          // The hours or the team may have changed since, so never over 100%.
          share: capacity > 0 ? Math.min(1, booked / capacity) : null,
        }
      }),
    ),
  }
}

/** Minutes since midnight on the business's clock. */
export function minuteOfDay(instant: Date, timeZone: string): number {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).format(instant)
  return parseTime(time)
}

/** How many minutes of [from, to) fall in the hour that starts at `hourStart`. */
function overlap(from: number, to: number, hourStart: number): number {
  return Math.max(0, Math.min(to, hourStart + 60) - Math.max(from, hourStart))
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from }, (_, index) => from + index)
}
