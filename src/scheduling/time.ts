import type { DateString, TimeString, Weekday } from './types'

const MINUTE_MS = 60_000

/** Converts "HH:MM" to minutes since midnight. "24:00" means the end of the day. */
export function parseTime(time: TimeString): number {
  const match = /^(\d{2}):(\d{2})$/.exec(time)
  if (!match) throw new Error(`Invalid time "${time}", expected HH:MM`)

  const hours = Number(match[1])
  const minutes = Number(match[2])
  const total = hours * 60 + minutes
  if (minutes > 59 || total > 24 * 60) throw new Error(`Invalid time "${time}"`)
  return total
}

/** Converts minutes since midnight to "HH:MM". */
export function formatMinutes(totalMinutes: number): TimeString {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/** Splits "YYYY-MM-DD" into numbers and checks that the day exists. */
function parseDate(date: DateString): [year: number, month: number, day: number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) throw new Error(`Invalid date "${date}", expected YYYY-MM-DD`)

  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    throw new Error(`Invalid date "${date}"`)
  }
  return [year, month, day]
}

/** Weekday of a calendar date. The result does not depend on any time zone. */
export function weekdayOf(date: DateString): Weekday {
  const [year, month, day] = parseDate(date)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() as Weekday
}

/** How many minutes a time zone is ahead of UTC at a given instant (São Paulo: -180). */
function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant)

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value)

  const wallClockAsUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  )
  return Math.round((wallClockAsUtc - instant.getTime()) / MINUTE_MS)
}

/**
 * Turns a wall-clock time in a time zone ("09:00 on 2026-12-15 in São Paulo")
 * into the exact instant it happens (2026-12-15T12:00:00Z).
 */
export function zonedTimeToUtc(
  date: DateString,
  minutes: number,
  timeZone: string,
): Date {
  const [year, month, day] = parseDate(date)
  const wallClockAsUtc = Date.UTC(year, month - 1, day, 0, minutes)

  // Guess with the offset at the wall-clock time, then check again at the result:
  // on daylight saving days the offset can change between the two.
  const firstGuess =
    wallClockAsUtc - offsetMinutes(new Date(wallClockAsUtc), timeZone) * MINUTE_MS
  const offset = offsetMinutes(new Date(firstGuess), timeZone)
  return new Date(wallClockAsUtc - offset * MINUTE_MS)
}

/** Adds whole days to a calendar date. */
export function addDays(date: DateString, days: number): DateString {
  const [year, month, day] = parseDate(date)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/**
 * The calendar date of an instant in a time zone. Near midnight it can differ
 * from the UTC date: 23:00 on the 14th in São Paulo is already the 15th in UTC.
 */
export function dateIn(instant: Date, timeZone: string): DateString {
  // The en-CA locale happens to format dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant)
}

/** Clock time of an instant in a time zone, as "HH:MM". */
export function formatTimeIn(instant: Date, timeZone: string): TimeString {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
  }).format(instant)
}

/** True for a real calendar date written as YYYY-MM-DD. Useful for URL values. */
export function isDateString(value: unknown): value is DateString {
  if (typeof value !== 'string') return false
  try {
    parseDate(value)
    return true
  } catch {
    return false
  }
}
