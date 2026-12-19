// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createDatabase } from './database.ts'

const read = (file: string) =>
  readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

let db: PGlite
beforeAll(async () => {
  db = await createDatabase(read('seed.sql') + read('demo-history.sql'))
}, 60_000)
afterAll(() => db.close())

const rows = async <T>(sql: string) => (await db.query<T>(sql)).rows

it('gives both businesses a full history with every kind of answer', async () => {
  const months = await rows<Record<string, number>>(`
    select count(*)::int as bookings,
      count(*) filter (where attendance = 'attended')::int as attended,
      count(*) filter (where attendance = 'missed')::int as missed,
      count(*) filter (where status = 'cancelled')::int as cancelled,
      count(*) filter (where start_at > now())::int as ahead,
      count(distinct customer_phone)::int as people
    from public.bookings group by business_id`)
  expect(months).toHaveLength(2)
  for (const month of months) {
    expect(month.attended).toBeGreaterThan(200)
    for (const kind of ['missed', 'cancelled', 'ahead', 'people']) {
      expect(month[kind]).toBeGreaterThan(5)
    }
  }
})

it('keeps one name per phone number', async () => {
  expect(
    await rows(`select customer_phone from public.bookings
      group by customer_phone having count(distinct customer_name) > 1`),
  ).toEqual([])
})

it('only says who came to bookings that are over', async () => {
  expect(
    await rows(
      'select id from public.bookings where attendance is not null and end_at > now()',
    ),
  ).toEqual([])
})

it('can run twice without repeating a booking', async () => {
  const count = () => rows('select count(*) from public.bookings')
  const before = await count()
  await db.exec(read('demo-history.sql'))
  expect(await count()).toEqual(before)
})
