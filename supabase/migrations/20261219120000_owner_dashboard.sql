-- What the owner's dashboard needs: who came, what each booking was worth,
-- a monthly goal, bookings made by the owner and the list of customers.

-- ---------- Bookings ----------

create type public.booking_attendance as enum ('attended', 'missed');

alter table public.bookings
  -- Null until the owner says. Only a booking that stood can have it.
  add column attendance public.booking_attendance,
  add constraint attendance_needs_confirmed
    check (attendance is null or status = 'confirmed'),
  -- The price when it was booked. Reading it from the service instead would
  -- rewrite the past every time a price changes.
  add column price_cents int check (price_cents between 0 and 1000000),
  -- Someone who books by phone may have no e-mail to give. Booking on the
  -- public page still requires one: create_booking() checks it.
  alter column customer_email drop not null;

update public.bookings bk set price_cents = s.price_cents
from public.services s where s.id = bk.service_id;

alter table public.bookings alter column price_cents set not null;

-- Every way of booking gets the price from here, so none can forget it.
create or replace function private.set_booking_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.price_cents is null then
    select price_cents into new.price_cents from public.services where id = new.service_id;
  end if;
  return new;
end;
$$;

revoke all on function private.set_booking_price() from public, anon, authenticated;

create trigger bookings_set_price
  before insert on public.bookings
  for each row execute function private.set_booking_price();

-- One customer's history, by phone.
create index bookings_customer_idx
  on public.bookings (business_id, customer_phone, start_at desc);

-- The confirmation page shows the price that was agreed.
create or replace function private.booking_details(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'status', bk.status,
    'start', bk.start_at,
    'end', bk.end_at,
    'customerName', bk.customer_name,
    'service', jsonb_build_object(
      'name', s.name, 'durationMin', s.duration_min, 'priceCents', bk.price_cents),
    'professional', jsonb_build_object('name', p.name),
    'business', jsonb_build_object(
      'name', b.name, 'slug', b.slug, 'address', b.address, 'timeZone', b.time_zone)
  )
  from public.bookings bk
  join public.services s on s.id = bk.service_id
  join public.professionals p on p.id = bk.professional_id
  join public.businesses b on b.id = bk.business_id
  where bk.id = p_id
$$;

-- ---------- The monthly goal ----------
-- In a table of its own because anyone may read public.businesses.

create table public.business_goals (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  kind text not null check (kind in ('revenue', 'visits')),
  -- Cents for revenue, how many for visits.
  target int not null check (target between 1 and 100000000)
);

alter table public.business_goals enable row level security;
revoke all on public.business_goals from anon, authenticated;
grant select, insert, update, delete on public.business_goals to authenticated;

create policy "Owners see their own goal"
  on public.business_goals for select to authenticated
  using (business_id = (select private.my_business_id()));
create policy "Owners set their own goal"
  on public.business_goals for insert to authenticated
  with check (business_id = (select private.my_business_id()));
create policy "Owners change their own goal"
  on public.business_goals for update to authenticated
  using (business_id = (select private.my_business_id()))
  with check (business_id = (select private.my_business_id()));
create policy "Owners remove their own goal"
  on public.business_goals for delete to authenticated
  using (business_id = (select private.my_business_id()));

-- ---------- Owner ----------

-- Says whether the customer came. Null takes the answer back.
create or replace function public.owner_set_attendance(
  p_id uuid,
  p_attendance public.booking_attendance
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  select * into bk from public.bookings
  where id = p_id and business_id = private.my_business_id() for update;
  if not found then
    raise exception 'not_found';
  end if;
  if bk.status <> 'confirmed' or bk.start_at > now() then
    raise exception 'invalid_input' using detail = 'Not started yet';
  end if;
  update public.bookings set attendance = p_attendance where id = bk.id;
end;
$$;

-- Books for someone who called or walked in. The e-mail is optional and the
-- notice does not apply, but the time must still be free.
create or replace function public.owner_create_booking(
  p_service_id uuid,
  p_professional_id uuid,
  p_start timestamptz,
  p_name text,
  p_phone text,
  p_email text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  b public.businesses;
  svc public.services;
  name_clean text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  phone_clean text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  email_clean text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  new_id uuid;
begin
  select * into b from public.businesses where id = private.my_business_id();
  if not found then
    raise exception 'not_allowed';
  end if;
  select * into svc from public.services
  where id = p_service_id and business_id = b.id and active;
  if not found or not exists (
    select 1 from public.professionals
    where id = p_professional_id and business_id = b.id and active
  ) then
    raise exception 'invalid_input' using detail = 'Unknown service or professional';
  end if;

  if phone_clean ~ '^55[0-9]{10,11}$' then
    phone_clean := substr(phone_clean, 3);
  end if;
  if char_length(name_clean) not between 2 and 80
    or phone_clean !~ '^[0-9]{10,11}$'
    or email_clean !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'
    or char_length(email_clean) > 254
  then
    raise exception 'invalid_input' using detail = 'Invalid customer details';
  end if;

  if not private.is_free_slot(b.id, p_professional_id, p_start, svc.duration_min, null, true) then
    raise exception 'slot_unavailable';
  end if;

  begin
    insert into public.bookings (
      business_id, service_id, professional_id, start_at, end_at, busy_until,
      customer_name, customer_phone, customer_email
    ) values (
      b.id, svc.id, p_professional_id, p_start,
      p_start + make_interval(mins => svc.duration_min),
      p_start + make_interval(mins => svc.duration_min + b.buffer_min),
      name_clean, phone_clean, email_clean
    )
    returning id into new_id;
  exception when exclusion_violation then
    raise exception 'slot_unavailable';
  end;
  return new_id;
end;
$$;

-- Everyone who ever booked, one line per phone number, the latest first.
-- SECURITY INVOKER: the policies on bookings still apply.
create or replace function public.owner_customers()
returns table (
  phone text,
  name text,
  email text,
  visits int,
  missed int,
  spent_cents bigint,
  last_visit timestamptz,
  next_visit timestamptz,
  favorite_service text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    bk.customer_phone,
    -- People type their name differently each time: the latest one counts.
    (array_agg(bk.customer_name order by bk.start_at desc))[1],
    (array_agg(bk.customer_email order by bk.start_at desc)
      filter (where bk.customer_email is not null))[1],
    (count(*) filter (where bk.attendance = 'attended'))::int,
    (count(*) filter (where bk.attendance = 'missed'))::int,
    coalesce(sum(bk.price_cents) filter (where bk.attendance = 'attended'), 0),
    max(bk.start_at) filter (where bk.attendance = 'attended'),
    min(bk.start_at) filter (where bk.status = 'confirmed' and bk.start_at > now()),
    mode() within group (order by s.name) filter (where bk.status = 'confirmed')
  from public.bookings bk
  join public.services s on s.id = bk.service_id
  where bk.business_id = (select private.my_business_id())
  group by bk.customer_phone
  order by max(bk.start_at) desc
$$;

revoke all on function public.owner_set_attendance(uuid, public.booking_attendance)
  from public, anon, authenticated;
revoke all on function public.owner_create_booking(uuid, uuid, timestamptz, text, text, text)
  from public, anon, authenticated;
revoke all on function public.owner_customers() from public, anon, authenticated;
grant execute on function public.owner_set_attendance(uuid, public.booking_attendance) to authenticated;
grant execute on function public.owner_create_booking(uuid, uuid, timestamptz, text, text, text) to authenticated;
grant execute on function public.owner_customers() to authenticated;
