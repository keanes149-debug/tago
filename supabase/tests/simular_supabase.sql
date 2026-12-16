-- Solo para pruebas en un Postgres común (no en Supabase).
-- Crea lo mínimo que Supabase ya trae: roles anon/authenticated,
-- el esquema auth con la tabla users y la función auth.uid().
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end
$$;

create schema auth;

create table auth.users (
  id                 uuid primary key,
  email              text,
  raw_user_meta_data jsonb not null default '{}'
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Igual que un proyecto nuevo de Supabase con "Grant API access to new
-- tables automatically" apagado: las tablas nuevas NO dan permisos solos.
-- Cada migración tiene que dar los suyos (grant).

-- Almacenamiento (Storage), lo mínimo para probar sus reglas.
create schema storage;

create table storage.buckets (
  id                 text primary key,
  name               text not null,
  public             boolean not null default false,
  file_size_limit    bigint,
  allowed_mime_types text[]
);

create table storage.objects (
  id        uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name      text not null,
  owner     uuid
);

alter table storage.objects enable row level security;

-- Igual que Supabase: la carpeta de "carpeta/archivo.jpg" es {carpeta}.
create function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $$
declare
  partes text[];
begin
  select string_to_array(name, '/') into partes;
  return partes[1:array_length(partes, 1) - 1];
end
$$;

grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to anon, authenticated;
grant execute on function storage.foldername(text) to anon, authenticated;
