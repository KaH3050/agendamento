import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { ApiProvider } from '../data/ApiProvider'
import { createMockApi, DEMO_BUSINESS, type StoredBooking } from '../data/mockApi'

// Monday 14 December 2026, 10:00 in São Paulo. The shop is closed on Mondays
// and open Tuesday to Saturday. Only Date is faked, so timers still run.
const NOW = new Date('2026-12-14T13:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

function existingBooking(start: string, end: string): StoredBooking {
  return {
    id: 'existing',
    businessId: DEMO_BUSINESS.id,
    serviceId: 'haircut',
    start: new Date(start),
    end: new Date(end),
    customer: { name: 'Outra pessoa', phone: '11900000000', email: 'outra@exemplo.com' },
    status: 'confirmed',
    cancelToken: 'existing-token',
  }
}

function renderApp({
  bookings = [] as StoredBooking[],
  path = '/barbearia-exemplo',
} = {}) {
  const api = createMockApi({ bookings })
  render(
    <MemoryRouter initialEntries={[path]}>
      <ApiProvider api={api}>
        <App />
      </ApiProvider>
    </MemoryRouter>,
  )
  return { api, user: userEvent.setup() }
}

async function chooseHaircutOnTuesday(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('radio', { name: /Corte\s*30 min/ }))
  await user.click(
    await screen.findByRole('button', { name: 'terça-feira, 15 de dezembro' }),
  )
}

describe('public booking page', () => {
  it('books a service from start to finish and cancels it with the link', async () => {
    const { user } = renderApp()

    expect(
      await screen.findByRole('heading', { name: 'Barbearia Exemplo' }),
    ).toBeInTheDocument()
    await chooseHaircutOnTuesday(user)
    await user.click(screen.getByRole('radio', { name: '09:00' }))

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('Telefone com DDD'), '(11) 91234-5678')
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }))

    expect(
      await screen.findByRole('heading', { name: 'Agendamento confirmado' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/das 09:00 às 09:30/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancelar agendamento' }))
    await user.click(screen.getByRole('button', { name: 'Sim, cancelar' }))

    expect(
      await screen.findByRole('heading', { name: 'Agendamento cancelado' }),
    ).toBeInTheDocument()
  })

  it('does not offer days when the shop is closed or days in the past', async () => {
    const { user } = renderApp()
    await user.click(await screen.findByRole('radio', { name: /Corte\s*30 min/ }))

    const monday = await screen.findByRole('button', {
      name: /segunda-feira, 14 de dezembro/,
    })
    expect(monday).toBeDisabled()
    expect(screen.getByRole('button', { name: /sábado, 12 de dezembro/ })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: /sexta-feira, 25 de dezembro/ }),
    ).toBeDisabled()
  })

  it('hides times that are already booked', async () => {
    const { user } = renderApp({
      bookings: [existingBooking('2026-12-15T12:00:00Z', '2026-12-15T12:30:00Z')],
    })
    await chooseHaircutOnTuesday(user)

    const agenda = screen.getByRole('group', { name: 'terça-feira, 15 de dezembro' })
    expect(within(agenda).queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument()
    expect(within(agenda).getByRole('radio', { name: '09:30' })).toBeInTheDocument()
  })

  it('shows what is wrong with the details and does not book', async () => {
    const { user } = renderApp()
    await chooseHaircutOnTuesday(user)
    await user.click(screen.getByRole('radio', { name: '09:00' }))

    await user.type(screen.getByLabelText('Telefone com DDD'), '1234')
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }))

    expect(screen.getByText('Informe seu nome.')).toBeInTheDocument()
    expect(screen.getByLabelText('Telefone com DDD')).toHaveAccessibleDescription(
      /Informe o telefone com DDD/,
    )
    expect(screen.getByLabelText('Nome')).toHaveFocus()
    expect(screen.queryByRole('heading', { name: 'Agendamento confirmado' })).toBeNull()
  })

  it('asks for another time when someone else books the same one first', async () => {
    const { api, user } = renderApp()
    await chooseHaircutOnTuesday(user)
    await user.click(screen.getByRole('radio', { name: '09:00' }))

    // Another customer takes 09:00 while this one is still typing.
    await api.createBooking({
      businessId: DEMO_BUSINESS.id,
      serviceId: 'haircut',
      start: new Date('2026-12-15T12:00:00Z'),
      customer: {
        name: 'Outra pessoa',
        phone: '11900000000',
        email: 'outra@exemplo.com',
      },
    })

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('Telefone com DDD'), '11912345678')
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Esse horário não está mais disponível',
    )
    expect(await screen.findByRole('radio', { name: '09:30' })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument()

    // Picking another time keeps what the customer already typed.
    await user.click(screen.getByRole('radio', { name: '09:30' }))
    expect(screen.getByLabelText('Nome')).toHaveValue('Ana Souza')
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@exemplo.com')
  })

  it('keeps the chosen day and time when the calendar moves to another month', async () => {
    const { user } = renderApp()
    await chooseHaircutOnTuesday(user)
    await user.click(screen.getByRole('radio', { name: '09:00' }))
    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')

    await user.click(screen.getByRole('button', { name: 'Próximo mês' }))
    expect(await screen.findByText('Janeiro de 2027')).toBeInTheDocument()

    expect(screen.getByRole('radio', { name: '09:00' })).toBeChecked()
    expect(screen.getByLabelText('Nome')).toHaveValue('Ana Souza')
  })

  it('shows a clear message for a link that does not exist', async () => {
    renderApp({ path: '/agendamento/nao-existe' })
    expect(
      await screen.findByRole('heading', { name: 'Agendamento não encontrado' }),
    ).toBeInTheDocument()
  })

  it('shows a not found page for an unknown business', async () => {
    renderApp({ path: '/outra-barbearia' })
    expect(
      await screen.findByRole('heading', { name: 'Página não encontrada' }),
    ).toBeInTheDocument()
  })
})
