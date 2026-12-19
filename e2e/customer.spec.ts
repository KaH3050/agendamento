import type { Page } from '@playwright/test'
import { expect, signInWithDemo, test } from './fixtures.ts'

/** Picks a haircut with João on Wednesday, at the first free time, and returns it. */
async function chooseHaircut(page: Page): Promise<string> {
  await page.getByRole('radio', { name: /^Corte\s*30 min/ }).check({ force: true })
  await page.getByRole('radio', { name: 'João Ribeiro' }).check({ force: true })
  await page.getByRole('button', { name: 'quarta-feira, 16 de dezembro' }).click()
  const times = page.getByRole('group', { name: 'quarta-feira, 16 de dezembro' })
  const first = times.getByRole('radio').first()
  const time = await first.inputValue()
  await first.check({ force: true })
  return time
}

async function fillDetails(page: Page) {
  await page.getByLabel('Nome', { exact: true }).fill('Dora Reis')
  await page.getByLabel('Telefone com DDD').fill('(11) 98888-7777')
  await page.getByLabel('E-mail').fill('dora@example.com')
}

/** By its links, never by reloading: the demo's data lives in the open page. */
async function openBarbershopFromHome(page: Page) {
  await page.getByRole('link', { name: /voltar ao início/ }).click()
  await page.getByRole('link', { name: 'Marcar horário em Barbearia Exemplo' }).click()
}

const confirm = (page: Page) =>
  page.getByRole('button', { name: 'Confirmar agendamento' }).click()

test('a booking goes from the home page to the owner, and can be cancelled', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByLabel('Pesquise serviços ou empresas').fill('barba')
  await page.getByRole('link', { name: 'Marcar horário em Barbearia Exemplo' }).click()

  const time = await chooseHaircut(page)
  await expect(page.getByText('Isto é uma demonstração.')).toBeVisible()
  await fillDetails(page)
  await confirm(page)
  await expect(
    page.getByRole('heading', { name: 'Agendamento confirmado' }),
  ).toBeVisible()
  await expect(page.getByText(`das ${time} às`)).toBeVisible()

  // The same booking, on the owner's side. No reload: the data lives in the page.
  await page.getByRole('link', { name: /voltar ao início/ }).click()
  await page.getByRole('link', { name: 'Painel do dono' }).first().click()
  await signInWithDemo(page, /Barbearia Exemplo/)
  await page.getByRole('link', { name: 'Agenda', exact: true }).click()
  await page.getByRole('button', { name: 'Próximo dia' }).click()

  const entry = page.getByRole('listitem').filter({ hasText: 'Dora Reis' })
  await expect(entry).toContainText(time)
  await expect(entry).toContainText('Com João Ribeiro')
  await entry.getByRole('button', { name: 'Cancelar' }).click()
  await entry.getByRole('button', { name: 'Sim, cancelar' }).click()
  await expect(entry).toContainText('Cancelado')
})

test('a booked time is gone for the next customer, until it is cancelled', async ({
  page,
}) => {
  await page.goto('/barbearia-exemplo')
  const time = await chooseHaircut(page)
  await fillDetails(page)
  await confirm(page)
  await expect(
    page.getByRole('heading', { name: 'Agendamento confirmado' }),
  ).toBeVisible()
  const ticket = new URL(page.url()).pathname

  await openBarbershopFromHome(page)
  expect(await chooseHaircut(page)).not.toBe(time)

  await page.goBack() // to the home page
  await page.goBack()
  await expect(page).toHaveURL(ticket)
  await page.getByRole('button', { name: 'Cancelar agendamento' }).click()
  await page.getByRole('button', { name: 'Sim, cancelar' }).click()
  await expect(page.getByRole('heading', { name: 'Agendamento cancelado' })).toBeVisible()

  await openBarbershopFromHome(page)
  expect(await chooseHaircut(page)).toBe(time)
})

test('wrong details are explained and nothing is booked', async ({ page }) => {
  await page.goto('/barbearia-exemplo')
  await chooseHaircut(page)
  await page.getByLabel('Telefone com DDD').fill('1234')
  await confirm(page)
  await expect(page.getByText('Informe seu nome.')).toBeVisible()
  await expect(page.getByLabel('Nome', { exact: true })).toBeFocused()
  await expect(page).toHaveURL('/barbearia-exemplo')
})

test('a customer account lists its bookings and cancels one', async ({ page }) => {
  await page.goto('/conta/entrar')
  await signInWithDemo(page, /conta de demonstração/)
  await expect(page).toHaveURL('/conta')
  await page.getByRole('button', { name: 'Cancelar' }).first().click()
  await page.getByRole('button', { name: 'Sim, cancelar' }).click()
  await expect(page.getByText('Cancelado', { exact: true }).first()).toBeVisible()
})
