import { parseTime, weekdayOf } from './time'
import type { DateString, WorkingHours } from './types'

const DAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

/** "09:00" → "9h", "09:30" → "9h30" */
export function formatHour(time: string): string {
  const minutes = parseTime(time)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`
}

function describe(day: WorkingHours): string {
  const main = `${formatHour(day.opens)} às ${formatHour(day.closes)}`
  return day.breakStart && day.breakEnd
    ? `${main}, pausa das ${formatHour(day.breakStart)} às ${formatHour(day.breakEnd)}`
    : main
}

export interface HoursLine {
  days: string
  hours: string
}

/**
 * Opening hours in a few readable lines: weekdays in a row with the same
 * hours are joined ("Terça a sexta"). Closed days are left out.
 */
export function summarizeHours(workingHours: WorkingHours[]): HoursLine[] {
  const byDay = new Map(workingHours.map((day) => [day.weekday as number, describe(day)]))
  const lines: HoursLine[] = []
  let weekday = 0

  while (weekday < 7) {
    const hours = byDay.get(weekday)
    if (!hours) {
      weekday++
      continue
    }
    let last = weekday
    while (last + 1 < 7 && byDay.get(last + 1) === hours) last++

    const first = DAY_NAMES[weekday]
    const days =
      last === weekday
        ? first
        : `${first} ${last === weekday + 1 ? 'e' : 'a'} ${DAY_NAMES[last].toLowerCase()}`
    lines.push({ days, hours })
    weekday = last + 1
  }
  return lines
}

/** "9h às 19h" for a given date, or null when the business is closed that day. */
export function hoursOn(
  date: DateString,
  workingHours: WorkingHours[],
  blockedDates: DateString[],
): string | null {
  if (blockedDates.includes(date)) return null
  const day = workingHours.find((h) => h.weekday === weekdayOf(date))
  return day ? `${formatHour(day.opens)} às ${formatHour(day.closes)}` : null
}
