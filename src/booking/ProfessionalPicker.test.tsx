import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProfessionalPicker } from './ProfessionalPicker'

const ana = {
  id: 'pro-ana',
  name: 'Dra. Ana Lima',
  specialty: 'Cirurgiã-dentista',
  bio: 'Atende com calma.',
  cutoutUrl: '/team/pro-ana-cutout.webp',
}
const newcomer = { id: 'pro-new', name: 'Lucas Prado', specialty: '', bio: '' }

describe('ProfessionalPicker', () => {
  it('names each radio by the person and describes it by specialty and bio', () => {
    render(
      <ProfessionalPicker professionals={[ana]} selectedId={null} onSelect={() => {}} />,
    )
    const radio = screen.getByRole('radio', { name: 'Dra. Ana Lima' })
    expect(radio).toHaveAccessibleDescription('Cirurgiã-dentista Atende com calma.')
    expect(screen.getByRole('radio', { name: 'Sem preferência' })).toBeChecked()
  })

  it('shows initials for someone with no photo, and no empty description', () => {
    render(
      <ProfessionalPicker
        professionals={[newcomer]}
        selectedId="pro-new"
        onSelect={() => {}}
      />,
    )
    const radio = screen.getByRole('radio', { name: 'Lucas Prado' })
    expect(radio).toBeChecked()
    expect(radio).not.toHaveAttribute('aria-describedby')
    // Once in the "no preference" faces, once in Lucas's own card.
    expect(screen.getAllByText('LP')).toHaveLength(2)
  })

  it('falls back to the round avatar when the cut-out fails to load', () => {
    const { container } = render(
      <ProfessionalPicker professionals={[ana]} selectedId={null} onSelect={() => {}} />,
    )
    fireEvent.error(container.querySelector('.team-card__person')!)
    expect(container.querySelector('.team-card__person')).toBeNull()
    expect(container.querySelector('.team-card__fallback')).not.toBeNull()
  })

  it('reports the choice, and null for no preference', () => {
    const onSelect = vi.fn()
    render(
      <ProfessionalPicker
        professionals={[ana]}
        selectedId="pro-ana"
        onSelect={onSelect}
      />,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Sem preferência' }))
    expect(onSelect).toHaveBeenCalledWith(null)
  })
})
