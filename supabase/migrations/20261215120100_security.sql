-- Who may read and change what. Row Level Security (RLS) is on for every
-- table: with no policy, nobody but the server itself gets a single row.
--
-- In short:
--   * anyone: businesses, active services and team, opening hours;
--   * an owner: everything of their own business, nothing of any other;
--   * a customer: their own profile and their own bookings.
-- Bookings are never written directly. The functions in the next migration
-- check every rule and are the only way in.

-- Helpers live in a schema the API does not expose.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- The business the signed-in owner runs, or null for anyone else.
-- SECURITY DEFINER reads profiles without going through its own policies.
create or replace function private.my_business_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select business_id
  from public.profiles
  where user_id = auth.uid() and role = 'owner'
$$;

create or replace function private.is_customer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles where user_id = auth.uid() and role = 'customer'
  )
$$;

revoke all on function private.my_business_id() from public;
revoke all on function private.is_customer() from public;
grant execute on function private.my_business_id() to anon, authenticated;
grant execute on function private.is_customer() to anon, authenticated;

alter table public.businesses enable row level security;
alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.professionals enable row level security;
alter table public.working_hours enable row level security;
alter table public.blocked_dates enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_notes enable row level security;

-- Start from nothing and grant only what the app uses. "(select f())" lets
-- Postgres run the helper once per query instead of once per row.
revoke all on all tables in schema public from anon, authenticated;

-- ---------- Businesses ----------
grant select on public.businesses to anon, authenticated;
-- The owner changes only the booking rules from the panel.
grant update (min_notice_min, buffer_min) on public.businesses to authenticated;

create policy "Anyone can see businesses"
  on public.businesses for select to anon, authenticated
  using (true);

create policy "Owners update their own business"
  on public.businesses for update to authenticated
  using (id = (select private.my_business_id()))
  with check (id = (select private.my_business_id()));

-- ---------- Profiles ----------
grant select on public.profiles to authenticated;

create policy "People see their own profile"
  on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------- Services ----------
grant select on public.services to anon, authenticated;
grant insert (business_id, name, duration_min, price_cents, active),
  update (name, duration_min, price_cents, active)
  on public.services to authenticated;

create policy "Anyone can see active services; owners see all of theirs"
  on public.services for select to anon, authenticated
  using (active or business_id = (select private.my_business_id()));

create policy "Owners add services to their business"
  on public.services for insert to authenticated
  with check (business_id = (select private.my_business_id()));

create policy "Owners change their own services"
  on public.services for update to authenticated
  using (business_id = (select private.my_business_id()))
  with check (business_id = (select private.my_business_id()));

-- ---------- Professionals ----------
grant select on public.professionals to anon, authenticated;
grant insert (business_id, name, specialty, bio, active),
  update (name, specialty, bio, active)
  on public.professionals to authenticated;

create policy "Anyone can see the active team; owners see all of theirs"
  on public.professionals for select to anon, authenticated
  using (active or business_id = (select private.my_business_id()));

create policy "Owners add people to their team"
  on public.professionals for insert to authenticated
  with check (business_id = (select private.my_business_id()));

create policy "Owners change their own team"
  on public.professionals for update to authenticated
  using (business_id = (select private.my_business_id()))
  with check (business_id = (select private.my_business_id()));

-- Someone with customers waiting, or the last person on the team, cannot be
-- switched off. A trigger, so the rule holds however the row is updated.
create or replace function private.check_professional_deactivation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.active and not new.active then
    if exists (
      select 1 from public.bookings
      where professional_id = old.id and status = 'confirmed' and start_at > now()
    ) then
      raise exception 'professional_has_bookings';
    end if;
    if not exists (
      select 1 from public.professionals
      where business_id = old.business_id and active and id <> old.id
    ) then
      raise exception 'last_professional';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.check_professional_deactivation() from public, anon, authenticated;

create trigger professionals_check_deactivation
  before update of active on public.professionals
  for each row execute function private.check_professional_deactivation();

-- ---------- Opening hours ----------
grant select on public.working_hours to anon, authenticated;
grant insert, delete on public.working_hours to authenticated;

create policy "Anyone can see opening hours"
  on public.working_hours for select to anon, authenticated
  using (true);

create policy "Owners set their own hours"
  on public.working_hours for insert to authenticated
  with check (business_id = (select private.my_business_id()));

create policy "Owners clear their own hours"
  on public.working_hours for delete to authenticated
  using (business_id = (select private.my_business_id()));

-- ---------- Days off ----------
-- The public sees only the dates, through get_schedule(); reasons stay private.
grant select, insert, delete on public.blocked_dates to authenticated;
grant update (reason) on public.blocked_dates to authenticated;

create policy "Owners see their own days off"
  on public.blocked_dates for select to authenticated
  using (business_id = (select private.my_business_id()));

create policy "Owners add days off"
  on public.blocked_dates for insert to authenticated
  with check (business_id = (select private.my_business_id()));

create policy "Owners change their own days off"
  on public.blocked_dates for update to authenticated
  using (business_id = (select private.my_business_id()))
  with check (business_id = (select private.my_business_id()));

create policy "Owners remove their own days off"
  on public.blocked_dates for delete to authenticated
  using (business_id = (select private.my_business_id()));

-- ---------- Bookings ----------
-- Read only, and only by the business's owner or the customer who booked.
grant select on public.bookings to authenticated;

create policy "Owners see their business's bookings"
  on public.bookings for select to authenticated
  using (business_id = (select private.my_business_id()));

create policy "Customers see their own bookings"
  on public.bookings for select to authenticated
  using (account_id = (select auth.uid()));

-- ---------- Notes ----------
grant select on public.booking_notes to authenticated;

create policy "Only the business's owner reads notes"
  on public.booking_notes for select to authenticated
  using (business_id = (select private.my_business_id()));

-- ---------- New accounts ----------
-- Every sign-up becomes a customer. Owners are promoted by hand (see seed).
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  digits text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '\D', '', 'g');
begin
  if digits ~ '^55[0-9]{10,11}$' then
    digits := substr(digits, 3);
  end if;
  insert into public.profiles (user_id, role, name, phone, email)
  values (
    new.id,
    'customer',
    nullif(regexp_replace(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), '\s+', ' ', 'g'), ''),
    nullif(digits, ''),
    lower(new.email)
  );
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
