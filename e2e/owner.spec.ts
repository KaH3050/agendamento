import { expect, openOwnerPanel, signInWithDemo, test } from './fixtures.ts'

test('the panel asks for an owner account', async ({ page }) => {
  await page.goto('/painel/clientes')
  await expect(page).toHaveURL('/painel/entrar')

  // A customer's account is real, but it does not open this door.
  await page.getByLabel('E-mail').fill('cliente@exemplo.com')
  await page.getByLabel('Senha').fill('demo1234')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page).toHaveURL('/painel/entrar')

  // The owner's does, and lands where they were going.
  await signInWithDemo(page, /Barbearia Exemplo/)
  await expect(page).toHaveURL('/painel/clientes')
})

test('the owner books a customer in a free time and finds them later', async ({
  page,
}) => {
  await openOwnerPanel(page, 'Barbearia Exemplo')
  const free = page.getByRole('button', { name: /^Marcar às/ }).first()
  const label = (await free.getAttribute('aria-label')) ?? ''
  const time = /\d\d:\d\d/.exec(label)?.[0]
  await free.click()

  const sheet = page.getByRole('region', { name: label })
  await sheet.getByLabel('Nome do cliente').fill('Dora Reis')
  await sheet.getByLabel('Telefone').fill('(11) 98888-7777')
  await sheet.getByRole('button', { name: 'Marcar horário' }).click()
  await expect(
    page.getByRole('button', { name: new RegExp(`^${time}, Dora Reis`) }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Clientes', exact: true }).click()
  await page.getByRole('searchbox').fill('dora')
  await expect(page.getByRole('row', { name: /Dora Reis/ })).toBeVisible()
})

test('saying a customer came moves the money to "Realizado"', async ({ page }) => {
  await openOwnerPanel(page, 'Barbearia Exemplo')
  const done = page
    .getByText('Realizado em dezembro', { exact: true })
    .locator('xpath=following-sibling::dd[1]')
  const before = (await done.textContent()) ?? ''

  await page
    .getByRole('region', { name: 'A confirmar' })
    .getByRole('button', { name: 'Atendido' })
    .first()
    .click()
  await expect(done).not.toHaveText(before)
})

test('each owner sees only their own business', async ({ page }) => {
  await openOwnerPanel(page, 'Clínica Sorriso')
  await expect(page.getByRole('region', { name: 'Dra. Ana Lima' })).toBeVisible()
  await expect(page.getByText('João Ribeiro')).toHaveCount(0)
})

test('a service taken off the panel leaves the public page', async ({ page }) => {
  await openOwnerPanel(page, 'Barbearia Exemplo')
  await page.getByRole('link', { name: 'Serviços', exact: true }).click()
  await page.getByRole('button', { name: 'Editar Corte infantil' }).click()
  await page.getByRole('checkbox').uncheck()
  await page.getByRole('button', { name: /^Salvar/ }).click()
  await expect(page.getByText(/fora da página pública/)).toBeVisible()

  await page.getByRole('link', { name: 'Ver página pública' }).click()
  await expect(page.getByRole('radio', { name: /^Corte\s*30 min/ })).toBeAttached()
  await expect(page.getByRole('radio', { name: /Corte infantil/ })).toHaveCount(0)
})
