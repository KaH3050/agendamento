import { describe, expect, it } from 'vitest'
import { getTeamSlots, pickProfessional, type TeamBooking } from './team'
import type { AvailabilityInput } from './types'

// Tuesday 15 December 2026 in São Paulo (UTC-3), checked the evening before.
const spTime = (time: string) => new Date(`2026-12-15T${time}:00-03:00`)

function booking(professionalId: string, start: string, end: string): TeamBooking {
  return { professionalId, start: spTime(start), end: spTime(end), status: 'confirmed' }
}

const base: Omit<AvailabilityInput, 'bookings'> = {
  date: '2026-12-15',
  timeZone: 'America/Sao_Paulo',
  serviceDurationMin: 30,
  workingHours: [{ weekday: 2, opens: '09:00', closes: '10:30' }],
  blockedDates: [],
  now: new Date('2026-12-14T23:00:00Z'),
}

function team(bookings: TeamBooking[], professionalIds = ['ana', 'paulo']) {
  return getTeamSlots({ ...base, bookings, professionalIds }).map((slot) => [
    slot.label,
    slot.professionalIds,
  ])
}

describe('getTeamSlots', () => {
  it('lists who is free at each start time', () => {
    expect(team([booking('ana', '09:00', '09:30')])).toEqual([
      ['09:00', ['paulo']],
      ['09:30', ['ana', 'paulo']],
      ['10:00', ['ana', 'paulo']],
    ])
  })

  it('drops a time only when everyone is busy', () => {
    const bookings = [
      booking('ana', '09:00', '09:30'),
      booking('paulo', '09:00', '09:30'),
    ]
    expect(team(bookings).map(([label]) => label)).toEqual(['09:30', '10:00'])
  })

  it("only looks at the chosen professional's agenda", () => {
    expect(team([booking('ana', '09:00', '09:30')], ['ana'])).toEqual([
      ['09:30', ['ana']],
      ['10:00', ['ana']],
    ])
  })

  it('ignores bookings of people outside the list', () => {
    expect(team([booking('someone-else', '09:00', '10:30')], ['ana'])).toHaveLength(3)
  })

  it('applies the buffer per professional', () => {
    const slots = getTeamSlots({
      ...base,
      bufferMin: 10,
      bookings: [booking('ana', '09:00', '09:30')],
      professionalIds: ['ana', 'paulo'],
    })
    expect(slots.find((s) => s.label === '09:30')?.professionalIds).toEqual(['paulo'])
  })

  it('returns nothing without professionals', () => {
    expect(team([], [])).toEqual([])
  })
})

describe('pickProfessional', () => {
  const day = [booking('ana', '09:00', '09:30'), booking('ana', '10:00', '10:30')]

  it('gives the booking to whoever has fewer bookings that day', () => {
    expect(pickProfessional(['ana', 'paulo'], day)).toBe('paulo')
  })

  it('keeps the team order on a tie', () => {
    expect(pickProfessional(['paulo', 'ana'], [])).toBe('paulo')
  })

  it('does not count cancelled bookings', () => {
    const cancelled = day.map((b) => ({ ...b, status: 'cancelled' as const }))
    expect(pickProfessional(['ana', 'paulo'], cancelled)).toBe('ana')
  })

  it('returns null when nobody is free', () => {
    expect(pickProfessional([], day)).toBeNull()
  })
})
