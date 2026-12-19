-- About three months of fictional bookings, so the owner's dashboard has
-- something to show. Run after seed.sql. Only adds bookings: a time that is
-- already taken is skipped, so running it again later just fills new days.

-- One phone per person, so "Clientes" shows each of the seed's people once.
update public.bookings bk
set customer_phone = p.phone
from (values
  ('barbearia-exemplo', 'Carlos Lima', '11910000001'),
  ('barbearia-exemplo', 'Rafael Souza', '11910000002'),
  ('barbearia-exemplo', 'Bruno Alves', '11910000003'),
  ('barbearia-exemplo', 'Diego Martins', '11910000004'),
  ('clinica-sorriso', 'Mariana Costa', '11920000081'),
  ('clinica-sorriso', 'Juliana Rocha', '11920000082'),
  ('clinica-sorriso', 'Paulo Mendes', '11920000083'),
  ('clinica-sorriso', 'Fernanda Dias', '11920000084')
) as p (slug, name, phone)
join public.businesses b on b.slug = p.slug
where bk.business_id = b.id and bk.customer_name = p.name
  and bk.account_id is null and bk.customer_phone like '11900000___';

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
-- A cancelled booking does not hold its time, so the constraint alone would
-- let this script add the cancelled ones again.
where not exists (
  select 1 from public.bookings o
  where o.professional_id = named.professional_id and o.start_at = named.start_at
)
on conflict do nothing;

-- The seed's own bookings that have already passed.
update public.bookings
set attendance = (case when abs(hashtext(id::text)::bigint) % 100 < 8
  then 'missed' else 'attended' end)::public.booking_attendance
where status = 'confirmed' and attendance is null and account_id is null
  and end_at < now() - interval '2 days';

insert into public.business_goals (business_id, kind, target)
select b.id, g.kind, g.target
from (values
  ('barbearia-exemplo', 'revenue', 1000000),
  ('clinica-sorriso', 'visits', 150)
) as g (slug, kind, target)
join public.businesses b on b.slug = g.slug
on conflict do nothing;
