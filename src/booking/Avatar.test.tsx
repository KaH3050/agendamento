import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar } from './Avatar'

describe('Avatar', () => {
  it('shows the initials, skipping titles, when there is no photo', () => {
    render(<Avatar professional={{ name: 'Dra. Ana Lima' }} />)
    expect(screen.getByText('AL')).toBeInTheDocument()
  })

  it('shows the photo as decoration, since the name is written beside it', () => {
    const { container } = render(
      <Avatar professional={{ name: 'João Ribeiro', photoUrl: '/team/pro-joao.webp' }} />,
    )
    const img = container.querySelector('img')!
    expect(img).toHaveAttribute('alt', '')
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('falls back to the initials when the photo fails to load', () => {
    const { container } = render(
      <Avatar professional={{ name: 'Pedro Santos', photoUrl: '/team/missing.webp' }} />,
    )
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('PS')).toBeInTheDocument()
  })
})
