import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { createMockApi, DEMO_CUSTOMER_LOGIN } from '../data/mockApi'
import {
  NotSignedInError,
  SamePasswordError,
  TooManyAttemptsError,
  ValidationError,
  type Session,
} from '../data/types'
import { renderApp } from '../test/renderApp'

const ANA: Session = { userId: 'ana', email: 'ana@exemplo.com', role: 'customer' }

const NEW_ACCOUNT = {
  name: 'Ana Souza',
  phone: '11912345678',
  email: 'ana@exemplo.com',
  password: 'senha-antiga',
}

/** Opens /nova-senha the way the e-mail link does: already signed in as Ana. */
function openLink(hash = '') {
  return renderApp({ path: `/nova-senha${hash}`, session: ANA })
}

describe('asking for a password link', () => {
  it('takes the typed e-mail from the login and says a link was sent', async () => {
    const { api, user } = renderApp({ path: '/conta/entrar' })
    const request = vi.spyOn(api, 'requestPasswordReset')

    await user.type(screen.getByLabelText('E-mail'), 'Ana@Exemplo.com')
    await user.click(screen.getByRole('link', { name: 'Esqueci minha senha' }))
    expect(screen.getByLabelText('E-mail')).toHaveValue('Ana@Exemplo.com')
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))

    // Ana has no account here: the answer must be the same as if she did.
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Se existir uma conta com ana@exemplo.com',
    )
    expect(request).toHaveBeenCalledExactlyOnceWith('ana@exemplo.com')
  })

  it('sends nothing for an invalid e-mail or a demo account', async () => {
    const { api, user } = renderApp({ path: '/painel/esqueci-senha' })
    const request = vi.spyOn(api, 'requestPasswordReset')
    const send = screen.getByRole('button', { name: 'Enviar link' })

    await user.click(send)
    expect(screen.getByRole('alert')).toHaveTextContent('Informe seu e-mail.')

    await user.type(screen.getByLabelText('E-mail'), 'dono@exemplo.com')
    await user.click(send)
    expect(screen.getByRole('alert')).toHaveTextContent('conta de demonstração')
    expect(request).not.toHaveBeenCalled()
  })

  it('asks to wait after too many requests', async () => {
    const { api, user } = renderApp({ path: '/conta/esqueci-senha' })
    vi.spyOn(api, 'requestPasswordReset').mockRejectedValue(new TooManyAttemptsError())
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.click(screen.getByRole('button', { name: 'Enviar link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Espere um minuto')
  })
})

describe('choosing the new password', () => {
  it('checks both fields, saves and goes to the account', async () => {
    const { api, user } = openLink()
    const update = vi.spyOn(api, 'updatePassword').mockResolvedValue()

    const password = await screen.findByLabelText('Senha nova')
    const save = screen.getByRole('button', { name: 'Salvar senha' })
    expect(screen.getByText('ana@exemplo.com')).toBeInTheDocument()

    await user.type(password, 'curta')
    await user.click(save)
    expect(screen.getByRole('alert')).toHaveTextContent('Use pelo menos 8 caracteres.')

    await user.clear(password)
    await user.type(password, 'senha-nova')
    await user.type(screen.getByLabelText('Repita a senha'), 'senha-nove')
    await user.click(save)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'As duas senhas estão diferentes.',
    )
    expect(update).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Repita a senha'))
    await user.type(screen.getByLabelText('Repita a senha'), 'senha-nova')
    await user.click(save)
    await vi.waitFor(() =>
      expect(screen.queryByLabelText('Senha nova')).not.toBeInTheDocument(),
    )
    expect(update).toHaveBeenCalledExactlyOnceWith('senha-nova')
  })

  it('says when the password is the current one', async () => {
    const { api, user } = openLink()
    vi.spyOn(api, 'updatePassword').mockRejectedValue(new SamePasswordError())
    await user.type(await screen.findByLabelText('Senha nova'), 'senha-antiga')
    await user.type(screen.getByLabelText('Repita a senha'), 'senha-antiga')
    await user.click(screen.getByRole('button', { name: 'Salvar senha' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Escolha uma senha diferente da atual.',
    )
  })

  it('offers a new link when there is no session', async () => {
    renderApp({ path: '/nova-senha' })
    expect(
      await screen.findByRole('heading', { name: 'Este link não vale mais' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir um link novo' })).toHaveAttribute(
      'href',
      '/conta/esqueci-senha',
    )
  })

  it('does not show the form for an expired link, even when signed in', async () => {
    openLink('#error=access_denied&error_code=otp_expired')
    expect(
      await screen.findByRole('heading', { name: 'Este link não vale mais' }),
    ).toBeInTheDocument()
  })

  it('never changes the password of a shared demo account', async () => {
    renderApp({ path: '/nova-senha', signedInAs: 'owner' })
    expect(
      await screen.findByRole('heading', { name: 'Conta de demonstração' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Senha nova')).not.toBeInTheDocument()
  })
})

describe('mock back end: passwords', () => {
  it('signs in with the new password and no longer with the old one', async () => {
    const api = createMockApi({ bookings: [] })
    await api.signUp(NEW_ACCOUNT)
    await expect(api.updatePassword('curta')).rejects.toThrow(ValidationError)
    await expect(api.updatePassword('senha-antiga')).rejects.toThrow(SamePasswordError)
    await api.updatePassword('senha-nova')
    await api.signOut()

    await expect(api.signIn('ana@exemplo.com', 'senha-antiga')).rejects.toThrow()
    await expect(api.signIn('ana@exemplo.com', 'senha-nova')).resolves.toMatchObject({
      role: 'customer',
    })
  })

  it('needs a session, and never says whether an e-mail has an account', async () => {
    const api = createMockApi({ bookings: [] })
    await expect(api.updatePassword('senha-nova')).rejects.toThrow(NotSignedInError)
    await expect(api.requestPasswordReset('ninguem@exemplo.com')).resolves.toBeUndefined()
    await expect(
      api.requestPasswordReset(DEMO_CUSTOMER_LOGIN.email),
    ).resolves.toBeUndefined()
  })
})
