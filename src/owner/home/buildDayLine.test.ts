import { describe, expect, it } from 'vitest'
import type { OwnerBooking, OwnerSchedule, Professional } from '../../data/types'
import { buildDayLine, dayToShow } from './buildDayLine'

const schedule: OwnerSchedule = {
  workingHours: [{ weekday: 2, opens: '09:00', closes: '13:00' }], // Tuesdays
  blockedDates: [{ date: '2026-12-22', reason: 'Férias' }],
  rules: { minNoticeMin: 1440, bufferMin: 10 },
}
const person = (id: string, active = true): Professional => ({
  id,
  businessId: 'b',
  name: id,
  specialty: '',
  bio: '',
  active,
})
const at = (hour: number, minutes: number, professional = 'joao'): OwnerBooking => ({
  id: `${professional}-${hour}`,
  status: 'confirmed',
  attendance: null,
  start: new Date(Date.UTC(2026, 11, 15, hour + 3)),
  end: new Date(Date.UTC(2026, 11, 15, hour + 3, minutes)),
  customer: { name: 'Ana', phone: '11900000001' },
  priceCents: 1,
  service: { id: 's', name: 'S', durationMin: minutes },
  professional: { id: professional, name: professional },
})
const build = (bookings: OwnerBooking[], team = [person('joao')], hour = 8) =>
  buildDayLine({
    date: '2026-12-15',
    isToday: true,
    bookings,
    team,
    schedule,
    shortestMin: 30,
    timeZone: 'America/Sao_Paulo',
    now: new Date(Date.UTC(2026, 11, 15, hour + 3)),
  })

describe('buildDayLine', () => {
  it('places bookings as shares of the opening hours', () => {
    const [row] = build([at(10, 60)]).rows
    expect(row.bookings[0]).toMatchObject({ at: 0.25, length: 0.25 })
  })

  it('offers free times without the minimum notice but with the buffer', () => {
    const [row] = build([at(10, 60)]).rows
    // 09:30 would run into 10:00 with its buffer; 11:00 starts inside Ana's.
    expect(row.free.map((f) => f.label)).toEqual(['09:00', '11:30', '12:00', '12:30'])
  })

  it('stretches to show a booking outside the opening hours', () => {
    const line = build([at(14, 30)])
    expect(line.hourCount).toBe(6)
    expect(line.rows[0].bookings[0].at).toBeCloseTo(5 / 6)
  })

  it('keeps someone who left the team only while they have bookings', () => {
    const team = [person('joao'), person('pedro', false)]
    expect(build([], team).rows).toHaveLength(1)
    const [, pedro] = build([at(10, 30, 'pedro')], team).rows
    expect(pedro.free).toEqual([])
  })

  it('shows the clock only inside the line', () => {
    expect(build([], undefined, 10).now).toBe(0.25)
    expect(build([], undefined, 8).now).toBeNull()
  })
})

describe('dayToShow', () => {
  it('skips closed days and days off', () => {
    expect(dayToShow('2026-12-15', schedule, false)).toBe('2026-12-15')
    expect(dayToShow('2026-12-16', schedule, false)).toBe('2026-12-29') // the 22nd is off
    expect(dayToShow('2026-12-16', schedule, true)).toBe('2026-12-16')
    expect(dayToShow('2026-12-16', { ...schedule, workingHours: [] }, false)).toBeNull()
  })
})
