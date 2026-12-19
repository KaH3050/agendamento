import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEMO_CUSTOMER_LOGIN, DEMO_LOGIN } from '../data/mockApi'
import { freezeClock, renderApp, storedBooking } from '../test/renderApp'

freezeClock()

/** Bookings of the demo customer account: one last week, one on Wednesday. */
const accountBookings = [
  storedBooking({
    id: 'past',
    start: new Date('2026-12-10T14:00:00Z'), // Thursday 10th, 11:00
    end: new Date('2026-12-10T14:30:00Z'),
    accountId: 'customer-demo',
  }),
  storedBooking({
    id: 'next',
    start: new Date('2026-12-16T14:00:00Z'), // Wednesday 16th, 11:00
    end: new Date('2026-12-16T14:30:00Z'),
    accountId: 'customer-demo',
  }),
]

describe('home page', () => {
  it('lists every business, with its next free time', async () => {
    renderApp({ path: '/' })

    const list = await screen.findByRole('list', { name: 'Empresas' })
    expect(
      within(list).getByRole('link', { name: 'Marcar horário em Barbearia Exemplo' }),
    ).toHaveAttribute('href', '/barbearia-exemplo')
    expect(
      within(list).getByRole('link', { name: 'Marcar horário em Clínica Sorriso' }),
    ).toHaveAttribute('href', '/clinica-sorriso')
    expect(within(list).getByText('Odontologia')).toBeInTheDocument()
    expect(await within(list).findAllByText(/Próximo horário:/)).toHaveLength(2)
  })

  it('offers each account and the panel in the top bar', async () => {
    renderApp({ path: '/' })
    const bar = screen.getByRole('navigation', { name: 'Conta' })
    expect(await within(bar).findByRole('link', { name: 'Entrar' })).toHaveAttribute(
      'href',
      '/conta/entrar',
    )
    expect(within(bar).getByRole('link', { name: 'Criar conta' })).toHaveAttribute(
      'href',
      '/conta/criar',
    )
    expect(within(bar).getByRole('link', { name: 'Painel do dono' })).toHaveAttribute(
      'href',
      '/painel',
    )
  })

  it('keeps the owner panel out of the bar on a business page', async () => {
    renderApp({ path: '/barbearia-exemplo' })
    expect(await screen.findByRole('link', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Painel do dono' })).not.toBeInTheDocument()
  })
})

describe('customer accounts', () => {
  it('creates an account and lands on "Minha conta"', async () => {
    const { user } = renderApp({ path: '/conta/criar' })

    // Wrong details first: the form says what to fix and creates nothing.
    await user.type(screen.getByLabelText('Senha'), 'curta')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(screen.getByText('Informe seu nome.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nome')).toHaveFocus()
    expect(screen.getByText('Use pelo menos 8 caracteres.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('Telefone com DDD'), '11912345678')
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.clear(screen.getByLabelText('Senha'))
    await user.type(screen.getByLabelText('Senha'), 'senha-forte')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByRole('heading', { name: 'Olá, Ana' })).toBeInTheDocument()
    expect(await screen.findByText('Nenhum horário marcado.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Minha conta' })).toBeInTheDocument()
  })

  it('says when the e-mail already has an account', async () => {
    const { user } = renderApp({ path: '/conta/criar' })
    await user.type(screen.getByLabelText('Nome'), 'Outra Pessoa')
    await user.type(screen.getByLabelText('Telefone com DDD'), '11912345678')
    await user.type(screen.getByLabelText('E-mail'), DEMO_CUSTOMER_LOGIN.email)
    await user.type(screen.getByLabelText('Senha'), 'senha-forte')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(
      await screen.findByText('Já existe uma conta com este e-mail. Entre com ela.'),
    ).toBeInTheDocument()
  })

  it('asks to sign in for "Minha conta" and comes back after', async () => {
    const { user } = renderApp({ path: '/conta', bookings: accountBookings })

    expect(
      await screen.findByRole('heading', { name: 'Entrar na sua conta' }),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', {
        name: 'Preencher com a conta de demonstração: Cliente',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(
      await screen.findByRole('heading', { name: 'Olá, Cliente' }),
    ).toBeInTheDocument()
  })

  it('lists upcoming and past bookings and cancels an upcoming one', async () => {
    const { user } = renderApp({
      path: '/conta',
      bookings: accountBookings,
      signedInAs: 'customer',
    })

    const upcoming = await screen.findByRole('region', { name: 'Próximos horários' })
    expect(within(upcoming).getByText('quarta-feira, 16 de dezembro')).toBeInTheDocument()
    const past = screen.getByRole('region', { name: 'Anteriores e cancelados' })
    expect(within(past).getByText('quinta-feira, 10 de dezembro')).toBeInTheDocument()
    // A booking that already happened cannot be cancelled.
    expect(
      within(past).queryByRole('button', { name: 'Cancelar' }),
    ).not.toBeInTheDocument()

    await user.click(within(upcoming).getByRole('button', { name: 'Cancelar' }))
    await user.click(within(upcoming).getByRole('button', { name: 'Sim, cancelar' }))

    expect(await screen.findByText('Nenhum horário marcado.')).toBeInTheDocument()
    const history = screen.getByRole('region', { name: 'Anteriores e cancelados' })
    expect(within(history).getByText('Cancelado')).toBeInTheDocument()
  })

  it('fills the booking form with the account details', async () => {
    const { user } = renderApp({ signedInAs: 'customer' })

    await user.click(await screen.findByRole('radio', { name: /Corte\s*30 min/ }))
    await user.click(
      await screen.findByRole('button', { name: 'terça-feira, 15 de dezembro' }),
    )
    await user.click(await screen.findByRole('radio', { name: '09:00' }))

    expect(screen.getByLabelText('Nome')).toHaveValue('Cliente Demonstração')
    expect(screen.getByLabelText('Telefone com DDD')).toHaveValue('(11) 90000-0099')
    expect(screen.getByLabelText('E-mail')).toHaveValue(DEMO_CUSTOMER_LOGIN.email)
    expect(screen.getByText(/Agendando com a sua conta/)).toBeInTheDocument()
  })
})

describe('keeping the two areas apart', () => {
  it('does not open the owner panel for a customer', async () => {
    renderApp({ path: '/painel', signedInAs: 'customer' })
    expect(
      await screen.findByRole('heading', { name: 'Entrar no painel' }),
    ).toBeInTheDocument()
  })

  it('refuses customer credentials at the owner login', async () => {
    const { api, user } = renderApp({ path: '/painel/entrar' })
    await user.type(screen.getByLabelText('E-mail'), DEMO_CUSTOMER_LOGIN.email)
    await user.type(screen.getByLabelText('Senha'), DEMO_CUSTOMER_LOGIN.password)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText(/Esta é uma conta de cliente/)).toBeInTheDocument()
    expect(await api.getSession()).toBeNull()
  })

  it('refuses the owner credentials at the customer login', async () => {
    const { api, user } = renderApp({ path: '/conta/entrar' })
    await user.type(screen.getByLabelText('E-mail'), DEMO_LOGIN.email)
    await user.type(screen.getByLabelText('Senha'), DEMO_LOGIN.password)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText(/Esta é a conta do dono/)).toBeInTheDocument()
    expect(await api.getSession()).toBeNull()
  })
})
