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
  id    uuid primary key,
  email text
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
