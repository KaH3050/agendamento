// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase, ID } from './database.ts'

const seed = readFileSync(new URL('../seed.sql', import.meta.url), 'utf8')

const OTHER = '00000000-0000-4000-8000-0000000000a9'
/** The demo accounts, plus a person and a business that are not part of the demo. */
const ACCOUNTS = `
  insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
    ('${ID.barberOwner}', 'dono@exemplo.com', 'x', '{"name":"Dono","phone":"11900000001"}'),
    ('${ID.ana}', 'cliente@exemplo.com', 'x', '{"name":"Cliente","phone":"11900000000"}'),
    ('${ID.bruno}', 'bruno@example.com', 'his own', '{"name":"Bruno","phone":"11912345678"}');
  insert into public.businesses (id, slug, name, category, address)
    values ('${OTHER}', 'outra', 'Outra', 'Barbearia', 'Rua C, 3');
  insert into public.services (id, business_id, name, duration_min, price_cents)
    values ('${ID.haircut}', '${OTHER}', 'Corte', 30, 4000);
  insert into public.professionals (id, business_id, name)
    values ('${ID.joao}', '${OTHER}', 'João');
  insert into public.bookings (business_id, service_id, professional_id, start_at, end_at,
      busy_until, customer_name, customer_phone, customer_email, account_id)
    values ('${OTHER}', '${ID.haircut}', '${ID.joao}', now() + interval '1 day',
      now() + interval '25 hours', now() + interval '25 hours',
      'Bruno', '11912345678', 'bruno@example.com', '${ID.bruno}');
`

let db: PGlite
beforeAll(async () => {
  db = await createDatabase(ACCOUNTS + seed)
}, 60_000)
afterAll(() => db.close())

const rows = async <T = Record<string, unknown>>(sql: string) =>
  (await db.query<T>(sql)).rows

/** Everything a visitor can see or change in the demo, without the generated ids. */
const snapshot = async () => ({
  businesses: await rows('select * from public.businesses order by slug'),
  services: await rows(
    'select business_id, name, duration_min, price_cents, active from public.services order by 1, 2',
  ),
  team: await rows(
    'select business_id, name, specialty, bio, photo_url, portrait_url, active from public.professionals order by 1, 2',
  ),
  hours: await rows('select * from public.working_hours order by 1, 2'),
  closed: await rows('select * from public.blocked_dates order by 1, 2'),
  goals: await rows('select * from public.business_goals order by 1'),
  bookings: await rows(
    `select b.business_id, p.name as professional, b.start_at, b.customer_name, b.customer_phone,
       b.status, b.attendance, b.price_cents, b.account_id
     from public.bookings b join public.professionals p on p.id = b.professional_id
     order by 1, 2, 3, 4, 6`,
  ),
})

describe('demo data', () => {
  it('gives both businesses a full history with every kind of answer', async () => {
    const businesses = await rows<Record<string, number>>(`
      select count(*) filter (where attendance = 'attended')::int as attended,
        count(*) filter (where attendance = 'missed')::int as missed,
        count(*) filter (where status = 'cancelled')::int as cancelled,
        count(*) filter (where start_at > now())::int as ahead,
        count(distinct customer_phone)::int as people
      from public.bookings where business_id <> '${OTHER}' group by business_id`)
    expect(businesses).toHaveLength(2)
    for (const business of businesses) {
      expect(business.attended).toBeGreaterThan(200)
      for (const kind of ['missed', 'cancelled', 'ahead', 'people']) {
        expect(business[kind]).toBeGreaterThan(5)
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

  it('gives the demo customer bookings ahead and one in the past', async () => {
    const [own] =
      await rows(`select count(*) filter (where start_at > now())::int as ahead,
      count(*) filter (where attendance = 'attended')::int as past
      from public.bookings where account_id = '${ID.ana}'`)
    expect(own).toEqual({ ahead: 2, past: 1 })
  })
})

describe('nightly reset', () => {
  it('undoes whatever visitors did to the demo', async () => {
    const before = await snapshot()
    await db.exec(`
      update public.services set name = 'Bobagem ' || left(id::text, 8), price_cents = 1;
      update public.services set name = 'Corte', price_cents = 4000 where business_id = '${OTHER}';
      insert into public.professionals (business_id, name)
        select id, 'Intruso' from public.businesses where slug = 'clinica-sorriso';
      delete from public.working_hours;
      update public.business_goals set target = 1;
      update public.businesses set buffer_min = 30 where slug = 'barbearia-exemplo';
      update public.bookings set status = 'cancelled', attendance = null
        where business_id <> '${OTHER}';
      insert into public.bookings (business_id, service_id, professional_id, start_at, end_at,
          busy_until, customer_name, customer_phone, customer_email)
        select s.business_id, s.id, p.id, now() + interval '90 days', now() + interval '91 days',
          now() + interval '91 days', 'Pessoa Real', '11987654321', 'real@example.com'
        from public.services s join public.professionals p using (business_id)
        where s.business_id <> '${OTHER}' limit 1;
    `)
    expect(await snapshot()).not.toEqual(before)

    await db.exec('select private.reset_demo()')
    expect(await snapshot()).toEqual(before)
  })

  it('gives the demo accounts their e-mail and password back, and nobody else', async () => {
    await db.exec(`update auth.users set email = 'trocado@example.com', encrypted_password = 'y',
      raw_user_meta_data = raw_user_meta_data || '{"avatar_url":"https://example.com/x.png"}'
      where id = '${ID.ana}'`)
    await db.exec('select private.reset_demo()')

    expect(
      await rows(`select email, raw_user_meta_data ? 'avatar_url' as photo,
        encrypted_password = extensions.crypt('demo1234', encrypted_password) as password
        from auth.users where id in ('${ID.ana}', '${ID.barberOwner}') order by email`),
    ).toEqual([
      { email: 'cliente@exemplo.com', photo: false, password: true },
      { email: 'dono@exemplo.com', photo: false, password: true },
    ])
    expect(
      await rows(
        `select email, encrypted_password from auth.users where id = '${ID.bruno}'`,
      ),
    ).toEqual([{ email: 'bruno@example.com', encrypted_password: 'his own' }])
  })

  it('leaves every other business alone', async () => {
    expect(
      await rows(
        `select customer_name from public.bookings where business_id = '${OTHER}'`,
      ),
    ).toEqual([{ customer_name: 'Bruno' }])
  })

  it.each(['anon', 'authenticated'])('cannot be started by %s', async (role) => {
    await expect(
      db.exec(`begin; set local role ${role}; select private.reset_demo();`),
    ).rejects.toThrow(/permission denied/)
    await db.exec('rollback')
  })
})
