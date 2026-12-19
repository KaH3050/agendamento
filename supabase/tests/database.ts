import { PGlite, type Transaction } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdirSync, readFileSync } from 'node:fs'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

/** Fixed ids, so the tests can name each record. */
export const ID = {
  barber: '00000000-0000-4000-8000-0000000000a1',
  clinic: '00000000-0000-4000-8000-0000000000a2',
  barberOwner: '00000000-0000-4000-8000-0000000000b1',
  clinicOwner: '00000000-0000-4000-8000-0000000000b2',
  ana: '00000000-0000-4000-8000-0000000000c1',
  bruno: '00000000-0000-4000-8000-0000000000c2',
  haircut: '00000000-0000-4000-8000-0000000000d1',
  checkup: '00000000-0000-4000-8000-0000000000d2',
  oldService: '00000000-0000-4000-8000-0000000000d3',
  joao: '00000000-0000-4000-8000-0000000000e1',
  pedro: '00000000-0000-4000-8000-0000000000e2',
  dentist: '00000000-0000-4000-8000-0000000000e3',
  anaAtBarber: '00000000-0000-4000-8000-0000000000f1',
  brunoAtClinic: '00000000-0000-4000-8000-0000000000f2',
  anaToken: '00000000-0000-4000-8000-000000000101',
} as const

/** Two businesses, two owners and two customers: enough for anyone to try to cross a line. */
const FIXTURES = `
  insert into public.businesses (id, slug, name, category, address) values
    ('${ID.barber}', 'barbearia', 'Barbearia', 'Barbearia', 'Rua A, 1'),
    ('${ID.clinic}', 'clinica', 'Clínica', 'Odontologia', 'Rua B, 2');

  -- Everyone signs up as a customer; owners are promoted by hand afterwards.
  insert into auth.users (id, email, raw_user_meta_data) values
    ('${ID.barberOwner}', 'dono@exemplo.com', '{"name":"Dono","phone":"11900000001"}'),
    ('${ID.clinicOwner}', 'clinica@exemplo.com', '{"name":"Dona","phone":"11900000002"}'),
    ('${ID.ana}', 'ana@exemplo.com', '{"name":"Ana","phone":"11900000003"}'),
    ('${ID.bruno}', 'bruno@exemplo.com', '{"name":"Bruno","phone":"11900000004"}');
  update public.profiles set role = 'owner', business_id = '${ID.barber}'
    where user_id = '${ID.barberOwner}';
  update public.profiles set role = 'owner', business_id = '${ID.clinic}'
    where user_id = '${ID.clinicOwner}';

  insert into public.services (id, business_id, name, duration_min, price_cents, active) values
    ('${ID.haircut}', '${ID.barber}', 'Corte', 30, 4000, true),
    ('${ID.oldService}', '${ID.barber}', 'Serviço antigo', 30, 4000, false),
    ('${ID.checkup}', '${ID.clinic}', 'Consulta', 30, 9000, true);
  insert into public.professionals (id, business_id, name) values
    ('${ID.joao}', '${ID.barber}', 'João'),
    ('${ID.pedro}', '${ID.barber}', 'Pedro'),
    ('${ID.dentist}', '${ID.clinic}', 'Dra. Lima');
  insert into public.working_hours (business_id, weekday, opens, closes)
    select b.id, d, '08:00', '20:00' from public.businesses b, generate_series(0, 6) d;
  insert into public.blocked_dates (business_id, date, reason) values
    ('${ID.barber}', current_date + 60, 'Cirurgia'),
    ('${ID.clinic}', current_date + 60, 'Férias');

  insert into public.bookings (id, business_id, service_id, professional_id, start_at, end_at,
    busy_until, customer_name, customer_phone, customer_email, account_id, cancel_token)
  select v.id::uuid, v.business::uuid, v.service::uuid, v.professional::uuid,
    t.at, t.at + interval '30 min', t.at + interval '30 min',
    v.name, v.phone, v.email, v.account::uuid, v.token::uuid
  from (values
    ('${ID.anaAtBarber}', '${ID.barber}', '${ID.haircut}', '${ID.joao}',
      'Ana', '11900000003', 'ana@exemplo.com', '${ID.ana}', '${ID.anaToken}'),
    ('${ID.brunoAtClinic}', '${ID.clinic}', '${ID.checkup}', '${ID.dentist}',
      'Bruno', '11900000004', 'bruno@exemplo.com', '${ID.bruno}', gen_random_uuid()::text)
  ) as v (id, business, service, professional, name, phone, email, account, token),
  lateral (select (current_date + 5 + time '10:00') at time zone 'America/Sao_Paulo' as at) t;
  insert into public.booking_notes (booking_id, business_id, note) values
    ('${ID.anaAtBarber}', '${ID.barber}', 'Nota da Ana'),
    ('${ID.brunoAtClinic}', '${ID.clinic}', 'Nota do Bruno');

  insert into storage.objects (bucket_id, name, owner_id) values
    ('avatars', '${ID.ana}/foto.webp', '${ID.ana}'),
    ('avatars', '${ID.bruno}/foto.webp', '${ID.bruno}');
`

/**
 * A real Postgres running inside this process (compiled to WebAssembly), with
 * the project's own migrations applied in order. No Docker, no network, and
 * nothing here can touch the real project.
 */
export async function createDatabase(data: string = FIXTURES): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { btree_gist, pgcrypto } })
  await db.exec(read('./supabase-stub.sql'))
  const folder = new URL('../migrations/', import.meta.url)
  for (const file of readdirSync(folder).sort()) {
    await db.exec(read(`../migrations/${file}`))
  }
  await db.exec(data)
  return db
}

const PEOPLE = {
  anon: null,
  barberOwner: ID.barberOwner,
  clinicOwner: ID.clinicOwner,
  ana: ID.ana,
  bruno: ID.bruno,
}
export type Person = keyof typeof PEOPLE

export interface Caller {
  /** Runs a query and answers with its rows. */
  rows<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
  /** Runs an insert, update or delete and answers with how many rows it changed. */
  changed(sql: string, params?: unknown[]): Promise<number>
  /** Goes back to the server's own role, to look at what really happened. */
  asServer(): Promise<void>
}

/**
 * Does something as one person, the way the Supabase API would: their role
 * and token are set on a transaction. It is always rolled back, so no test
 * sees what another one did.
 */
export async function actAs(
  db: PGlite,
  person: Person,
  act: (caller: Caller) => Promise<void>,
): Promise<void> {
  const userId = PEOPLE[person]
  const role = userId ? 'authenticated' : 'anon'
  await db.transaction(async (tx: Transaction) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify(userId ? { sub: userId, role } : { role }),
    ])
    await tx.exec(`set local role ${role}`)
    await act({
      rows: async <T>(sql: string, params?: unknown[]) =>
        (await tx.query<T>(sql, params)).rows,
      changed: async (sql, params) => (await tx.query(sql, params)).affectedRows ?? 0,
      asServer: async () => {
        await tx.exec('reset role')
      },
    })
    await tx.rollback()
  })
}
