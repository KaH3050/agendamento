import { parseTime } from './time'
import type { Weekday, WorkingHours } from './types'

export type WorkingHoursErrors = Partial<Record<Weekday, string>>

const TIME_PATTERN = /^\d{2}:\d{2}$/

function isTime(value: string | undefined): value is string {
  if (!value || !TIME_PATTERN.test(value)) return false
  try {
    parseTime(value)
    return true
  } catch {
    return false
  }
}

/**
 * Checks the opening hours of each weekday. Used by the form, to show
 * messages, and by the back end, which must never trust the form.
 */
export function validateWorkingHours(hours: WorkingHours[]): WorkingHoursErrors {
  const errors: WorkingHoursErrors = {}
  const seen = new Set<number>()

  for (const day of hours) {
    if (!Number.isInteger(day.weekday) || day.weekday < 0 || day.weekday > 6) {
      throw new Error(`Invalid weekday ${day.weekday}`)
    }
    if (seen.has(day.weekday)) {
      errors[day.weekday] = 'Este dia aparece mais de uma vez.'
      continue
    }
    seen.add(day.weekday)

    if (!isTime(day.opens) || !isTime(day.closes)) {
      errors[day.weekday] = 'Informe o horário de abertura e de fechamento.'
      continue
    }
    const opens = parseTime(day.opens)
    const closes = parseTime(day.closes)
    if (closes <= opens) {
      errors[day.weekday] = 'O fechamento precisa ser depois da abertura.'
      continue
    }

    const hasStart = Boolean(day.breakStart)
    const hasEnd = Boolean(day.breakEnd)
    if (!hasStart && !hasEnd) continue
    if (!isTime(day.breakStart) || !isTime(day.breakEnd)) {
      errors[day.weekday] = 'Informe o início e o fim do intervalo.'
      continue
    }
    const breakStart = parseTime(day.breakStart)
    const breakEnd = parseTime(day.breakEnd)
    if (breakEnd <= breakStart) {
      errors[day.weekday] = 'O intervalo precisa terminar depois de começar.'
    } else if (breakStart <= opens || breakEnd >= closes) {
      errors[day.weekday] = 'O intervalo precisa ficar dentro do expediente.'
    }
  }

  return errors
}
