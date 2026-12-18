import { describe, expect, it, vi } from 'vitest'
import { findNextFree } from './nextFree'
import type { TeamSlot } from './team'

const slot = (label: string): TeamSlot => ({
  start: new Date(`2026-12-16T${label}:00Z`),
  end: new Date(`2026-12-16T${label}:30Z`),
  label,
  professionalIds: ['pro-joao'],
})

describe('findNextFree', () => {
  it('stops at the first day with times and keeps the first three', () => {
    const slotsOn = vi.fn((day: string) =>
      day === '2026-12-16' ? ['09:00', '10:00', '11:00', '12:00'].map(slot) : [],
    )
    const found = findNextFree(slotsOn, '2026-12-14', '2026-12-20')
    expect(found?.date).toBe('2026-12-16')
    expect(found?.slots.map((s) => s.label)).toEqual(['09:00', '10:00', '11:00'])
    expect(slotsOn).toHaveBeenCalledTimes(3)
  })

  it('answers null when nothing is free, including the last day', () => {
    const slotsOn = vi.fn(() => [])
    expect(findNextFree(slotsOn, '2026-12-30', '2027-01-01')).toBeNull()
    expect(slotsOn).toHaveBeenLastCalledWith('2027-01-01')
  })
})
