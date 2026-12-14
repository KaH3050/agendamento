import { describe, expect, it } from 'vitest'
import { getAvailableSlots } from './availability'
import type { AvailabilityInput, ExistingBooking, WorkingHours } from './types'

// 2026-12-15 is a Tuesday. São Paulo is UTC-3 all year, so 09:00 there is 12:00Z.
const TUESDAY = '2026-12-15'

/** Builds an instant from a São Paulo wall-clock time on TUESDAY. */
function spTime(time: string, date = TUESDAY): Date {
  return new Date(`${date}T${time}:00-03:00`)
}

function booking(
  start: string,
  end: string,
  status: ExistingBooking['status'] = 'confirmed',
): ExistingBooking {
  return { start: spTime(start), end: spTime(end), status }
}

/** A Tuesday from 09:00 to 12:00, nothing booked, checked the evening before. */
function input(overrides: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    date: TUESDAY,
    timeZone: 'America/Sao_Paulo',
    serviceDurationMin: 30,
    workingHours: [{ weekday: 2, opens: '09:00', closes: '12:00' }],
    blockedDates: [],
    bookings: [],
    now: spTime('20:00', '2026-12-14'),
    ...overrides,
  }
}

function labels(overrides: Partial<AvailabilityInput> = {}): string[] {
  return getAvailableSlots(input(overrides)).map((slot) => slot.label)
}

describe('getAvailableSlots', () => {
  it('lists every start time within working hours', () => {
    expect(labels()).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'])
  })

  it('returns slots as real instants with the right end time', () => {
    const [first] = getAvailableSlots(input())
    expect(first.start.toISOString()).toBe('2026-12-15T12:00:00.000Z')
    expect(first.end.toISOString()).toBe('2026-12-15T12:30:00.000Z')
  })

  it('only offers slots that finish by closing time', () => {
    expect(labels({ serviceDurationMin: 45 })).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
    ])
  })

  it('uses the slot interval between start times', () => {
    expect(labels({ slotIntervalMin: 60 })).toEqual(['09:00', '10:00', '11:00'])
  })

  it('returns nothing on a day with no working hours', () => {
    expect(labels({ date: '2026-12-13' })).toEqual([]) // Sunday
  })

  it('returns nothing on a blocked date', () => {
    expect(labels({ blockedDates: [TUESDAY] })).toEqual([])
  })

  it('skips slots that overlap the break', () => {
    const result = labels({
      serviceDurationMin: 60,
      workingHours: [
        {
          weekday: 2,
          opens: '09:00',
          closes: '15:00',
          breakStart: '12:00',
          breakEnd: '13:00',
        },
      ],
    })
    // 11:30 would run into lunch; 13:00 is the first slot after it.
    expect(result).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
      '13:00',
      '13:30',
      '14:00',
    ])
  })

  it('skips slots that overlap a confirmed booking', () => {
    expect(labels({ bookings: [booking('10:00', '10:30')] })).toEqual([
      '09:00',
      '09:30',
      '10:30',
      '11:00',
      '11:30',
    ])
  })

  it('skips slots that only partly overlap a booking', () => {
    // A booking made at an odd time blocks both slots it touches.
    expect(labels({ bookings: [booking('10:15', '10:45')] })).toEqual([
      '09:00',
      '09:30',
      '11:00',
      '11:30',
    ])
  })

  it('allows a slot that starts exactly when a booking ends', () => {
    expect(
      labels({ serviceDurationMin: 60, bookings: [booking('09:00', '10:00')] }),
    ).toEqual(['10:00', '10:30', '11:00'])
  })

  it('ignores cancelled bookings', () => {
    expect(labels({ bookings: [booking('10:00', '10:30', 'cancelled')] })).toHaveLength(6)
  })

  it('hides slots that have already started', () => {
    expect(labels({ now: spTime('10:10') })).toEqual(['10:30', '11:00', '11:30'])
  })

  it('hides a slot that starts right now', () => {
    expect(labels({ now: spTime('10:00') })).toEqual(['10:30', '11:00', '11:30'])
  })

  it('returns nothing for a day in the past', () => {
    expect(labels({ now: spTime('08:00', '2026-12-16') })).toEqual([])
  })

  it('throws when the service duration is not a positive whole number', () => {
    expect(() => getAvailableSlots(input({ serviceDurationMin: 0 }))).toThrow()
    expect(() => getAvailableSlots(input({ serviceDurationMin: 12.5 }))).toThrow()
  })

  it('throws when working hours close before they open', () => {
    const workingHours: WorkingHours[] = [{ weekday: 2, opens: '12:00', closes: '09:00' }]
    expect(() => getAvailableSlots(input({ workingHours }))).toThrow()
  })
})
