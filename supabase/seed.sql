-- Demo data: the same two fictional businesses as the mock in src/data/demoData.ts.
-- Run once on an empty database. Accounts are created through Auth (see
-- scripts/create-demo-accounts.mjs), then linked at the end of this file.

insert into public.businesses
  (slug, name, category, address, tagline, logo_url, cover_url, theme, min_notice_min, buffer_min)
values
  ('barbearia-exemplo', 'Barbearia Exemplo', 'Barbearia', 'Rua Exemplo, 120, São Paulo, SP',
   'Corte na tesoura e na máquina, barba na toalha quente.',
   '/logos/barbearia.svg', '/covers/barbearia.webp', 'barbearia', 60, 0),
  ('clinica-sorriso', 'Clínica Sorriso', 'Odontologia', 'Avenida Exemplo, 455, sala 12, São Paulo, SP',
   'Clínica geral e estética dental, com atendimento sem pressa.',
   '/logos/clinica.svg', '/covers/clinica.webp', 'clinica', 1440, 10);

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

insert into public.blocked_dates (business_id, date, reason)
select b.id, d.date::date, d.reason
from public.businesses b
cross join (values ('2026-12-25', 'Natal'), ('2027-01-01', 'Ano-novo')) as d (date, reason);

-- A few fictional bookings on each open day of the next two weeks, so the
-- owner's agenda is not empty in the demo.
insert into public.bookings (
  business_id, service_id, professional_id, start_at, end_at, busy_until,
  customer_name, customer_phone, customer_email
)
select b.id, s.id, p.id, slot.start_at,
  slot.start_at + make_interval(mins => s.duration_min),
  slot.start_at + make_interval(mins => s.duration_min + b.buffer_min),
  x.person, '11900000' || lpad((row_number() over ())::text, 3, '0'),
  lower(replace(split_part(x.person, ' ', 1), 'á', 'a')) || '@exemplo.com'
from (values
  ('barbearia-exemplo', '10:00', 'Corte', 'João Ribeiro', 'Carlos Lima'),
  ('barbearia-exemplo', '14:00', 'Corte e barba', 'João Ribeiro', 'Rafael Souza'),
  ('barbearia-exemplo', '15:30', 'Barba', 'João Ribeiro', 'Bruno Alves'),
  ('barbearia-exemplo', '10:00', 'Corte infantil', 'Pedro Santos', 'Diego Martins'),
  ('barbearia-exemplo', '16:00', 'Corte', 'Pedro Santos', 'Carlos Lima'),
  ('clinica-sorriso', '09:00', 'Limpeza', 'Dra. Ana Lima', 'Mariana Costa'),
  ('clinica-sorriso', '14:00', 'Consulta de avaliação', 'Dra. Ana Lima', 'Juliana Rocha'),
  ('clinica-sorriso', '15:00', 'Restauração', 'Dra. Ana Lima', 'Paulo Mendes'),
  ('clinica-sorriso', '10:00', 'Clareamento, sessão', 'Dr. Paulo Freitas', 'Fernanda Dias'),
  ('clinica-sorriso', '14:00', 'Limpeza', 'Dr. Paulo Freitas', 'Mariana Costa')
) as x (slug, time, service, professional, person)
join public.businesses b on b.slug = x.slug
join public.services s on s.business_id = b.id and s.name = x.service
join public.professionals p on p.business_id = b.id and p.name = x.professional
cross join lateral generate_series(
  (now() at time zone b.time_zone)::date + 1,
  (now() at time zone b.time_zone)::date + 14,
  interval '1 day'
) as day
cross join lateral (
  select (day::date + x.time::time) at time zone b.time_zone as start_at
) as slot
where exists (
    select 1 from public.working_hours h
    where h.business_id = b.id and h.weekday = extract(dow from day)
  )
  and not exists (
    select 1 from public.blocked_dates d where d.business_id = b.id and d.date = day::date
  );
