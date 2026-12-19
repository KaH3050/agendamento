-- The demo: the same two fictional businesses as the mock in src/data/demoData.ts.
-- Run once on an empty database. Create the demo accounts through Auth first
-- (src/data/demoLogins.ts), then make the two owners' profiles point to their business.

insert into public.businesses
  (slug, name, category, address, tagline, logo_url, cover_url, theme, min_notice_min, buffer_min)
values
  ('barbearia-exemplo', 'Barbearia Exemplo', 'Barbearia', 'Rua Exemplo, 120, São Paulo, SP',
   'Corte na tesoura e na máquina, barba na toalha quente.',
   '/logos/barbearia.svg', '/covers/barbearia.webp', 'barbearia', 60, 0),
  ('clinica-sorriso', 'Clínica Sorriso', 'Odontologia', 'Avenida Exemplo, 455, sala 12, São Paulo, SP',
   'Clínica geral e estética dental, com atendimento sem pressa.',
   '/logos/clinica.svg', '/covers/clinica.webp', 'clinica', 1440, 10);

-- Services, team, hours and about four months of bookings.
select private.reset_demo();
