-- From the database advisor: index the composite foreign keys, and use one
-- read policy instead of two (each extra policy is checked on every row).
drop index if exists public.bookings_service_idx;
create index bookings_service_fk_idx on public.bookings (service_id, business_id);
create index bookings_professional_fk_idx on public.bookings (professional_id, business_id);

drop policy "Owners see their business's bookings" on public.bookings;
drop policy "Customers see their own bookings" on public.bookings;

create policy "Owners see their business's bookings; customers see their own"
  on public.bookings for select to authenticated
  using (
    business_id = (select private.my_business_id())
    or account_id = (select auth.uid())
  );
