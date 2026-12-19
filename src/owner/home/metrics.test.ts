import { describe, expect, it } from 'vitest'
import type { OwnerBooking, OwnerSchedule } from '../../data/types'
import { bookingState } from '../bookingState'
import {
  busyGrid,
  daysBetween,
  goalProgress,
  runningTotal,
  summarize,
  topServices,
} from './metrics'

const TZ = 'America/Sao_Paulo'
/** Tuesday 15 December 2026, noon in São Paulo. */
const NOW = new Date('2026-12-15T15:00:00Z')
const DECEMBER = daysBetween('2026-12-01', '2026-12-31')

/** A booking on a day and hour of December, on São Paulo's clock. */
function booking(
  day: number,
  hour: number,
  overrides: Partial<OwnerBooking> & { minutes?: number } = {},
): OwnerBooking {
  const { minutes = 60, ...rest } = overrides
  const start = new Date(Date.UTC(2026, 11, day, hour + 3))
  return {
    id: `${day}-${hour}`,
    status: 'confirmed',
    attendance: null,
    start,
    end: new Date(start.getTime() + minutes * 60_000),
    customer: { name: 'Ana', phone: '11900000001' },
    priceCents: 5000,
    service: { id: 'cut', name: 'Corte', durationMin: minutes },
    professional: { id: 'joao', name: 'João' },
    ...rest,
  }
}

const schedule: OwnerSchedule = {
  workingHours: [
    {
      weekday: 2,
      opens: '09:00',
      closes: '18:00',
      breakStart: '12:00',
      breakEnd: '13:00',
    },
    { weekday: 6, opens: '09:00', closes: '12:00' },
  ],
  blockedDates: [],
  rules: { minNoticeMin: 0, bufferMin: 0 },
}

describe('bookingState', () => {
  it.each([
    ['upcoming', booking(16, 9)],
    ['inProgress', booking(15, 12)],
    ['toConfirm', booking(15, 11)],
    ['attended', booking(15, 11, { attendance: 'attended' })],
    ['missed', booking(15, 11, { attendance: 'missed' })],
    ['cancelled', booking(16, 9, { status: 'cancelled' })],
  ])('is %s', (state, value) => {
    expect(bookingState(value, NOW)).toBe(state)
  })
})

describe('summarize', () => {
  it('keeps what came in apart from what is only expected', () => {
    const month = summarize(
      [
        booking(1, 9, { attendance: 'attended' }),
        booking(1, 10, { attendance: 'missed' }),
        booking(8, 9), // past, nobody said
        booking(15, 12), // now
        booking(22, 9),
        booking(22, 10, { status: 'cancelled' }),
      ],
      DECEMBER,
      TZ,
      NOW,
    )
    expect(month).toMatchObject({
      doneCents: 5000,
      expectedCents: 15000,
      attended: 1,
      missed: 1,
      toConfirm: 1,
      upcoming: 2,
      missedRate: 0.5,
    })
    expect(month.days[0]).toEqual({
      date: '2026-12-01',
      doneCents: 5000,
      expectedCents: 0,
    })
  })

  it('uses the calendar of the business: late on the 31st is still December', () => {
    const late = booking(31, 23) // 02:00 on 1 January in UTC
    expect(summarize([late], DECEMBER, TZ, NOW).upcoming).toBe(1)
  })

  it('has no no-show rate before any answer', () => {
    expect(summarize([booking(8, 9)], DECEMBER, TZ, NOW).missedRate).toBeNull()
  })
})

describe('goalProgress', () => {
  const progress = (target: number, bookings: OwnerBooking[]) =>
    goalProgress(
      { kind: 'revenue', target },
      summarize(bookings, DECEMBER, TZ, NOW),
      schedule,
      '2026-12-15',
    )

  // Open in December 2026: 1, 5, 8, 12 (passed), 15, 19, 22, 26, 29.
  it('counts only open days, today included', () => {
    const result = progress(10000, [booking(1, 9, { attendance: 'attended' })])
    expect(result).toMatchObject({ missing: 5000, openDaysLeft: 5, perDay: 1000 })
  })

  it.each([
    ['reached', 5000, [booking(1, 9, { attendance: 'attended' })]],
    ['booked', 10000, [booking(1, 9, { attendance: 'attended' }), booking(22, 9)]],
    ['onTrack', 11000, [booking(1, 9, { attendance: 'attended' })]],
    ['behind', 12000, [booking(1, 9, { attendance: 'attended' })]],
  ] as const)('says %s', (pace, target, bookings) => {
    expect(progress(target, [...bookings]).pace).toBe(pace)
  })

  it('counts people when the goal is people', () => {
    const month = summarize(
      [booking(1, 9, { attendance: 'attended' }), booking(8, 9)],
      DECEMBER,
      TZ,
      NOW,
    )
    const result = goalProgress(
      { kind: 'visits', target: 9 },
      month,
      schedule,
      '2026-12-15',
    )
    expect(result).toMatchObject({ done: 1, expected: 1, missing: 8, perDay: 2 })
  })
})

describe('topServices', () => {
  it('ranks by how many, and leaves out who did not come', () => {
    const beard = { id: 'beard', name: 'Barba', durationMin: 30 }
    expect(
      topServices(
        [
          booking(1, 9),
          booking(1, 10, { service: beard, priceCents: 3000 }),
          booking(1, 11, { service: beard, priceCents: 3000 }),
          booking(1, 14, { attendance: 'missed' }),
          booking(1, 15, { status: 'cancelled' }),
        ],
        DECEMBER,
        TZ,
      ),
    ).toEqual([
      { id: 'beard', name: 'Barba', count: 2, cents: 6000 },
      { id: 'cut', name: 'Corte', count: 1, cents: 5000 },
    ])
  })
})

describe('busyGrid', () => {
  it('measures booked time against the time the team had', () => {
    // Two Tuesdays, two people: 240 minutes of work in each hour.
    const grid = busyGrid(
      [booking(1, 9, { minutes: 90 }), booking(8, 9), booking(8, 10)],
      daysBetween('2026-12-01', '2026-12-08'),
      schedule,
      2,
      TZ,
    )
    const share = (weekday: number, hour: number) =>
      grid.cells.find((c) => c.weekday === weekday && c.hour === hour)?.share
    expect(grid.hours).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17])
    expect(share(2, 9)).toBe(120 / 240)
    expect(share(2, 10)).toBe(90 / 240)
    expect(share(2, 12)).toBeNull() // the break
    expect(share(6, 9)).toBe(0)
    expect(share(6, 14)).toBeNull() // closed on Saturday afternoon
  })

  it('is empty when the business never opens', () => {
    const closed = { ...schedule, workingHours: [] }
    expect(busyGrid([], DECEMBER, closed, 1, TZ).hours).toEqual([])
  })
})

it('runningTotal adds up as it goes', () => {
  expect(runningTotal([3, 0, 5])).toEqual([3, 3, 8])
})
