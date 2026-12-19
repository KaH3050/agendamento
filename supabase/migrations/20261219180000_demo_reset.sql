-- The public demo is open to anyone: its accounts and passwords are on the login
-- page. This puts the two fictional businesses back as they were, with bookings
-- around today. It is scheduled to run every night (see schedule-demo-reset.sql).
--
-- It only touches the two demo businesses and the three demo accounts. Accounts
-- people created stay, but their bookings, which can hold a real name and phone,
-- are deleted along with everything else that was booked.

-- The demo accounts by id, so they are still found if a visitor renames one.
create table private.demo_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique
);
revoke all on private.demo_accounts from public, anon, authenticated;

create or replace function private.reset_demo()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  demo uuid[] := array(
    select id from public.businesses where slug in ('barbearia-exemplo', 'clinica-sorriso')
  );
begin
  -- ---------- Accounts ----------
  insert into private.demo_accounts (user_id, email)
  select id, email from auth.users
  where email in ('dono@exemplo.com', 'clinica@exemplo.com', 'cliente@exemplo.com')
  on conflict do nothing;

  -- The password is public: the login page shows it.
  update auth.users u
  set email = d.email,
      encrypted_password = extensions.crypt('demo1234', extensions.gen_salt('bf', 10)),
      raw_user_meta_data = u.raw_user_meta_data - 'avatar_url'
  from private.demo_accounts d
  where d.user_id = u.id;

  -- ---------- Out with everything visitors may have changed ----------
  -- Notes go with their bookings.
  delete from public.bookings where business_id = any (demo);
  delete from public.services where business_id = any (demo);
  delete from public.professionals where business_id = any (demo);
  delete from public.working_hours where business_id = any (demo);
  delete from public.blocked_dates where business_id = any (demo);
  delete from public.business_goals where business_id = any (demo);

  -- ---------- And back in ----------
  update public.businesses b
  set min_notice_min = r.min_notice_min, buffer_min = r.buffer_min
  from (values ('barbearia-exemplo', 60, 0), ('clinica-sorriso', 1440, 10))
    as r (slug, min_notice_min, buffer_min)
  where b.slug = r.slug;

  insert into public.services (business_id, name, duration_min, price_cents)
  select b.id, s.name, s.duration_min, s.price_cents
  from (values
    ('barbearia-exemplo', 1, 'Corte', 30, 4000),
    ('barbearia-exemplo', 2, 'Barba', 30, 3000),
    ('barbearia-exemplo', 3, 'Corte e barba', 60, 6500),
    ('barbearia-exemplo', 4, 'Corte infantil', 30, 3500),
    ('clinica-sorriso', 5, 'Consulta de avaliação', 30, 12000),
    ('clinica-sorriso', 6, 'Limpeza', 60, 25000),
    ('clinica-sorriso', 7, 'Restauração', 60, 30000),
    ('clinica-sorriso', 8, 'Clareamento, sessão', 90, 60000)
  ) as s (slug, position, name, duration_min, price_cents)
  join public.businesses b on b.slug = s.slug
  order by s.position;

  insert into public.professionals (business_id, name, specialty, bio, photo_url, portrait_url)
  select b.id, p.name, p.specialty, p.bio, p.photo, p.portrait
  from (values
    ('barbearia-exemplo', 1, 'João Ribeiro', 'Barbeiro, especialista em degradê',
     'Nove anos de tesoura e máquina. Gosta de cortes clássicos com acabamento bem marcado.',
     '/team/pro-joao.webp', '/team/pro-joao-portrait.webp'),
    ('barbearia-exemplo', 2, 'Pedro Santos', 'Barbeiro, cortes infantis e cacheados',
     'Paciente com os pequenos e craque em cabelo cacheado. Explica cada passo antes de começar.',
     '/team/pro-pedro.webp', '/team/pro-pedro-portrait.webp'),
    ('clinica-sorriso', 3, 'Dra. Ana Lima', 'Cirurgiã-dentista, clínica geral',
     'Cuida de prevenção e restaurações. Atende com calma quem tem receio de dentista.',
     '/team/pro-ana.webp', '/team/pro-ana-portrait.webp'),
    ('clinica-sorriso', 4, 'Dr. Paulo Freitas', 'Cirurgião-dentista, estética dental',
     'Faz clareamentos e restaurações estéticas. Mostra o plano de tratamento antes de cada sessão.',
     '/team/pro-paulo.webp', '/team/pro-paulo-portrait.webp')
  ) as p (slug, position, name, specialty, bio, photo, portrait)
  join public.businesses b on b.slug = p.slug
  order by p.position;

  -- Barbershop: Tuesday to Friday 9–19 with lunch, Saturday 8–17.
  -- Clinic: Monday to Friday 8–18, break 12:00–13:30.
  insert into public.working_hours (business_id, weekday, opens, closes, break_start, break_end)
  select b.id, h.weekday, h.opens::time, h.closes::time, h.break_start::time, h.break_end::time
  from (values
    ('barbearia-exemplo', 2, '09:00', '19:00', '12:00', '13:00'),
    ('barbearia-exemplo', 3, '09:00', '19:00', '12:00', '13:00'),
    ('barbearia-exemplo', 4, '09:00', '19:00', '12:00', '13:00'),
    ('barbearia-exemplo', 5, '09:00', '19:00', '12:00', '13:00'),
    ('barbearia-exemplo', 6, '08:00', '17:00', null, null),
    ('clinica-sorriso', 1, '08:00', '18:00', '12:00', '13:30'),
    ('clinica-sorriso', 2, '08:00', '18:00', '12:00', '13:30'),
    ('clinica-sorriso', 3, '08:00', '18:00', '12:00', '13:30'),
    ('clinica-sorriso', 4, '08:00', '18:00', '12:00', '13:30'),
    ('clinica-sorriso', 5, '08:00', '18:00', '12:00', '13:30')
  ) as h (slug, weekday, opens, closes, break_start, break_end)
  join public.businesses b on b.slug = h.slug;

  -- Christmas and New Year's Day, last year's to next year's.
  insert into public.blocked_dates (business_id, date, reason)
  select b.id, d.date, d.reason
  from public.businesses b
  cross join generate_series(-1, 1) as y
  cross join lateral (select extract(year from now())::int + y as year) t
  cross join lateral (values
    (make_date(t.year, 12, 25), 'Natal'), (make_date(t.year, 1, 1), 'Ano-novo')
  ) as d (date, reason)
  where b.id = any (demo);

  insert into public.business_goals (business_id, kind, target)
  select b.id, g.kind, g.target
  from (values
    ('barbearia-exemplo', 'revenue', 1000000),
    ('clinica-sorriso', 'visits', 130)
  ) as g (slug, kind, target)
  join public.businesses b on b.slug = g.slug;

  -- The demo customer: one booking ahead at each business, and one in the past.
  -- "from_day" is where to start looking for an open day, "step" which way.
  insert into public.bookings (
    business_id, service_id, professional_id, start_at, end_at, busy_until,
    customer_name, customer_phone, customer_email, account_id, attendance
  )
  select b.id, s.id, p.id, t.start_at,
    t.start_at + make_interval(mins => s.duration_min),
    t.start_at + make_interval(mins => s.duration_min + b.buffer_min),
    'Cliente Demonstração', '11900000000', a.email, a.user_id,
    (case when x.step < 0 then 'attended' end)::public.booking_attendance
  from (values
    ('barbearia-exemplo', 'Corte', 'João Ribeiro', '11:00', 2, 1),
    ('barbearia-exemplo', 'Corte', 'João Ribeiro', '11:00', -3, -1),
    ('clinica-sorriso', 'Consulta de avaliação', 'Dra. Ana Lima', '16:30', 4, 1)
  ) as x (slug, service, professional, at, from_day, step)
  join public.businesses b on b.slug = x.slug
  join public.services s on s.business_id = b.id and s.name = x.service
  join public.professionals p on p.business_id = b.id and p.name = x.professional
  join private.demo_accounts a on a.email = 'cliente@exemplo.com'
  cross join lateral (
    select ((now() at time zone b.time_zone)::date + x.from_day + x.step * n + x.at::time)
      at time zone b.time_zone as start_at
    from generate_series(0, 10) n
    where exists (
        select 1 from public.working_hours h
        where h.business_id = b.id and h.weekday = extract(
          dow from (now() at time zone b.time_zone)::date + x.from_day + x.step * n)
      )
      and not exists (
        select 1 from public.blocked_dates o
        where o.business_id = b.id
          and o.date = (now() at time zone b.time_zone)::date + x.from_day + x.step * n
      )
    order by n
    limit 1
  ) t;

  -- About three months of other fictional customers, and three weeks ahead. The
  -- "luck" comes from each time's own text, so every night makes the same past.
  with pattern (slug, at, service, professional, busy) as (values
    ('barbearia-exemplo', '09:00', 'Corte', 'João Ribeiro', 0.45),
    ('barbearia-exemplo', '10:00', 'Corte', 'João Ribeiro', 0.80),
    ('barbearia-exemplo', '10:30', 'Barba', 'João Ribeiro', 0.70),
    ('barbearia-exemplo', '13:30', 'Corte', 'João Ribeiro', 0.35),
    ('barbearia-exemplo', '14:00', 'Corte e barba', 'João Ribeiro', 0.60),
    ('barbearia-exemplo', '15:30', 'Barba', 'João Ribeiro', 0.65),
    ('barbearia-exemplo', '16:30', 'Corte', 'João Ribeiro', 0.80),
    ('barbearia-exemplo', '17:00', 'Corte e barba', 'João Ribeiro', 0.90),
    ('barbearia-exemplo', '18:00', 'Corte', 'João Ribeiro', 0.95),
    ('barbearia-exemplo', '18:30', 'Barba', 'João Ribeiro', 0.70),
    ('barbearia-exemplo', '09:30', 'Corte infantil', 'Pedro Santos', 0.40),
    ('barbearia-exemplo', '10:00', 'Corte infantil', 'Pedro Santos', 0.70),
    ('barbearia-exemplo', '11:00', 'Corte', 'Pedro Santos', 0.60),
    ('barbearia-exemplo', '13:00', 'Corte', 'Pedro Santos', 0.30),
    ('barbearia-exemplo', '14:30', 'Corte', 'Pedro Santos', 0.45),
    ('barbearia-exemplo', '16:00', 'Corte', 'Pedro Santos', 0.75),
    ('barbearia-exemplo', '16:30', 'Corte infantil', 'Pedro Santos', 0.60),
    ('barbearia-exemplo', '17:30', 'Corte', 'Pedro Santos', 0.90),
    ('barbearia-exemplo', '18:00', 'Corte e barba', 'Pedro Santos', 0.75),
    ('clinica-sorriso', '08:00', 'Consulta de avaliação', 'Dra. Ana Lima', 0.50),
    ('clinica-sorriso', '09:00', 'Limpeza', 'Dra. Ana Lima', 0.80),
    ('clinica-sorriso', '10:30', 'Restauração', 'Dra. Ana Lima', 0.65),
    ('clinica-sorriso', '14:00', 'Consulta de avaliação', 'Dra. Ana Lima', 0.60),
    ('clinica-sorriso', '15:00', 'Restauração', 'Dra. Ana Lima', 0.55),
    ('clinica-sorriso', '16:30', 'Limpeza', 'Dra. Ana Lima', 0.75),
    ('clinica-sorriso', '08:00', 'Limpeza', 'Dr. Paulo Freitas', 0.55),
    ('clinica-sorriso', '10:00', 'Clareamento, sessão', 'Dr. Paulo Freitas', 0.50),
    ('clinica-sorriso', '14:00', 'Limpeza', 'Dr. Paulo Freitas', 0.60),
    ('clinica-sorriso', '15:30', 'Consulta de avaliação', 'Dr. Paulo Freitas', 0.45),
    ('clinica-sorriso', '16:30', 'Clareamento, sessão', 'Dr. Paulo Freitas', 0.40)
  ),
  -- Fridays and Saturdays fill the barbershop, Mondays the clinic.
  rush (slug, weekday, factor) as (values
    ('barbearia-exemplo', 2, 0.70), ('barbearia-exemplo', 5, 1.15), ('barbearia-exemplo', 6, 1.25),
    ('clinica-sorriso', 1, 1.15), ('clinica-sorriso', 5, 0.75)
  ),
  times as (
    select b.id as business_id, b.slug, b.buffer_min, s.id as service_id, s.duration_min,
      p.id as professional_id, d.day, d.day - today.date as days_ahead,
      (d.day + x.at::time) at time zone b.time_zone as start_at,
      x.busy * coalesce(r.factor, 1) as busy,
      x.slug || d.day || x.at || x.professional as key
    from pattern x
    join public.businesses b on b.slug = x.slug
    join public.services s on s.business_id = b.id and s.name = x.service
    join public.professionals p on p.business_id = b.id and p.name = x.professional
    cross join lateral (select (now() at time zone b.time_zone)::date as date) today
    cross join lateral (
      select today.date + n as day from generate_series(-92, 21) n
    ) d
    join public.working_hours h
      on h.business_id = b.id and h.weekday = extract(dow from d.day)
      and x.at::time >= h.opens
      and x.at::time + make_interval(mins => s.duration_min) <= h.closes
    left join rush r on r.slug = b.slug and r.weekday = extract(dow from d.day)
    where not exists (
      select 1 from public.blocked_dates o where o.business_id = b.id and o.date = d.day
    )
  ),
  -- hashtext() looks random but answers the same for the same text.
  picked as (
    select *, row_number() over (partition by slug, day order by key) as turn,
      (abs(hashtext('came' || key)::bigint) % 1000) / 1000.0 as luck
    from times
    -- The further ahead, the fewer people have booked yet.
    where (abs(hashtext(key)::bigint) % 1000) / 1000.0
      < busy * (1 - greatest(days_ahead, 0) / 24.0)
  ),
  -- 7 and 80 share no factor, so nobody comes twice on the same day.
  guests as (
    select *, ((abs(hashtext(slug || day)::bigint) + turn * 7) % 80)::int as n from picked
  ),
  named as (
    select *,
      (case when slug = 'barbearia-exemplo'
        then array['Carlos','Rafael','Bruno','Diego','Lucas','Gustavo','Felipe','Thiago','André',
          'Marcelo','Vinícius','Leandro','Eduardo','Renato','Caio','Igor','Danilo']
        else array['Mariana','Juliana','Paulo','Fernanda','Camila','Patrícia','Roberto','Beatriz',
          'Larissa','Sônia','Ricardo','Aline','Cláudia','Marcos','Débora','Helena','Vera']
      end)[n % 17 + 1] || ' ' ||
      (array['Lima','Souza','Alves','Martins','Pereira','Nunes','Barros','Moreira','Castro',
        'Pinto','Teixeira','Freire','Campos'])[n % 13 + 1] as person
    from guests
  )
  insert into public.bookings (
    business_id, service_id, professional_id, start_at, end_at, busy_until,
    customer_name, customer_phone, customer_email, status, attendance
  )
  select business_id, service_id, professional_id, start_at,
    start_at + make_interval(mins => duration_min),
    start_at + make_interval(mins => duration_min + buffer_min),
    person,
    case when slug = 'barbearia-exemplo' then '119100000' else '119200000' end
      || lpad((n + 1)::text, 2, '0'),
    translate(lower(replace(person, ' ', '.')), 'áâãéêíôóúç', 'aaaeeioouc') || '@exemplo.com',
    (case when luck < 0.07 then 'cancelled' else 'confirmed' end)::public.booking_status,
    (case
      when luck < 0.07 or start_at + make_interval(mins => duration_min) > now() then null
      when luck < 0.13 then 'missed'
      -- A few of the latest are left for the owner to confirm.
      when days_ahead >= -2 and luck > 0.85 then null
      else 'attended'
    end)::public.booking_attendance
  from named
  -- Skips a time the demo customer already has.
  on conflict do nothing;
end;
$$;

revoke all on function private.reset_demo() from public, anon, authenticated;
