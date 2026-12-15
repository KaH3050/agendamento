import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProfessionalPicker, type NextFree } from './ProfessionalPicker'

const ana = {
  id: 'pro-ana',
  name: 'Dra. Ana Lima',
  specialty: 'Cirurgiã-dentista',
  bio: 'Atende com calma.',
  photoUrl: '/team/pro-ana.webp',
}
const newcomer = { id: 'pro-new', name: 'Lucas Prado', specialty: '', bio: '' }

const at = (iso: string) => ({
  start: new Date(iso),
  end: new Date(new Date(iso).getTime() + 30 * 60_000),
  label: iso.slice(11, 16),
})
const tomorrow: NextFree = {
  date: '2026-12-15',
  slots: [at('2026-12-15T09:00:00'), at('2026-12-15T09:30:00')].map((slot) => ({
    ...slot,
    professionalIds: ['pro-ana'],
  })),
}

function renderPicker(overrides: Partial<Parameters<typeof ProfessionalPicker>[0]> = {}) {
  const props = {
    professionals: [ana],
    selectedId: null,
    onSelect: vi.fn(),
    nextFree: new Map<string, NextFree | null>([
      ['', tomorrow],
      ['pro-ana', tomorrow],
    ]),
    today: '2026-12-14',
    onPickSlot: vi.fn(),
    ...overrides,
  }
  render(<ProfessionalPicker {...props} />)
  return props
}

describe('ProfessionalPicker', () => {
  it('names each radio by the person and describes it by specialty and bio', () => {
    renderPicker()
    const radio = screen.getByRole('radio', { name: 'Dra. Ana Lima' })
    expect(radio).toHaveAccessibleDescription('Cirurgiã-dentista Atende com calma.')
    expect(screen.getByRole('radio', { name: 'Sem preferência' })).toBeChecked()
  })

  it('shows when each person is next free, and books from a tap on a time', () => {
    const props = renderPicker()
    expect(screen.getAllByText('amanhã')).toHaveLength(2)
    fireEvent.click(
      screen.getByRole('button', { name: 'Agendar com Dra. Ana Lima amanhã, às 09:30' }),
    )
    expect(props.onPickSlot).toHaveBeenCalledWith(
      'pro-ana',
      '2026-12-15',
      new Date('2026-12-15T09:30:00').getTime(),
    )
  })

  it('says so when someone has nothing free, and while it is still looking', () => {
    renderPicker({
      professionals: [ana, newcomer],
      nextFree: new Map([['pro-ana', null]]),
    })
    expect(
      screen.getByText('Sem horários livres nas próximas semanas'),
    ).toBeInTheDocument()
    // Nothing known yet for "no preference" and the newcomer.
    expect(screen.getAllByText('Procurando horários…')).toHaveLength(2)
  })

  it('shows initials for someone with no photo, and no empty description', () => {
    renderPicker({ professionals: [newcomer], selectedId: 'pro-new' })
    const radio = screen.getByRole('radio', { name: 'Lucas Prado' })
    expect(radio).toBeChecked()
    expect(radio).not.toHaveAttribute('aria-describedby')
    // Once in the "no preference" faces, once in Lucas's own card.
    expect(screen.getAllByText('LP')).toHaveLength(2)
  })

  it('reports the choice, and null for no preference', () => {
    const props = renderPicker({ selectedId: 'pro-ana' })
    fireEvent.click(screen.getByRole('radio', { name: 'Sem preferência' }))
    expect(props.onSelect).toHaveBeenCalledWith(null)
  })
})
