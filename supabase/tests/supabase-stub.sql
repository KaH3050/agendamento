-- The parts of Supabase our migrations rely on, reduced to what they use, so
-- the migrations run on a plain Postgres. Only for tests: never run this on
-- the real project.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

-- ---------- Supabase's default privileges ----------
-- Every new table and function in public is open to the API roles until a
-- migration closes it. Copied here on purpose: without it, a forgotten
-- "revoke" would pass the tests and still be open on the real project.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create schema extensions;
create extension pgcrypto with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;

-- ---------- Auth ----------
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  encrypted_password text,
  raw_user_meta_data jsonb
);

-- Who is calling, read from the request's token as in Supabase.
create function auth.uid()
returns uuid
language sql
stable
as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;

-- ---------- Storage ----------
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner_id text
);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;

-- "a/b/photo.webp" -> {a,b}
create function storage.foldername(name text)
returns text[]
language sql
immutable
as $$
  select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1]
$$;
