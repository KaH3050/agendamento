-- The only ways to create, cancel or move a booking. Each function checks the
-- same rules as the app (src/scheduling/availability.ts) again on the server,
-- because a browser can send anything. Errors are short codes the app
-- turns into messages: slot_unavailable, invalid_input, not_found, not_allowed.
--
-- They are SECURITY DEFINER: they run with the owner's rights to read the
-- bookings they need, so each one checks the caller itself. search_path is
-- empty so nobody can slip in a table of the same name.

-- ---------- The availability rule ----------

-- Is `p_start` a free start time for this professional and service?
-- Mirrors getAvailableSlots(): inside opening hours, on the 30-minute grid,
-- outside the break, not on a day off, not in the past, respecting the notice
-- (customers only) and not overlapping another booking plus the buffer.
create or replace function private.is_free_slot(
  p_business_id uuid,
  p_professional_id uuid,
  p_start timestamptz,
  p_duration_min int,
  p_ignore_booking_id uuid default null,
  p_by_owner boolean default false
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.businesses;
  h public.working_hours;
  local_start timestamp;
  start_min int;
  end_min int;
  slot_end timestamptz := p_start + make_interval(mins => p_duration_min);
begin
  select * into b from public.businesses where id = p_business_id;
  if not found then
    return false;
  end if;

  local_start := p_start at time zone b.time_zone;
  if exists (
    select 1 from public.blocked_dates
    where business_id = b.id and date = local_start::date
  ) then
    return false;
  end if;

  select * into h from public.working_hours
  where business_id = b.id and weekday = extract(dow from local_start);
  if not found then
    return false;
  end if;

  start_min := extract(hour from local_start) * 60 + extract(minute from local_start);
  end_min := start_min + p_duration_min;
  if extract(second from local_start) <> 0
    or start_min < extract(hour from h.opens) * 60 + extract(minute from h.opens)
    or end_min > extract(hour from h.closes) * 60 + extract(minute from h.closes)
    or (start_min - (extract(hour from h.opens) * 60 + extract(minute from h.opens))) % 30 <> 0
  then
    return false;
  end if;

  if h.break_start is not null
    and start_min < extract(hour from h.break_end) * 60 + extract(minute from h.break_end)
    and end_min > extract(hour from h.break_start) * 60 + extract(minute from h.break_start)
  then
    return false;
  end if;

  if p_start <= now() then
    return false;
  end if;
  if not p_by_owner and p_start < now() + make_interval(mins => b.min_notice_min) then
    return false;
  end if;

  return not exists (
    select 1 from public.bookings
    where professional_id = p_professional_id
      and status = 'confirmed'
      and id is distinct from p_ignore_booking_id
      and start_at < slot_end + make_interval(mins => b.buffer_min)
      and p_start < end_at + make_interval(mins => b.buffer_min)
  );
end;
$$;

revoke all on function private.is_free_slot(uuid, uuid, timestamptz, int, uuid, boolean)
  from public, anon, authenticated;

-- Cancelling erases the note: it may hold health details and is no longer needed.
create or replace function private.cancel_booking_row(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.bookings set status = 'cancelled' where id = p_id;
  delete from public.booking_notes where booking_id = p_id;
$$;

revoke all on function private.cancel_booking_row(uuid) from public, anon, authenticated;

-- What the confirmation page and "Minha conta" show about one booking.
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
      'name', s.name, 'durationMin', s.duration_min, 'priceCents', s.price_cents),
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

revoke all on function private.booking_details(uuid) from public, anon, authenticated;

-- ---------- Public ----------

-- Opening hours, the dates the business is closed (without the reasons) and
-- the booking rules: what the public page needs to work out free times.
create or replace function public.get_schedule(p_business_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'workingHours', coalesce((
      select jsonb_agg(jsonb_build_object(
        'weekday', weekday,
        'opens', to_char(opens, 'HH24:MI'),
        'closes', to_char(closes, 'HH24:MI'),
        'breakStart', to_char(break_start, 'HH24:MI'),
        'breakEnd', to_char(break_end, 'HH24:MI')
      ) order by weekday)
      from public.working_hours where business_id = b.id
    ), '[]'::jsonb),
    'blockedDates', coalesce((
      select jsonb_agg(to_char(date, 'YYYY-MM-DD') order by date)
      from public.blocked_dates where business_id = b.id and date >= current_date - 1
    ), '[]'::jsonb),
    'rules', jsonb_build_object('minNoticeMin', b.min_notice_min, 'bufferMin', b.buffer_min)
  )
  from public.businesses b
  where b.id = p_business_id
$$;

-- When each professional is busy, without a word about who booked.
create or replace function public.busy_times(p_business_id uuid, p_from timestamptz, p_to timestamptz)
returns table (start_at timestamptz, end_at timestamptz, professional_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select bk.start_at, bk.end_at, bk.professional_id
  from public.bookings bk
  where bk.business_id = p_business_id
    and bk.status = 'confirmed'
    and bk.start_at < p_to
    and bk.end_at > p_from
    -- A window of at most ~3 months, so nobody can scan the whole table.
    and p_to - p_from <= interval '95 days'
$$;

-- Books a time. Checks the customer's details, the note, the service, the
-- professional and the time again; with no professional chosen, gives the
-- booking to whoever is free and has the fewest bookings that day.
create or replace function public.create_booking(
  p_business_id uuid,
  p_service_id uuid,
  p_start timestamptz,
  p_name text,
  p_phone text,
  p_email text,
  p_professional_id uuid default null,
  p_note text default null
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
  email_clean text := lower(btrim(coalesce(p_email, '')));
  note_clean text;
  chosen uuid;
  local_day date;
  token uuid;
  new_id uuid;
begin
  select * into b from public.businesses where id = p_business_id;
  select * into svc from public.services
  where id = p_service_id and business_id = p_business_id and active;
  if b.id is null or svc.id is null then
    raise exception 'invalid_input' using detail = 'Unknown service';
  end if;

  -- The same checks as validateCustomer() in the app.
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

  -- The same clean-up as normalizeNote(): line breaks unified, control
  -- characters dropped, at most one empty line, no blank notes.
  if p_note is not null then
    note_clean := replace(replace(p_note, E'\r\n', E'\n'), E'\r', E'\n');
    note_clean := regexp_replace(note_clean, '[\x01-\x09\x0B-\x1F\x7F]', '', 'g');
    note_clean := btrim(regexp_replace(note_clean, E'\n{3,}', E'\n\n', 'g'), E' \n\t');
    note_clean := nullif(note_clean, '');
    if char_length(note_clean) > 300 then
      raise exception 'invalid_input' using detail = 'Invalid note';
    end if;
  end if;

  if p_professional_id is not null and not exists (
    select 1 from public.professionals
    where id = p_professional_id and business_id = b.id and active
  ) then
    raise exception 'invalid_input' using detail = 'Unknown professional';
  end if;

  local_day := (p_start at time zone b.time_zone)::date;
  select p.id into chosen
  from public.professionals p
  where p.business_id = b.id
    and p.active
    and (p_professional_id is null or p.id = p_professional_id)
    and private.is_free_slot(b.id, p.id, p_start, svc.duration_min)
  order by (
    select count(*) from public.bookings bk
    where bk.professional_id = p.id
      and bk.status = 'confirmed'
      and (bk.start_at at time zone b.time_zone)::date = local_day
  ), p.sort_order
  limit 1;

  if chosen is null then
    raise exception 'slot_unavailable';
  end if;

  begin
    insert into public.bookings (
      business_id, service_id, professional_id, start_at, end_at, busy_until,
      customer_name, customer_phone, customer_email, account_id
    ) values (
      b.id, svc.id, chosen, p_start,
      p_start + make_interval(mins => svc.duration_min),
      p_start + make_interval(mins => svc.duration_min + b.buffer_min),
      name_clean, phone_clean, email_clean,
      -- Signed in as a customer: the booking shows up under "Minha conta".
      case when private.is_customer() then auth.uid() end
    )
    returning id, cancel_token into new_id, token;
  exception when exclusion_violation then
    -- Someone else took this time a moment ago.
    raise exception 'slot_unavailable';
  end;

  if note_clean is not null then
    insert into public.booking_notes (booking_id, business_id, note)
    values (new_id, b.id, note_clean);
  end if;

  return token;
end;
$$;

-- What the holder of the confirmation link may see.
create or replace function public.get_booking_by_token(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.booking_details(id) from public.bookings where cancel_token = p_token
$$;

create or replace function public.cancel_booking_by_token(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  select * into bk from public.bookings where cancel_token = p_token for update;
  if not found then
    raise exception 'not_found';
  end if;
  if bk.start_at <= now() then
    raise exception 'invalid_input' using detail = 'Already started';
  end if;
  perform private.cancel_booking_row(bk.id);
end;
$$;

-- ---------- Customer ----------

create or replace function public.my_bookings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    private.booking_details(id) || jsonb_build_object('id', id, 'cancelToken', cancel_token)
    order by start_at
  ), '[]'::jsonb)
  from public.bookings
  where account_id = auth.uid() and private.is_customer()
$$;

create or replace function public.cancel_my_booking(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  if not private.is_customer() then
    raise exception 'not_allowed';
  end if;
  -- Someone else's booking gets the same answer as one that does not exist.
  select * into bk from public.bookings
  where id = p_id and account_id = auth.uid() for update;
  if not found then
    raise exception 'not_found';
  end if;
  if bk.status <> 'confirmed' or bk.start_at <= now() then
    raise exception 'invalid_input' using detail = 'Not cancellable';
  end if;
  perform private.cancel_booking_row(bk.id);
end;
$$;

-- ---------- Owner ----------

create or replace function public.owner_cancel_booking(p_id uuid)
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
  if bk.status = 'cancelled' then
    return;
  end if;
  if bk.start_at <= now() then
    raise exception 'invalid_input' using detail = 'Already started';
  end if;
  perform private.cancel_booking_row(bk.id);
end;
$$;

-- Moves a booking to another free time with the same professional. The
-- notice does not apply to the owner; the buffer does.
create or replace function public.owner_reschedule_booking(p_id uuid, p_start timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
  duration int;
  buffer int;
begin
  select * into bk from public.bookings
  where id = p_id and business_id = private.my_business_id() for update;
  if not found then
    raise exception 'not_found';
  end if;
  if bk.status <> 'confirmed' or bk.start_at <= now() then
    raise exception 'invalid_input' using detail = 'Not movable';
  end if;

  select s.duration_min, b.buffer_min into duration, buffer
  from public.services s join public.businesses b on b.id = s.business_id
  where s.id = bk.service_id;

  if not private.is_free_slot(bk.business_id, bk.professional_id, p_start, duration, bk.id, true) then
    raise exception 'slot_unavailable';
  end if;

  begin
    update public.bookings
    set start_at = p_start,
        end_at = p_start + make_interval(mins => duration),
        busy_until = p_start + make_interval(mins => duration + buffer)
    where id = bk.id;
  exception when exclusion_violation then
    raise exception 'slot_unavailable';
  end;
end;
$$;

-- Replaces the week's opening hours in one go, so the agenda never sees half of them.
-- SECURITY INVOKER: it runs as the owner, so the policies above still apply.
create or replace function public.save_working_hours(p_hours jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  business uuid := private.my_business_id();
begin
  if business is null then
    raise exception 'not_allowed';
  end if;
  delete from public.working_hours where business_id = business;
  insert into public.working_hours (business_id, weekday, opens, closes, break_start, break_end)
  select business, (h ->> 'weekday')::smallint, (h ->> 'opens')::time, (h ->> 'closes')::time,
    nullif(h ->> 'breakStart', '')::time, nullif(h ->> 'breakEnd', '')::time
  from jsonb_array_elements(p_hours) h;
exception
  when check_violation or unique_violation or invalid_datetime_format
    or datetime_field_overflow or invalid_text_representation then
    raise exception 'invalid_input' using detail = 'Invalid working hours';
end;
$$;

-- ---------- Who may call what ----------
-- Functions are callable by everyone by default; take that back first.
revoke all on function public.get_schedule(uuid) from public;
revoke all on function public.busy_times(uuid, timestamptz, timestamptz) from public;
revoke all on function public.create_booking(uuid, uuid, timestamptz, text, text, text, uuid, text) from public;
revoke all on function public.get_booking_by_token(uuid) from public;
revoke all on function public.cancel_booking_by_token(uuid) from public;
revoke all on function public.my_bookings() from public;
revoke all on function public.cancel_my_booking(uuid) from public;
revoke all on function public.owner_cancel_booking(uuid) from public;
revoke all on function public.owner_reschedule_booking(uuid, timestamptz) from public;
revoke all on function public.save_working_hours(jsonb) from public;

grant execute on function public.get_schedule(uuid) to anon, authenticated;
grant execute on function public.busy_times(uuid, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.create_booking(uuid, uuid, timestamptz, text, text, text, uuid, text) to anon, authenticated;
grant execute on function public.get_booking_by_token(uuid) to anon, authenticated;
grant execute on function public.cancel_booking_by_token(uuid) to anon, authenticated;
grant execute on function public.my_bookings() to authenticated;
grant execute on function public.cancel_my_booking(uuid) to authenticated;
grant execute on function public.owner_cancel_booking(uuid) to authenticated;
grant execute on function public.owner_reschedule_booking(uuid, timestamptz) to authenticated;
grant execute on function public.save_working_hours(jsonb) to authenticated;
