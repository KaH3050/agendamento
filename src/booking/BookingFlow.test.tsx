import { screen, within, waitFor } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DEMO_BUSINESS, DEMO_CLINIC } from '../data/mockApi'
import { renderApp, storedBooking, freezeClock } from '../test/renderApp'

freezeClock()

function existingBooking(start: string, end: string) {
  return storedBooking({ id: 'existing', start: new Date(start), end: new Date(end) })
}

async function chooseHaircutOnTuesday(
  user: ReturnType<typeof userEvent.setup>,
  professional?: string,
) {
  await user.click(await screen.findByRole('radio', { name: /Corte\s*30 min/ }))
  if (professional) await user.click(screen.getByRole('radio', { name: professional }))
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

  it('starts the week today and does not offer closed days or holidays', async () => {
    const { user } = renderApp()
    await user.click(await screen.findByRole('radio', { name: /Corte\s*30 min/ }))

    // Today is Monday, when the shop is closed. Nothing before today is shown.
    const monday = await screen.findByRole('button', {
      name: 'segunda-feira, 14 de dezembro',
    })
    await waitFor(() => expect(monday).toBeDisabled())
    expect(screen.queryByRole('button', { name: /domingo, 13 de dezembro/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Semana anterior' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Próxima semana' }))
    expect(screen.getByText('21 a 27 de dezembro')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'sexta-feira, 25 de dezembro' }),
    ).toBeDisabled()
  })

  it('hides times that are already booked', async () => {
    const { user } = renderApp({
      bookings: [existingBooking('2026-12-15T12:00:00Z', '2026-12-15T12:30:00Z')],
    })
    // The existing booking is João's.
    await chooseHaircutOnTuesday(user, 'João Ribeiro')

    const agenda = screen.getByRole('group', { name: 'terça-feira, 15 de dezembro' })
    expect(within(agenda).queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument()
    expect(within(agenda).getByRole('radio', { name: '09:30' })).toBeInTheDocument()
  })

  it("follows the clinic's notice and free time between patients", async () => {
    // Monday 10:00 now. The clinic asks for a day of notice and keeps 10 minutes
    // free after each patient. Someone has Tuesday 14:00 to 14:30.
    const { user } = renderApp({
      path: '/clinica-sorriso',
      bookings: [
        storedBooking({
          businessId: DEMO_CLINIC.id,
          serviceId: 'clinic-checkup',
          professionalId: 'pro-ana',
          start: new Date('2026-12-15T17:00:00Z'),
          end: new Date('2026-12-15T17:30:00Z'),
        }),
      ],
    })
    await user.click(
      await screen.findByRole('radio', { name: /Consulta de avaliação\s*30 min/ }),
    )
    await user.click(screen.getByRole('radio', { name: 'Dra. Ana Lima' }))
    expect(
      screen.getByText('Agende com pelo menos 1 dia de antecedência.'),
    ).toBeInTheDocument()

    await user.click(
      await screen.findByRole('button', { name: 'terça-feira, 15 de dezembro' }),
    )
    const agenda = screen.getByRole('group', { name: 'terça-feira, 15 de dezembro' })
    const offered = (time: string) => within(agenda).queryByRole('radio', { name: time })

    expect(offered('09:30')).not.toBeInTheDocument() // only 23 and a half hours away
    expect(offered('10:00')).toBeInTheDocument() // exactly a day away
    expect(offered('13:30')).not.toBeInTheDocument() // its own 10 minutes run into 14:00
    expect(offered('14:30')).not.toBeInTheDocument() // inside the 10 free minutes
    expect(offered('15:00')).toBeInTheDocument()
  })

  it('keeps a time open while anyone on the team is free', async () => {
    const { user } = renderApp({
      bookings: [existingBooking('2026-12-15T12:00:00Z', '2026-12-15T12:30:00Z')],
    })
    await chooseHaircutOnTuesday(user)
    expect(screen.getByRole('radio', { name: /Sem preferência/ })).toBeChecked()

    // João has 09:00, but Pedro is free.
    const agenda = screen.getByRole('group', { name: 'terça-feira, 15 de dezembro' })
    await user.click(within(agenda).getByRole('radio', { name: '09:00' }))
    // In the summary above the form.
    expect(screen.getByText('Quem estiver livre', { selector: 'dd' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('Telefone com DDD'), '11912345678')
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }))

    // Wait for the new page first: the old one also has a "Pedro Santos", among
    // the professionals. Give it room on a busy machine.
    await screen.findByRole(
      'heading',
      { name: 'Agendamento confirmado' },
      { timeout: 3000 },
    )
    // The confirmation says who will attend.
    expect(screen.getByText('Pedro Santos')).toBeInTheDocument()
  })

  it('takes an optional note that only the business owner sees', async () => {
    const { user, api } = renderApp({ path: '/clinica-sorriso' })
    await user.click(
      await screen.findByRole('radio', { name: /Consulta de avaliação\s*30 min/ }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'quarta-feira, 16 de dezembro' }),
    )
    await user.click(screen.getByRole('radio', { name: '10:00' }))

    const note = screen.getByLabelText('Observação (opcional)')
    expect(note).toHaveAccessibleDescription(/Só a equipe vê/)
    await user.type(note, 'Dor no dente do siso.')
    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')
    await user.type(screen.getByLabelText('Telefone com DDD'), '11912345678')
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com')
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }))

    // The confirmation page (and its link) leave the note out.
    expect(
      await screen.findByRole('heading', { name: 'Agendamento confirmado' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/siso/)).not.toBeInTheDocument()

    await api.signIn('clinica@exemplo.com', 'demo1234')
    const [booking] = await api.listBookings(new Date(0), new Date('2027-01-01'))
    expect(booking.note).toBe('Dor no dente do siso.')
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
    await chooseHaircutOnTuesday(user, 'João Ribeiro')
    await user.click(screen.getByRole('radio', { name: '09:00' }))

    // Another customer takes 09:00 while this one is still typing.
    await api.createBooking({
      businessId: DEMO_BUSINESS.id,
      serviceId: 'haircut',
      professionalId: 'pro-joao',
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

  it('keeps the chosen day and time when the strip moves to another week', async () => {
    const { user } = renderApp()
    await chooseHaircutOnTuesday(user)
    await user.click(screen.getByRole('radio', { name: '09:00' }))
    await user.type(screen.getByLabelText('Nome'), 'Ana Souza')

    await user.click(screen.getByRole('button', { name: 'Próxima semana' }))
    expect(await screen.findByText('21 a 27 de dezembro')).toBeInTheDocument()

    expect(screen.getByRole('radio', { name: '09:00' })).toBeChecked()
    expect(screen.getByLabelText('Nome')).toHaveValue('Ana Souza')
  })

  it('wears the business look while open, and gives it back on leaving', async () => {
    const { unmount } = renderApp({ path: '/clinica-sorriso' })
    expect(
      await screen.findByRole('heading', { name: 'Clínica Sorriso' }),
    ).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('clinica')
    // The status line is worked out from the hours: Monday 10:00, before lunch.
    expect(screen.getByText('Aberto agora · pausa às 12h')).toBeInTheDocument()
    unmount()
    expect(document.documentElement.dataset.theme).toBeUndefined()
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
