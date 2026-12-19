// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { actAs, createDatabase, ID, type Caller, type Person } from './database.ts'

let db: PGlite
beforeAll(async () => {
  db = await createDatabase()
}, 60_000)
afterAll(() => db.close())

const as = (person: Person, act: (caller: Caller) => Promise<void>) =>
  actAs(db, person, act)

/** The person tries one statement and the database must refuse it with this error. */
const refused = (person: Person, sql: string, error: string | RegExp) =>
  expect(
    as(person, async ({ rows }) => {
      await rows(sql)
    }),
  ).rejects.toThrow(error)

const DENIED = /permission denied/
const BLOCKED_BY_RLS = /row-level security/

const book = (extra = '') => `
  select public.create_booking('${ID.barber}', '${ID.haircut}',
    (current_date + 5 + time '14:00') at time zone 'America/Sao_Paulo',
    'Carla Dias', '11912345678', 'carla@exemplo.com' ${extra}) as token`

describe('the whole database', () => {
  it('has Row Level Security on for every public table', async () => {
    const { rows } = await db.query(
      `select relname from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`,
    )
    expect(rows).toEqual([])
  })

  // Fails when a new function is added and nobody decided who may call it.
  it.each([
    [
      'anon',
      [
        'busy_times',
        'cancel_booking_by_token',
        'create_booking',
        'get_booking_by_token',
        'get_schedule',
      ],
    ],
    [
      'authenticated',
      [
        'busy_times',
        'cancel_booking_by_token',
        'cancel_my_booking',
        'create_booking',
        'get_booking_by_token',
        'get_schedule',
        'my_bookings',
        'owner_cancel_booking',
        'owner_create_booking',
        'owner_customers',
        'owner_reschedule_booking',
        'owner_set_attendance',
        'save_working_hours',
      ],
    ],
  ])('lets %s call only the intended functions', async (role, expected) => {
    const { rows } = await db.query<{ proname: string }>(
      `select proname from pg_proc
       where pronamespace = 'public'::regnamespace
         and has_function_privilege($1, oid, 'execute')
       order by proname`,
      [role],
    )
    expect(rows.map((r) => r.proname)).toEqual(expected)
  })

  it('never lets one professional have two bookings at once, even from the server', async () => {
    await expect(
      db.query(`
        insert into public.bookings (business_id, service_id, professional_id, start_at, end_at,
          busy_until, customer_name, customer_phone, customer_email)
        select business_id, service_id, professional_id, start_at, end_at, busy_until,
          'Outra', '11900000009', 'outra@exemplo.com'
        from public.bookings where id = '${ID.anaAtBarber}'`),
    ).rejects.toThrow('bookings_no_overlap')
  })
})

describe('a visitor without an account', () => {
  it('sees businesses, and only active services', async () => {
    await as('anon', async ({ rows }) => {
      expect(await rows('select id from public.businesses')).toHaveLength(2)
      const services = await rows<{ name: string }>('select name from public.services')
      expect(services.map((s) => s.name).sort()).toEqual(['Consulta', 'Corte'])
    })
  })

  it.each(['bookings', 'booking_notes', 'profiles', 'blocked_dates', 'business_goals'])(
    'cannot read %s',
    (table) => refused('anon', `select * from public.${table}`, DENIED),
  )

  it.each([
    ['change a price', `update public.services set price_cents = 1`],
    ['delete a service', `delete from public.services`],
    ['write a booking directly', `insert into public.bookings default values`],
    ['change opening hours', `delete from public.working_hours`],
  ])('cannot %s', (_what, sql) => refused('anon', sql, DENIED))

  it('learns that a day is closed, but not why', async () => {
    await as('anon', async ({ rows }) => {
      const [row] = await rows<{ schedule: { blockedDates: string[] } }>(
        `select public.get_schedule('${ID.barber}') as schedule`,
      )
      expect(row.schedule.blockedDates).toHaveLength(1)
      expect(JSON.stringify(row)).not.toContain('Cirurgia')
    })
  })

  it('learns which times are taken, but not by whom', async () => {
    await as('anon', async ({ rows }) => {
      const busy = await rows(
        `select * from public.busy_times('${ID.barber}', now(), now() + interval '30 days')`,
      )
      expect(busy).toHaveLength(1)
      expect(Object.keys(busy[0]).sort()).toEqual([
        'end_at',
        'professional_id',
        'start_at',
      ])
    })
  })

  it('books a time and opens it with the link, without phone, e-mail or note', async () => {
    await as('anon', async ({ rows }) => {
      const [{ token }] = await rows<{ token: string }>(book(`, null, 'Alergia a látex'`))
      const [{ details }] = await rows<{ details: object }>(
        `select public.get_booking_by_token($1) as details`,
        [token],
      )
      expect(details).toMatchObject({ customerName: 'Carla Dias', status: 'confirmed' })
      const text = JSON.stringify(details)
      for (const secret of ['11912345678', 'carla@exemplo.com', 'Alergia']) {
        expect(text).not.toContain(secret)
      }
    })
  })

  it('cannot take a time that is already booked', () =>
    refused('anon', book(`, '${ID.joao}'`).replace('14:00', '10:00'), 'slot_unavailable'))

  it('erases the note when cancelling with the link', async () => {
    await as('anon', async ({ rows, asServer }) => {
      await rows(`select public.cancel_booking_by_token('${ID.anaToken}')`)
      await asServer()
      expect(
        await rows(`select status from public.bookings where id = '${ID.anaAtBarber}'`),
      ).toEqual([{ status: 'cancelled' }])
      expect(
        await rows(
          `select 1 from public.booking_notes where booking_id = '${ID.anaAtBarber}'`,
        ),
      ).toEqual([])
    })
  })
})

describe('an owner', () => {
  it.each([
    ['barberOwner', ID.barber, 'Nota da Ana', 'Cirurgia'],
    ['clinicOwner', ID.clinic, 'Nota do Bruno', 'Férias'],
  ] as const)(
    '%s sees the bookings, notes and days off of that business only',
    async (person, business, note, reason) => {
      await as(person, async ({ rows }) => {
        expect(await rows('select business_id from public.bookings')).toEqual([
          { business_id: business },
        ])
        expect(await rows('select note from public.booking_notes')).toEqual([{ note }])
        expect(await rows('select reason from public.blocked_dates')).toEqual([
          { reason },
        ])
      })
    },
  )

  it('sees their own inactive services', async () => {
    await as('barberOwner', async ({ rows }) => {
      expect(
        await rows(`select id from public.services where id = '${ID.oldService}'`),
      ).toHaveLength(1)
    })
    await as('clinicOwner', async ({ rows }) => {
      expect(
        await rows(`select id from public.services where id = '${ID.oldService}'`),
      ).toHaveLength(0)
    })
  })

  it('changes their own business', async () => {
    await as('barberOwner', async ({ rows, changed }) => {
      expect(
        await changed(
          `update public.services set price_cents = 5000 where id = '${ID.haircut}'`,
        ),
      ).toBe(1)
      expect(
        await changed(
          `update public.businesses set buffer_min = 10 where id = '${ID.barber}'`,
        ),
      ).toBe(1)
      await rows(
        `select public.save_working_hours('[{"weekday":1,"opens":"09:00","closes":"18:00"}]')`,
      )
      expect(
        await rows(
          `select weekday from public.working_hours where business_id = '${ID.barber}'`,
        ),
      ).toEqual([{ weekday: 1 }])
      // Saving replaces the barbershop's week and leaves the clinic's alone.
      expect(
        await rows(
          `select weekday from public.working_hours where business_id = '${ID.clinic}'`,
        ),
      ).toHaveLength(7)
    })
  })

  // RLS hides the other business's rows, so these succeed and change nothing.
  it.each([
    ['prices', `update public.services set price_cents = 1 where id = '${ID.checkup}'`],
    ['team', `update public.professionals set name = 'X Y' where id = '${ID.dentist}'`],
    ['rules', `update public.businesses set buffer_min = 5 where id = '${ID.clinic}'`],
    ['hours', `delete from public.working_hours where business_id = '${ID.clinic}'`],
    ['days off', `delete from public.blocked_dates where business_id = '${ID.clinic}'`],
  ])("cannot change another business's %s", async (_what, sql) => {
    await as('barberOwner', async ({ changed }) => {
      expect(await changed(sql)).toBe(0)
    })
  })

  it.each([
    [
      'add a service to another business',
      `insert into public.services (business_id, name, duration_min, price_cents)
       values ('${ID.clinic}', 'Intruso', 30, 100)`,
      BLOCKED_BY_RLS,
    ],
    [
      'add a day off to another business',
      `insert into public.blocked_dates (business_id, date) values ('${ID.clinic}', current_date)`,
      BLOCKED_BY_RLS,
    ],
    [
      "cancel another business's booking",
      `select public.owner_cancel_booking('${ID.brunoAtClinic}')`,
      'not_found',
    ],
    [
      "move another business's booking",
      `select public.owner_reschedule_booking('${ID.brunoAtClinic}', now() + interval '6 days')`,
      'not_found',
    ],
    ['rename the business', `update public.businesses set name = 'Outro'`, DENIED],
    [
      'take over another business',
      `update public.profiles set business_id = '${ID.clinic}'`,
      DENIED,
    ],
    [
      'change a booking without the functions',
      `update public.bookings set customer_name = 'X Y'`,
      DENIED,
    ],
    [
      'switch off someone with customers waiting',
      `update public.professionals set active = false where id = '${ID.joao}'`,
      'professional_has_bookings',
    ],
  ])('cannot %s', (_what, sql, error) => refused('barberOwner', sql, error))
})

/** The owner books for someone on the phone, at an hour of the day five days ahead. */
const bookForCustomer = (
  time: string,
  { professional = ID.joao as string, email = 'null' } = {},
) => `
  select public.owner_create_booking('${ID.haircut}', '${professional}',
    (current_date + 5 + time '${time}') at time zone 'America/Sao_Paulo',
    '  Dora   Reis ', '+55 (11) 91234-5678', ${email}) as id`

/** Makes Ana's booking one that has already happened. */
const ANA_WAS_HERE = `
  update public.bookings
  set start_at = start_at - interval '10 days', end_at = end_at - interval '10 days',
    busy_until = busy_until - interval '10 days'
  where id = '${ID.anaAtBarber}'`

describe("the owner's dashboard", () => {
  it('books for a customer without an e-mail, at the price of the day', async () => {
    await as('barberOwner', async ({ rows }) => {
      const [{ id }] = await rows<{ id: string }>(bookForCustomer('14:00'))
      await rows('update public.services set price_cents = 9900')
      expect(
        await rows(
          `select customer_name, customer_phone, customer_email, price_cents
           from public.bookings where id = $1`,
          [id],
        ),
      ).toEqual([
        {
          customer_name: 'Dora Reis',
          customer_phone: '11912345678',
          customer_email: null,
          price_cents: 4000,
        },
      ])
    })
  })

  it.each([
    ['a time that is taken', 'barberOwner', bookForCustomer('10:00'), 'slot_unavailable'],
    [
      'a time when it is closed',
      'barberOwner',
      bookForCustomer('21:00'),
      'slot_unavailable',
    ],
    [
      'a broken e-mail',
      'barberOwner',
      bookForCustomer('14:00', { email: `'sem-arroba'` }),
      'invalid_input',
    ],
    [
      "someone else's professional",
      'barberOwner',
      bookForCustomer('14:00', { professional: ID.dentist }),
      'invalid_input',
    ],
    [
      "another business's service",
      'clinicOwner',
      bookForCustomer('14:00'),
      'invalid_input',
    ],
    ['a customer doing it', 'ana', bookForCustomer('14:00'), 'not_allowed'],
  ] as const)('refuses a booking with %s', (_what, person, sql, error) =>
    refused(person, sql, error),
  )

  it('records who came, and forgets it again', async () => {
    await as('barberOwner', async ({ rows, asServer }) => {
      await asServer()
      await rows(ANA_WAS_HERE)
      await rows('set local role authenticated')
      const mark = async (value: string) => {
        await rows(`select public.owner_set_attendance('${ID.anaAtBarber}', ${value})`)
        return rows('select attendance from public.bookings')
      }
      expect(await mark(`'attended'`)).toEqual([{ attendance: 'attended' }])
      expect(await mark(`'missed'`)).toEqual([{ attendance: 'missed' }])
      expect(await mark('null')).toEqual([{ attendance: null }])
    })
  })

  it.each([
    ['before the time', 'barberOwner', ID.anaAtBarber, 'invalid_input'],
    ['of another business', 'barberOwner', ID.brunoAtClinic, 'not_found'],
    ['as the customer', 'ana', ID.anaAtBarber, 'not_found'],
  ] as const)('refuses attendance %s', (_what, person, id, error) =>
    refused(person, `select public.owner_set_attendance('${id}', 'attended')`, error),
  )

  it('lists only their own customers, one line per phone', async () => {
    await as('barberOwner', async ({ rows }) => {
      await rows(bookForCustomer('14:00'))
      await rows(bookForCustomer('15:00', { email: `'dora@exemplo.com'` }))
      const customers = await rows<{ name: string; email: string | null }>(
        'select * from public.owner_customers()',
      )
      expect(customers.map((c) => [c.name, c.email])).toEqual([
        ['Dora Reis', 'dora@exemplo.com'],
        ['Ana', 'ana@exemplo.com'],
      ])
    })
    await as('ana', async ({ rows }) => {
      expect(await rows('select * from public.owner_customers()')).toEqual([])
    })
  })

  it('keeps the goal private to the business', async () => {
    await as('barberOwner', async ({ rows, asServer }) => {
      await rows(
        `insert into public.business_goals values ('${ID.barber}', 'revenue', 500000)`,
      )
      expect(await rows('select kind, target from public.business_goals')).toEqual([
        { kind: 'revenue', target: 500000 },
      ])
      await asServer()
      await rows(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: ID.clinicOwner, role: 'authenticated' }),
      ])
      await rows('set local role authenticated')
      expect(await rows('select * from public.business_goals')).toEqual([])
    })
    await refused(
      'clinicOwner',
      `insert into public.business_goals values ('${ID.barber}', 'visits', 1)`,
      BLOCKED_BY_RLS,
    )
  })
})

describe('a customer', () => {
  it('sees only their own bookings and profile, and no notes', async () => {
    await as('ana', async ({ rows }) => {
      expect(await rows('select id from public.bookings')).toEqual([
        { id: ID.anaAtBarber },
      ])
      expect(await rows('select email from public.profiles')).toEqual([
        { email: 'ana@exemplo.com' },
      ])
      expect(await rows('select * from public.booking_notes')).toEqual([])
      expect(await rows('select * from public.blocked_dates')).toEqual([])
      const [{ mine }] = await rows<{ mine: { id: string }[] }>(
        'select public.my_bookings() as mine',
      )
      expect(mine.map((b) => b.id)).toEqual([ID.anaAtBarber])
    })
  })

  it('cancels their own booking', async () => {
    await as('ana', async ({ rows }) => {
      await rows(`select public.cancel_my_booking('${ID.anaAtBarber}')`)
      expect(await rows('select status from public.bookings')).toEqual([
        { status: 'cancelled' },
      ])
    })
  })

  it('has new bookings saved to their account', async () => {
    await as('bruno', async ({ rows }) => {
      await rows(book())
      expect(await rows('select id from public.bookings')).toHaveLength(2)
    })
  })

  it.each([
    [
      "cancel someone else's booking",
      `select public.cancel_my_booking('${ID.anaAtBarber}')`,
      'not_found',
    ],
    [
      'use the owner functions, even on their own booking',
      `select public.owner_cancel_booking('${ID.brunoAtClinic}')`,
      'not_found',
    ],
    ['set opening hours', `select public.save_working_hours('[]')`, 'not_allowed'],
    ['become an owner', `update public.profiles set role = 'owner'`, DENIED],
    [
      'add a service',
      `insert into public.services (business_id, name, duration_min, price_cents)
       values ('${ID.clinic}', 'Intruso', 30, 100)`,
      BLOCKED_BY_RLS,
    ],
  ])('cannot %s', (_what, sql, error) => refused('bruno', sql, error))

  it('cannot sign up as an owner', async () => {
    const id = '00000000-0000-4000-8000-000000000999'
    await db.transaction(async (tx) => {
      await tx.query(
        'insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)',
        [
          id,
          'esperto@exemplo.com',
          JSON.stringify({
            name: 'Esperto',
            phone: '11900000005',
            role: 'owner',
            business_id: ID.barber,
          }),
        ],
      )
      const { rows } = await tx.query(
        'select role, business_id from public.profiles where user_id = $1',
        [id],
      )
      expect(rows).toEqual([{ role: 'customer', business_id: null }])
      await tx.rollback()
    })
  })
})

describe('profile photos', () => {
  const upload = (folder: string, owner: string) =>
    `insert into storage.objects (bucket_id, name, owner_id)
     values ('avatars', '${folder}/nova.webp', '${owner}')`

  it('lets a customer add, see and remove only their own', async () => {
    await as('ana', async ({ rows, changed }) => {
      expect(await changed(upload(ID.ana, ID.ana))).toBe(1)
      const files = await rows<{ owner_id: string }>(
        'select owner_id from storage.objects',
      )
      expect(files).toEqual([{ owner_id: ID.ana }, { owner_id: ID.ana }])
      expect(await changed('delete from storage.objects')).toBe(2)
    })
  })

  it.each([
    ["a customer into someone else's folder", 'ana', upload(ID.bruno, ID.ana)],
    ['an owner', 'barberOwner', upload(ID.barberOwner, ID.barberOwner)],
    ['a visitor', 'anon', upload(ID.ana, ID.ana)],
  ] as const)('refuses an upload from %s', (_what, person, sql) =>
    refused(person, sql, BLOCKED_BY_RLS),
  )
})
