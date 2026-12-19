import { test as base, expect, type Page } from '@playwright/test'

/** Tuesday 15 December 2026, 11:10 in São Paulo: the barbershop is open. */
export const NOW = new Date('2026-12-15T14:10:00Z')

/**
 * Every test starts at the same moment, so the fictional bookings, which are
 * made around "today", are always the same. Every test also fails if the page
 * breaks in the console or talks to any other server.
 */
export const test = base.extend({
  page: async ({ page, baseURL }, run) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(`Uncaught: ${error.message}`))
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`Console: ${message.text()}`)
    })
    await page.route(
      (url) => url.protocol.startsWith('http') && url.origin !== baseURL,
      (route) => {
        problems.push(`Request to ${new URL(route.request().url()).origin}`)
        return route.abort()
      },
    )

    await page.clock.setFixedTime(NOW)
    await run(page)
    expect(problems).toEqual([])
  },
})

export { expect }

/** Signs in on the login page that is open, with one of the demo accounts. */
export async function signInWithDemo(page: Page, account: string | RegExp) {
  await page.getByRole('button', { name: account }).click()
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

export async function openOwnerPanel(page: Page, business: string) {
  await page.goto('/painel')
  await signInWithDemo(page, new RegExp(business))
  await expect(page.getByRole('heading', { name: 'Hoje' })).toBeVisible()
}
