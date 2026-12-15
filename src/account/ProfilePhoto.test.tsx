import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../data/mockApi'
import { NotAllowedError, ValidationError } from '../data/types'
import { renderApp } from '../test/renderApp'
import { checkPhotoFile } from './profilePhoto'

// jsdom cannot draw images, so the crop is replaced by a small fixed image.
vi.mock('./profilePhoto', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./profilePhoto')>()),
  cropToSquare: vi.fn(async () => new Blob(['photo'], { type: 'image/webp' })),
}))

/** The site's bar comes first; pages have a <header> of their own further down. */
const topBar = () => screen.getAllByRole('banner')[0]

const photo = (type = 'image/webp', bytes = 10) => new Blob(['x'.repeat(bytes)], { type })

describe('checkPhotoFile', () => {
  it('takes the usual photo formats up to 15 MB', () => {
    expect(checkPhotoFile({ type: 'image/jpeg', size: 4_000_000 })).toBeNull()
    expect(checkPhotoFile({ type: 'image/png', size: 1 })).toBeNull()
  })

  it('says what is wrong with anything else', () => {
    expect(checkPhotoFile({ type: 'application/pdf', size: 1 })).toBe(
      'Use uma foto em JPG, PNG ou WebP.',
    )
    expect(checkPhotoFile({ type: 'image/jpeg', size: 16 * 1024 * 1024 })).toBe(
      'A foto passa de 15 MB. Escolha uma menor.',
    )
  })
})

describe('setMyPhoto', () => {
  it('keeps the photo on the session, and tells listeners', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'customer' })
    const heard = vi.fn()
    api.onAuthChange(heard)

    const url = await api.setMyPhoto(photo())
    expect(url).toMatch(/^data:image\/webp;base64,/)
    expect((await api.getSession())?.photoUrl).toBe(url)
    expect(heard).toHaveBeenLastCalledWith(expect.objectContaining({ photoUrl: url }))

    expect(await api.setMyPhoto(null)).toBeNull()
    expect((await api.getSession())?.photoUrl).toBeUndefined()
  })

  it('refuses what is not a small image, whatever the page sends', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'customer' })
    await expect(api.setMyPhoto(photo('text/html'))).rejects.toThrow(ValidationError)
    await expect(api.setMyPhoto(photo('image/webp', 2 * 1024 * 1024))).rejects.toThrow(
      ValidationError,
    )
  })

  it('is only for customers', async () => {
    const api = createMockApi({ bookings: [], signedInAs: 'owner' })
    await expect(api.setMyPhoto(photo())).rejects.toThrow(NotAllowedError)
  })
})

describe('profile photo in "Minha conta"', () => {
  it('adds a photo, shows it in the top bar too, and removes it', async () => {
    const { user } = renderApp({ path: '/conta', signedInAs: 'customer' })
    const input = await screen.findByLabelText('Adicionar foto')

    await user.upload(input, new File(['eu'], 'eu.jpg', { type: 'image/jpeg' }))

    expect(await screen.findByText('Trocar foto')).toBeInTheDocument()
    const bar = topBar()
    expect(
      within(bar).getByRole('link', { name: 'Minha conta' }).querySelector('img'),
    ).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Remover' }))
    expect(await screen.findByText('Adicionar foto')).toBeInTheDocument()
    expect(
      within(bar).getByRole('link', { name: 'Minha conta' }).querySelector('img'),
    ).toBeNull()
  })

  it('explains a file that is not a photo', async () => {
    renderApp({ path: '/conta', signedInAs: 'customer' })
    const input = await screen.findByLabelText('Adicionar foto')

    // fireEvent skips the accept filter, as a file dropped by other means would.
    fireEvent.change(input, {
      target: { files: [new File(['%PDF'], 'cv.pdf', { type: 'application/pdf' })] },
    })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Use uma foto em JPG, PNG ou WebP.',
    )
  })
})

describe('top bar', () => {
  it("shows the business's logo and name on its page, and the system's elsewhere", async () => {
    const { unmount } = renderApp({ path: '/barbearia-exemplo' })
    const bar = topBar()
    const brand = await within(bar).findByRole('link', { name: 'Barbearia Exemplo' })
    expect(brand).toHaveAttribute('href', '/barbearia-exemplo')
    expect(brand.querySelector('img')).toHaveAttribute('src', '/logos/barbearia.svg')
    unmount()

    renderApp({ path: '/' })
    expect(within(topBar()).getByRole('link', { name: 'Agendamento' })).toHaveAttribute(
      'href',
      '/',
    )
  })
})
