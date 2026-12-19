import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp, storedBooking, freezeClock } from '../test/renderApp'

freezeClock()

// Tuesday 15 December 2026 in São Paulo (UTC-3).
const bookings = [
  storedBooking({
    id: 'ana',
    start: new Date('2026-12-15T12:00:00Z'), // 09:00
    end: new Date('2026-12-15T12:30:00Z'),
    customer: { name: 'Ana Souza', phone: '11912345678', email: 'ana@exemplo.com' },
    note: 'Primeira vez.\nPrefiro máquina 2.',
  }),
  storedBooking({
    id: 'bruno',
    serviceId: 'beard',
    professionalId: 'pro-pedro',
    start: new Date('2026-12-15T13:00:00Z'), // 10:00
    end: new Date('2026-12-15T13:30:00Z'),
    customer: { name: 'Bruno Alves', phone: '1131234567', email: 'bruno@exemplo.com' },
  }),
]

/** The agenda line that holds a customer's booking. */
function entryOf(customer: string) {
  return screen.getByText(customer).closest('li')!
}

describe('owner panel: access', () => {
  it('sends a signed-out visitor to the login page, then back where they were going', async () => {
    const { user } = renderApp({ path: '/painel/servicos' })

    expect(
      await screen.findByRole('heading', { name: 'Entrar no painel' }),
    ).toBeInTheDocument()

    await user.type(screen.getByLabelText('E-mail'), 'dono@exemplo.com')
    await user.type(screen.getByLabelText('Senha'), 'senha-errada')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'E-mail ou senha incorretos.',
    )

    await user.click(
      screen.getByRole('button', {
        name: 'Preencher com a conta de demonstração: Barbearia Exemplo',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Serviços' })).toBeInTheDocument()
  })

  it('shows the clinic owner only the clinic', async () => {
    const { user } = renderApp({ path: '/painel' })
    await user.click(
      await screen.findByRole('button', {
        name: 'Preencher com a conta de demonstração: Clínica Sorriso',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Clínica Sorriso')).toBeInTheDocument()
    expect(screen.queryByText('Barbearia Exemplo')).not.toBeInTheDocument()
  })

  it('signs out and protects the panel again', async () => {
    const { user } = renderApp({ path: '/painel', signedInAs: 'owner' })
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    expect(
      await screen.findByRole('heading', { name: 'Entrar no painel' }),
    ).toBeInTheDocument()
  })
})

describe('owner panel: agenda', () => {
  it("shows a day's bookings with the customer's contact details", async () => {
    renderApp({ path: '/painel/agenda?dia=2026-12-15', bookings, signedInAs: 'owner' })

    expect(
      await screen.findByRole('heading', { name: 'terça-feira, 15 de dezembro' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('2 agendamentos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '(11) 91234-5678' })).toHaveAttribute(
      'href',
      'tel:+5511912345678',
    )
    expect(within(entryOf('Bruno Alves')).getByText('10:00')).toBeInTheDocument()
    expect(
      within(entryOf('Ana Souza')).getByText(/Prefiro máquina 2/),
    ).toBeInTheDocument()
  })

  it('opens on today and moves between days and weeks', async () => {
    const { user } = renderApp({ path: '/painel/agenda', bookings, signedInAs: 'owner' })

    expect(
      await screen.findByRole('heading', { name: 'segunda-feira, 14 de dezembro' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Nenhum agendamento neste dia.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Próximo dia' }))
    expect(await screen.findByText('Ana Souza')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Semana' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: '13 a 19 de dezembro' }),
    ).toBeInTheDocument()
    // The week is an overview: six free days and Tuesday with both bookings.
    expect(screen.getAllByText('Livre')).toHaveLength(6)
    expect(screen.getByText('Bruno Alves')).toBeInTheDocument()

    // A day in the week opens the day view, where the actions are.
    await user.click(screen.getByRole('link', { name: /^Ter 15/ }))
    expect(
      await screen.findByRole('heading', { name: 'terça-feira, 15 de dezembro' }),
    ).toBeInTheDocument()
    expect(
      within(entryOf('Ana Souza')).getByRole('button', { name: 'Remarcar' }),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Hoje' }))
    expect(screen.getByRole('button', { name: 'Hoje' })).toBeDisabled()
  })

  it('cancels a booking after confirming', async () => {
    const { user } = renderApp({
      path: '/painel/agenda?dia=2026-12-15',
      bookings,
      signedInAs: 'owner',
    })
    await screen.findByText('Ana Souza')

    await user.click(
      within(entryOf('Ana Souza')).getByRole('button', { name: 'Cancelar' }),
    )
    await user.click(screen.getByRole('button', { name: 'Sim, cancelar' }))

    expect(await within(entryOf('Ana Souza')).findByText('Cancelado')).toBeInTheDocument()
    expect(screen.getByText('1 agendamento')).toBeInTheDocument()
    expect(
      within(entryOf('Ana Souza')).queryByRole('button', { name: 'Remarcar' }),
    ).not.toBeInTheDocument()
  })

  it('reschedules a booking to a free time only', async () => {
    const carla = storedBooking({
      id: 'carla',
      start: new Date('2026-12-15T13:30:00Z'), // 10:30, with João like Ana
      end: new Date('2026-12-15T14:00:00Z'),
      customer: { name: 'Carla Dias', phone: '11955554444', email: 'carla@exemplo.com' },
    })
    const { user } = renderApp({
      path: '/painel/agenda?dia=2026-12-15',
      bookings: [...bookings, carla],
      signedInAs: 'owner',
    })
    await screen.findByText('Ana Souza')

    await user.click(
      within(entryOf('Ana Souza')).getByRole('button', { name: 'Remarcar' }),
    )
    const form = entryOf('Ana Souza')
    // Ana stays with João. Carla's 10:30 is João's too, so it is taken; Bruno's
    // 10:00 is with Pedro, so João is free then. 09:00 is where Ana already is.
    expect(await within(form).findByRole('radio', { name: '09:30' })).toBeInTheDocument()
    expect(within(form).getByRole('radio', { name: '10:00' })).toBeInTheDocument()
    expect(within(form).queryByRole('radio', { name: '10:30' })).not.toBeInTheDocument()
    expect(within(form).queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument()

    await user.click(within(form).getByRole('radio', { name: '11:00' }))
    await user.click(within(form).getByRole('button', { name: 'Salvar novo horário' }))

    expect(await within(entryOf('Ana Souza')).findByText('11:00')).toBeInTheDocument()
  })
})

describe('owner panel: services', () => {
  it('adds a service that then shows on the public page', async () => {
    const { user } = renderApp({ path: '/painel/servicos', signedInAs: 'owner' })

    await user.click(await screen.findByRole('button', { name: 'Adicionar serviço' }))
    const form = screen.getByRole('form', { name: 'Novo serviço' })
    await user.type(within(form).getByLabelText('Nome'), 'Sobrancelha')
    await user.selectOptions(within(form).getByLabelText('Duração'), '15')

    await user.type(within(form).getByLabelText('Preço (R$)'), '20,5,0')
    await user.click(within(form).getByRole('button', { name: 'Salvar serviço' }))
    expect(within(form).getByLabelText('Preço (R$)')).toHaveAccessibleDescription(
      /Informe um preço/,
    )

    await user.clear(within(form).getByLabelText('Preço (R$)'))
    await user.type(within(form).getByLabelText('Preço (R$)'), '20')
    await user.click(within(form).getByRole('button', { name: 'Salvar serviço' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Sobrancelha foi adicionado.',
    )
    expect(screen.getByText('15 min, R$ 20,00')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Ver página pública' }))
    expect(await screen.findByRole('radio', { name: /Sobrancelha/ })).toBeInTheDocument()
  })

  it('takes a service off the public page', async () => {
    const { user } = renderApp({ path: '/painel/servicos', signedInAs: 'owner' })

    await user.click(await screen.findByRole('button', { name: 'Editar Barba' }))
    await user.click(screen.getByLabelText('Aparece na página pública'))
    await user.click(screen.getByRole('button', { name: 'Salvar serviço' }))
    expect(
      await screen.findByText(/30 min, R\$\s30,00, fora da página pública/),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Ver página pública' }))
    expect(
      await screen.findByRole('radio', { name: /^Corte\s*30 min/ }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /^Barba/ })).not.toBeInTheDocument()
  })
})

describe('owner panel: team', () => {
  it('shows who attends each booking and filters the agenda by person', async () => {
    const { user } = renderApp({
      path: '/painel/agenda?dia=2026-12-15',
      bookings,
      signedInAs: 'owner',
    })
    expect(await screen.findByText('2 agendamentos')).toBeInTheDocument()
    expect(
      within(entryOf('Bruno Alves')).getByText('Com Pedro Santos'),
    ).toBeInTheDocument()

    await user.selectOptions(await screen.findByLabelText('Profissional'), 'João Ribeiro')
    expect(await screen.findByText('1 agendamento')).toBeInTheDocument()
    expect(screen.queryByText('Bruno Alves')).not.toBeInTheDocument()

    // The filter stays when moving to the week view.
    await user.click(screen.getByRole('button', { name: 'Semana' }))
    expect(screen.getByLabelText('Profissional')).toHaveDisplayValue('João Ribeiro')
  })

  it('adds someone to the team and shows them to customers', async () => {
    const { user, api } = renderApp({ path: '/painel/equipe', signedInAs: 'owner' })
    await user.click(await screen.findByRole('button', { name: 'Adicionar pessoa' }))
    const form = screen.getByRole('form', { name: 'Nova pessoa na equipe' })

    await user.click(within(form).getByRole('button', { name: 'Salvar' }))
    expect(within(form).getByLabelText('Nome')).toHaveAccessibleDescription(
      'Informe o nome.',
    )
    expect(within(form).getByLabelText('Nome')).toHaveFocus()

    await user.type(within(form).getByLabelText('Nome'), 'Lucas Prado')
    await user.click(within(form).getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Lucas Prado entrou na equipe.',
    )

    const team = await api.listActiveProfessionals('business-1')
    expect(team.map((p) => p.name)).toContain('Lucas Prado')
  })

  it('explains why someone with bookings cannot leave the agenda yet', async () => {
    const { user } = renderApp({ path: '/painel/equipe', bookings, signedInAs: 'owner' })
    await user.click(await screen.findByRole('button', { name: 'Editar Pedro Santos' }))
    const form = screen.getByRole('form', { name: 'Editar Pedro Santos' })

    await user.click(within(form).getByLabelText(/Atendendo/))
    await user.click(within(form).getByRole('button', { name: 'Salvar' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent(
      'Pedro Santos tem horários marcados.',
    )
  })
})

describe('owner panel: hours', () => {
  it('saves the week and refuses hours that close before they open', async () => {
    const { user } = renderApp({ path: '/painel/horarios', signedInAs: 'owner' })
    const form = await screen.findByRole('form', { name: 'Expediente' })

    const tuesday = screen.getByRole('group', { name: 'Terça-feira' })
    fireEvent.change(within(tuesday).getByLabelText('Fecha'), {
      target: { value: '08:00' },
    })
    await user.click(screen.getByRole('button', { name: 'Salvar expediente' }))
    expect(within(form).getByRole('status')).toHaveTextContent('Confira os dias marcados')
    expect(tuesday).toHaveAccessibleDescription(
      'O fechamento precisa ser depois da abertura.',
    )

    fireEvent.change(within(tuesday).getByLabelText('Fecha'), {
      target: { value: '19:00' },
    })
    await user.click(
      within(screen.getByRole('group', { name: 'Sábado' })).getByLabelText('Sábado'),
    )
    await user.click(screen.getByRole('button', { name: 'Salvar expediente' }))
    expect(await within(form).findByRole('status')).toHaveTextContent('Expediente salvo.')
    expect(
      within(screen.getByRole('group', { name: 'Sábado' })).getByText('Fechado'),
    ).toBeVisible()
  })

  it('sets the minimum notice and the free time after each booking', async () => {
    const { user, api } = renderApp({ path: '/painel/horarios', signedInAs: 'owner' })
    const form = await screen.findByRole('form', { name: 'Regras de agendamento' })

    const notice = within(form).getByLabelText('Antecedência mínima')
    expect(notice).toHaveDisplayValue('1 hora')
    expect(notice).toHaveAccessibleDescription(
      'Quanto tempo antes o cliente ainda pode marcar.',
    )

    await user.selectOptions(notice, '1 dia')
    await user.selectOptions(
      within(form).getByLabelText('Tempo livre entre atendimentos'),
      '15 minutos',
    )
    await user.click(within(form).getByRole('button', { name: 'Salvar regras' }))
    expect(await within(form).findByRole('status')).toHaveTextContent('Regras salvas.')
    expect((await api.getOwnerSchedule()).rules).toEqual({
      minNoticeMin: 24 * 60,
      bufferMin: 15,
    })
  })

  it('blocks a date for the public page and frees it again', async () => {
    const { user } = renderApp({ path: '/painel/horarios', signedInAs: 'owner' })
    await screen.findByRole('heading', { name: 'Folgas e bloqueios' })

    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-23' } })
    await user.type(screen.getByLabelText('Motivo (opcional)'), 'Férias')
    await user.click(screen.getByRole('button', { name: 'Bloquear data' }))

    expect(await screen.findByText('Férias')).toBeInTheDocument()
    expect(screen.getByText('quarta-feira, 23 de dezembro')).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Liberar quarta-feira, 23 de dezembro' }),
    )
    await waitFor(() => expect(screen.queryByText('Férias')).not.toBeInTheDocument())
  })
})
