import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openOwnerPanel, test } from './fixtures.ts'

/** Checks that only a real browser can make: colours, sizes and the page's width. */
async function checkPage(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  // Only what helps to find the problem, instead of axe's very long report.
  const found = violations.map(({ id, nodes }) => ({
    id,
    where: nodes.map((node) => node.target.join(' ')),
  }))
  expect.soft(found).toEqual([])

  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect.soft(sideways, 'the page scrolls sideways').toBe(0)
}

// Without animations, so nothing is measured halfway through a fade.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const PUBLIC_PAGES = [
  ['home', '/', 'Onde você quer marcar?'],
  ['barbershop', '/barbearia-exemplo', 'Barbearia Exemplo'],
  ['clinic', '/clinica-sorriso', 'Clínica Sorriso'],
  ['owner login', '/painel/entrar', 'Entrar no painel'],
  ['sign-up', '/conta/criar', /conta/],
] as const

for (const [name, path, heading] of PUBLIC_PAGES) {
  test(`${name}: accessible and fits the screen`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
    await expect(page.getByText('Carregando…')).toHaveCount(0)
    await checkPage(page)
  })
}

for (const business of ['Barbearia Exemplo', 'Clínica Sorriso']) {
  test(`${business} panel: accessible and fits the screen`, async ({ page }) => {
    await openOwnerPanel(page, business)
    await checkPage(page)
    // The week before has every state a booking can be in, each with its colour.
    await test.step('Semana', async () => {
      await page.getByRole('link', { name: 'Agenda', exact: true }).click()
      await page.getByRole('button', { name: 'Semana', exact: true }).click()
      await page.getByRole('button', { name: 'Semana anterior' }).click()
      await expect(page.getByText('Atendido').first()).toBeVisible()
      await checkPage(page)
    })
    for (const tab of ['Agenda', 'Clientes', 'Serviços', 'Equipe', 'Horários']) {
      await test.step(tab, async () => {
        await page.getByRole('link', { name: tab, exact: true }).click()
        await expect(page).toHaveTitle(new RegExp(tab))
        await expect(page.getByText('Carregando…')).toHaveCount(0)
        await checkPage(page)
      })
    }
  })
}

test('an unknown address says so', async ({ page }) => {
  await page.goto('/nao-existe')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/não/i)
})
