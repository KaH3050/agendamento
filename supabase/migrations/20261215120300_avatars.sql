-- Profile photos. The bucket is public to read, so an <img> can show a photo
-- by its address, but nobody can list what is in it. Each file sits in a
-- folder named after its owner's user id, under a random name, and only that
-- person may add, replace or remove files there.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Customers upload photos to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_customer())
  );

-- Deleting needs to see the row, so the owner of a file may select it (and
-- only their own: listing the bucket shows nobody else's photos).
create policy "People see their own photo files"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and owner_id = (select auth.uid())::text);

create policy "People remove their own photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and owner_id = (select auth.uid())::text);
