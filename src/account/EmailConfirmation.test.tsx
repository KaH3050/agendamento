import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { EmailNotConfirmedError, TooManyAttemptsError } from '../data/types'
import { renderApp } from '../test/renderApp'

/**
 * Supabase can ask new accounts to confirm their e-mail before signing in.
 * The mock never does, so these tests make it answer the way Supabase would.
 */
async function fillSignUp(user: ReturnType<typeof renderApp>['user']) {
  await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
  await user.type(screen.getByLabelText('Telefone com DDD'), '11912345678')
  await user.type(screen.getByLabelText('E-mail'), ' Ana@Exemplo.com ')
  await user.type(screen.getByLabelText('Senha'), 'senha-forte')
  await user.click(screen.getByRole('button', { name: 'Criar conta' }))
}

describe('accounts that must confirm their e-mail', () => {
  it('explains that a link was sent, instead of showing an error', async () => {
    const { api, user } = renderApp({ path: '/conta/criar' })
    vi.spyOn(api, 'signUp').mockResolvedValue(null)

    await fillSignUp(user)

    expect(
      await screen.findByRole('heading', { name: 'Confirme seu e-mail' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('ana@exemplo.com')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir para a entrada' })).toHaveAttribute(
      'href',
      '/conta/entrar',
    )
  })

  it('asks to wait after too many attempts', async () => {
    const { api, user } = renderApp({ path: '/conta/criar' })
    vi.spyOn(api, 'signUp').mockRejectedValue(new TooManyAttemptsError())

    await fillSignUp(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Muitas tentativas seguidas. Espere um minuto e tente de novo.',
    )
  })

  it('tells someone signing in before confirming what to do', async () => {
    const { api, user } = renderApp({ path: '/conta/entrar' })
    vi.spyOn(api, 'signIn').mockRejectedValue(new EmailNotConfirmedError())

    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'senha-forte')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Confirme seu e-mail pelo link que enviamos e depois entre.',
    )
  })
})
