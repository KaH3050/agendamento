import { describe, expect, it } from 'vitest'
import { buildIcs } from './ics'

describe('buildIcs', () => {
  const ics = buildIcs(
    {
      uid: 'abc@agendamento',
      title: 'Corte, Barbearia Exemplo',
      start: new Date('2026-12-15T12:00:00Z'),
      end: new Date('2026-12-15T12:30:00Z'),
      location: 'Rua Exemplo, 120; São Paulo',
      description: 'Linha 1\nLinha 2',
    },
    new Date('2026-12-14T13:00:00Z'),
  )

  it('writes the event times in UTC', () => {
    expect(ics).toContain('DTSTART:20261215T120000Z\r\n')
    expect(ics).toContain('DTEND:20261215T123000Z\r\n')
    expect(ics).toContain('DTSTAMP:20261214T130000Z\r\n')
  })

  it('escapes commas, semicolons and line breaks', () => {
    expect(ics).toContain('SUMMARY:Corte\\, Barbearia Exemplo\r\n')
    expect(ics).toContain('LOCATION:Rua Exemplo\\, 120\\; São Paulo\r\n')
    expect(ics).toContain('DESCRIPTION:Linha 1\\nLinha 2\r\n')
  })

  it('is a complete calendar with CRLF line endings', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics.replace(/\r\n/g, '')).not.toContain('\n')
  })
})
