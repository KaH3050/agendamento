import { formatHour } from './hoursSummary'
import { addDays, dateIn, formatTimeIn, parseTime, weekdayOf } from './time'
import type { DateString, WorkingHours } from './types'

const DAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

export interface OpenStatus {
  isOpen: boolean
  /** "Aberto agora · fecha às 19h", "Fechado · abre amanhã às 9h" */
  text: string
}

function hoursOn(
  date: DateString,
  workingHours: WorkingHours[],
  blockedDates: DateString[],
): WorkingHours | undefined {
  if (blockedDates.includes(date)) return undefined
  const weekday = weekdayOf(date)
  return workingHours.find((day) => day.weekday === weekday)
}

/** Whether the business is open right now, and what happens next, in one line. */
export function describeOpenStatus(
  workingHours: WorkingHours[],
  blockedDates: DateString[],
  now: Date,
  timeZone: string,
): OpenStatus {
  const today = dateIn(now, timeZone)
  const minute = parseTime(formatTimeIn(now, timeZone))
  const day = hoursOn(today, workingHours, blockedDates)

  if (day) {
    const opens = parseTime(day.opens)
    const closes = parseTime(day.closes)
    const pause =
      day.breakStart && day.breakEnd
        ? { start: parseTime(day.breakStart), end: parseTime(day.breakEnd) }
        : null

    if (minute < opens) {
      return { isOpen: false, text: `Fechado · abre hoje às ${formatHour(day.opens)}` }
    }
    if (minute < closes) {
      if (pause && minute >= pause.start && minute < pause.end) {
        return { isOpen: false, text: `Em pausa · volta às ${formatHour(day.breakEnd!)}` }
      }
      if (pause && minute < pause.start) {
        return {
          isOpen: true,
          text: `Aberto agora · pausa às ${formatHour(day.breakStart!)}`,
        }
      }
      return { isOpen: true, text: `Aberto agora · fecha às ${formatHour(day.closes)}` }
    }
  }

  for (let ahead = 1; ahead <= 14; ahead++) {
    const date = addDays(today, ahead)
    const next = hoursOn(date, workingHours, blockedDates)
    if (!next) continue
    const when = ahead === 1 ? 'amanhã' : DAY_NAMES[weekdayOf(date)]
    return { isOpen: false, text: `Fechado · abre ${when} às ${formatHour(next.opens)}` }
  }
  return { isOpen: false, text: 'Fechado' }
}
