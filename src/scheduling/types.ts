/** A calendar day in the business's time zone, formatted as YYYY-MM-DD. */
export type DateString = string

/** A time of day on a 24-hour clock, formatted as HH:MM. */
export type TimeString = string

/** 0 = Sunday, 1 = Monday, ..., 6 = Saturday (same as Date.getDay). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

/** Opening hours for one day of the week. A weekday with no entry is a day off. */
export interface WorkingHours {
  weekday: Weekday
  opens: TimeString
  closes: TimeString
  /** Optional break, such as lunch. Both fields must be set together. */
  breakStart?: TimeString
  breakEnd?: TimeString
}

export type BookingStatus = 'confirmed' | 'cancelled'

/** The part of a booking that matters for availability. */
export interface ExistingBooking {
  start: Date
  end: Date
  status: BookingStatus
}

export interface AvailabilityInput {
  /** The day the customer is looking at, in the business's time zone. */
  date: DateString
  /** IANA time zone name, for example "America/Sao_Paulo". */
  timeZone: string
  serviceDurationMin: number
  /** Distance between possible start times. Defaults to 30 minutes. */
  slotIntervalMin?: number
  /** How long before a slot it can still be booked. Defaults to 0 (until it starts). */
  minNoticeMin?: number
  /**
   * Free minutes kept after each booking, for example to get the room ready.
   * Defaults to 0. It may run into the break or past closing time.
   */
  bufferMin?: number
  workingHours: WorkingHours[]
  blockedDates: DateString[]
  bookings: ExistingBooking[]
  /** The current instant. Passed in so tests can control "now". */
  now: Date
}

export interface Slot {
  start: Date
  end: Date
  /** Start time on the business's clock, for example "09:30". */
  label: TimeString
}
