import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { freezeClock, renderApp, storedBooking } from '../test/renderApp'

freezeClock()

// Tuesday 15 December 2026 in São Paulo (UTC-3). The shop opens 9:00 to 19:00,
// with a break from 12:00 to 13:00.
const ana = storedBooking({
  id: 'ana',
  start: new Date('2026-12-15T12:00:00Z'), // 09:00
  end: new Date('2026-12-15T12:30:00Z'),
  customer: { name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' },
})
const bruno = storedBooking({
  id: 'bruno',
  serviceId: 'haircut-beard',
  professionalId: 'pro-pedro',
  start: new Date('2026-12-15T17:00:00Z'), // 14:00
  end: new Date('2026-12-15T18:00:00Z'),
  customer: { name: 'Bruno Alves', phone: '1131234567' },
})

/** Moves the clock to Tuesday, 11:10, and opens the panel. */
function openOnTuesday(bookings = [ana, bruno]) {
  vi.setSystemTime(new Date('2026-12-15T14:10:00Z'))
  return renderApp({ path: '/painel', bookings, signedInAs: 'owner' })
}

/** The figure written under a label, such as "Atendidos". */
const figure = (label: string | RegExp) =>
  screen.getByText(label, { selector: 'dt' }).parentElement!

describe('owner home: the day', () => {
  it('shows the next open day when it is closed today', async () => {
    renderApp({ path: '/painel', bookings: [ana], signedInAs: 'owner' }) // a Monday
    expect(
      await screen.findByRole('heading', { name: 'Fechado hoje' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('O próximo dia é terça-feira, 15 de dezembro.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^09:00, Ana Souza/ })).toBeInTheDocument()
  })

  it('puts each booking on the line of who attends it', async () => {
    openOnTuesday()
    const pedro = await screen.findByRole('region', { name: 'Pedro Santos' })
    expect(
      within(pedro).getByRole('button', {
        name: /^14:00, Bruno Alves, Corte e barba, R\$\s65,00, marcado$/,
      }),
    ).toBeInTheDocument()
    expect(within(pedro).queryByRole('button', { name: /Ana Souza/ })).toBeNull()
    expect(screen.getByText(/A seguir:/)).toHaveTextContent(
      'A seguir: Bruno Alves às 14:00',
    )
  })

  it('counts the money once the owner says the customer came, and not before', async () => {
    const { user } = openOnTuesday()
    await user.click(
      await screen.findByRole('button', { name: /^09:00, Ana Souza.*a confirmar$/ }),
    )
    expect(figure('Realizado em dezembro')).toHaveTextContent('R$ 0,00')

    const sheet = screen.getByRole('region', { name: 'Ana Souza' })
    await user.click(within(sheet).getByRole('button', { name: 'Atendido' }))
    await waitFor(() =>
      expect(figure('Realizado em dezembro')).toHaveTextContent('R$ 40,00'),
    )
    expect(figure('Atendidos')).toHaveTextContent('1')
    expect(screen.getByText(/Tudo em dia/)).toBeInTheDocument()

    // Changing the answer replaces it; pressing it again takes it back.
    await user.click(within(sheet).getByRole('button', { name: 'Faltou' }))
    await waitFor(() => expect(figure('Faltas')).toHaveTextContent('100% dos horários'))
    expect(figure('Realizado em dezembro')).toHaveTextContent('R$ 0,00')
    await user.click(within(sheet).getByRole('button', { name: 'Faltou' }))
    await waitFor(() =>
      expect(figure('Faltas')).toHaveTextContent('nenhuma presença marcada'),
    )
  })

  it('closes what is open with Escape and gives the focus back', async () => {
    const { user } = openOnTuesday()
    const booking = await screen.findByRole('button', { name: /Bruno Alves/ })
    await user.click(booking)
    expect(screen.getByRole('heading', { name: 'Bruno Alves' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'Bruno Alves' })).toBeNull()
    expect(booking).toHaveFocus()
  })

  it('cancels from the line, which frees the time', async () => {
    const { user } = openOnTuesday()
    await user.click(await screen.findByRole('button', { name: /Bruno Alves/ }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    await user.click(screen.getByRole('button', { name: 'Sim, cancelar' }))
    expect(
      await screen.findByRole('button', { name: 'Marcar às 14:00 com Pedro Santos' }),
    ).toBeInTheDocument()
  })
})

describe('owner home: booking a free time', () => {
  it('offers only times that are free and still ahead', async () => {
    openOnTuesday()
    const joao = await screen.findByRole('region', { name: 'João Ribeiro' })
    const times = within(joao)
      .getAllByRole('button', { name: /^Marcar às/ })
      .map((b) => b.textContent)
    // 11:00 has started; 12:00 and 12:30 are the break.
    expect(times.slice(0, 3)).toEqual(['11:30', '13:00', '13:30'])
  })

  it('books for someone on the phone, without an e-mail', async () => {
    const { user, api } = openOnTuesday()
    await user.click(
      await screen.findByRole('button', { name: 'Marcar às 11:30 com João Ribeiro' }),
    )
    const sheet = screen.getByRole('region', { name: 'Marcar às 11:30 com João Ribeiro' })
    // An hour does not fit before the break.
    expect(
      within(sheet).getByRole('option', { name: /Corte e barba.*não cabe/ }),
    ).toBeDisabled()

    await user.click(within(sheet).getByRole('button', { name: 'Marcar horário' }))
    expect(within(sheet).getByLabelText('Nome do cliente')).toHaveFocus()
    expect(within(sheet).getByLabelText('Telefone')).toHaveAccessibleDescription(
      /telefone com DDD/,
    )

    await user.type(within(sheet).getByLabelText('Nome do cliente'), 'Dora Reis')
    await user.type(within(sheet).getByLabelText('Telefone'), '(11) 98888-7777')
    await user.click(within(sheet).getByRole('button', { name: 'Marcar horário' }))

    expect(
      await screen.findByRole('button', { name: /^11:30, Dora Reis/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('Horário das 11:30 marcado.')).toBeInTheDocument()
    const [customer] = (await api.listCustomers()).filter((c) => c.name === 'Dora Reis')
    expect(customer).toMatchObject({ phone: '11988887777', visits: 0 })
  })

  it('says so when someone takes the time first', async () => {
    const { user, api } = openOnTuesday([])
    await user.click(
      await screen.findByRole('button', { name: 'Marcar às 15:00 com João Ribeiro' }),
    )
    await api.createOwnerBooking({
      serviceId: 'haircut',
      professionalId: 'pro-joao',
      start: new Date('2026-12-15T18:00:00Z'),
      customer: { name: 'Mais Rápido', phone: '11900000001' },
    })
    await user.type(screen.getByLabelText('Nome do cliente'), 'Dora Reis')
    await user.type(screen.getByLabelText('Telefone'), '11988887777')
    await user.click(screen.getByRole('button', { name: 'Marcar horário' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('acabou de ser ocupado')
  })
})

describe('owner home: the goal', () => {
  it('changes from money to people', async () => {
    const { user, api } = openOnTuesday()
    await user.click(await screen.findByRole('button', { name: 'Mudar meta' }))
    await user.click(screen.getByRole('radio', { name: 'Atendimentos' }))
    await user.type(screen.getByLabelText('Atendimentos por mês'), '2,5')
    await user.click(screen.getByRole('button', { name: 'Salvar meta' }))
    expect(screen.getByRole('alert')).toHaveTextContent('número inteiro')

    await user.clear(screen.getByLabelText('Atendimentos por mês'))
    await user.type(screen.getByLabelText('Atendimentos por mês'), '2')
    await user.click(screen.getByRole('button', { name: 'Salvar meta' }))
    // Ana and Bruno are both booked: enough, if they come.
    expect(await screen.findByText('Faltam 2 atendimentos.')).toBeInTheDocument()
    expect(await api.getGoal()).toEqual({ kind: 'visits', target: 2 })
  })

  it('can be removed', async () => {
    const { user } = openOnTuesday()
    await user.click(await screen.findByRole('button', { name: 'Mudar meta' }))
    await user.click(screen.getByRole('button', { name: 'Remover meta' }))
    expect(
      await screen.findByRole('button', { name: 'Definir meta' }),
    ).toBeInTheDocument()
  })
})

describe('owner customers', () => {
  it('joins bookings by phone and searches by name or phone', async () => {
    const anaLater = storedBooking({
      id: 'ana-later',
      start: new Date('2026-12-18T12:00:00Z'),
      end: new Date('2026-12-18T12:30:00Z'),
      customer: { name: 'Ana Souza Lima', phone: '11912345678' },
    })
    const { user } = renderApp({
      path: '/painel/clientes',
      bookings: [
        {
          ...ana,
          start: new Date('2026-12-11T12:00:00Z'),
          end: new Date('2026-12-11T12:30:00Z'),
          attendance: 'attended',
        },
        anaLater,
        bruno,
      ],
      signedInAs: 'owner',
    })
    const row = await screen.findByRole('row', { name: /Ana Souza Lima/ })
    expect(screen.getByText('2 pessoas')).toBeInTheDocument()
    expect(row).toHaveTextContent('sex, 11/12')
    expect(row).toHaveTextContent('sex, 18/12')
    expect(row).toHaveTextContent('R$ 40,00')
    expect(
      within(row).getByRole('link', { name: 'WhatsApp de Ana Souza Lima' }),
    ).toHaveAttribute('href', 'https://wa.me/5511912345678')

    const search = screen.getByLabelText('Buscar por nome ou telefone')
    await user.type(search, '3123-4')
    expect(screen.getByText('1 pessoa')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /Bruno Alves/ })).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'zé')
    expect(screen.getByText('Ninguém com "zé".')).toBeInTheDocument()
  })
})
