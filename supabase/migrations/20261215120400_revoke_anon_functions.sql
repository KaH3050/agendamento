-- Supabase grants EXECUTE on every new function in public to anon and
-- authenticated by name, so "revoke ... from public" in the previous
-- migration did not take it away from anon. Functions that need a signed-in
-- person are closed to anon here. (They already did nothing for anon, since
-- auth.uid() is null; now they cannot even be called.)
revoke execute on function public.my_bookings() from anon;
revoke execute on function public.cancel_my_booking(uuid) from anon;
revoke execute on function public.owner_cancel_booking(uuid) from anon;
revoke execute on function public.owner_reschedule_booking(uuid, timestamptz) from anon;
revoke execute on function public.save_working_hours(jsonb) from anon;

-- From now on, new functions in public are callable only by those granted by name.
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;
