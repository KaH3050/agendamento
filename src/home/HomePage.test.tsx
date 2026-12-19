import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { freezeClock, renderApp } from '../test/renderApp'

freezeClock()

const venues = () =>
  screen.getAllByRole('link', { name: /^Marcar horário em/ }).map((a) => a.ariaLabel)

describe('searching on the home page', () => {
  it('finds a business by a service and opens it with that service chosen', async () => {
    const { user } = renderApp({ path: '/' })
    await screen.findByRole('list', { name: 'Empresas' })
    await user.type(screen.getByRole('searchbox'), 'corte')

    expect(venues()).toEqual(['Marcar horário em Barbearia Exemplo'])
    expect(screen.getByText('1 empresa encontrada')).toBeInTheDocument()
    expect(screen.getByText(/^Corte, R\$/)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /^Marcar horário em/ }))
    expect(await screen.findByRole('radio', { name: /^Corte\s*30 min/ })).toBeChecked()
  })

  it('filters by category with one click, and back', async () => {
    const { user } = renderApp({ path: '/' })
    const categories = within(await screen.findByRole('group', { name: 'Categorias' }))
    await user.click(categories.getByRole('button', { name: 'Odontologia' }))
    expect(
      categories.getByRole('button', { name: 'Odontologia', pressed: true }),
    ).toBeVisible()
    expect(venues()).toEqual(['Marcar horário em Clínica Sorriso'])

    await user.click(categories.getByRole('button', { name: 'Todas' }))
    expect(venues()).toHaveLength(2)
  })

  it('offers a way out when nothing is found', async () => {
    const { user } = renderApp({ path: '/' })
    await screen.findByRole('list', { name: 'Empresas' })
    await user.type(screen.getByRole('searchbox'), 'pizza')
    expect(screen.getByText(/Nenhuma empresa com essa busca/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Limpar busca' }))
    expect(venues()).toHaveLength(2)
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })

  it('starts from the search in the address, and over when the logo is clicked', async () => {
    const { user } = renderApp({ path: '/?q=dentista' })
    await screen.findByRole('list', { name: 'Empresas' })
    expect(screen.getByRole('searchbox')).toHaveValue('dentista')
    expect(venues()).toEqual(['Marcar horário em Clínica Sorriso'])

    await user.click(screen.getByRole('link', { name: 'Agendamento' }))
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(venues()).toHaveLength(2)
  })

  it('ignores a service in the address that the business does not have', async () => {
    renderApp({ path: '/barbearia-exemplo?servico=nao-existe' })
    expect(
      await screen.findByRole('radio', { name: /^Corte\s*30 min/ }),
    ).not.toBeChecked()
  })
})
