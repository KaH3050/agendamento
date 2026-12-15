/** Rules each business sets for how its customers may book. */
export interface BookingRules {
  /** How long before a slot it can still be booked, in minutes. */
  minNoticeMin: number
  /** Free minutes kept after each booking. */
  bufferMin: number
}

export const NO_RULES: BookingRules = { minNoticeMin: 0, bufferMin: 0 }

const HOUR = 60
const DAY = 24 * HOUR

/** The choices the panel offers. The back end accepts nothing else. */
export const NOTICE_OPTIONS = [0, 30, HOUR, 2 * HOUR, 4 * HOUR, 12 * HOUR, DAY, 2 * DAY]
export const BUFFER_OPTIONS = [0, 5, 10, 15, 20, 30]

export function isValidBookingRules(rules: BookingRules): boolean {
  return (
    NOTICE_OPTIONS.includes(rules.minNoticeMin) &&
    BUFFER_OPTIONS.includes(rules.bufferMin)
  )
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

/** 10 → "10 minutos", 60 → "1 hora", 1440 → "1 dia". */
export function formatMinutesSpan(minutes: number): string {
  if (minutes >= DAY && minutes % DAY === 0) return plural(minutes / DAY, 'dia', 'dias')
  if (minutes >= HOUR && minutes % HOUR === 0) {
    return plural(minutes / HOUR, 'hora', 'horas')
  }
  return plural(minutes, 'minuto', 'minutos')
}

/** The line shown to customers, or null when they can book until the last minute. */
export function describeNotice(minNoticeMin: number): string | null {
  if (minNoticeMin === 0) return null
  return `Agende com pelo menos ${formatMinutesSpan(minNoticeMin)} de antecedência.`
}
