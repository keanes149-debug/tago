-- Fase 1: lista cerrada de actividades, perfiles (solo para saber quién es
-- administrador) y la lista de interesados de la landing.
-- Todas las tablas tienen Row Level Security activado.
--
-- Permisos: no dependemos de que Supabase dé acceso automático a las
-- tablas nuevas. Cada tabla dice exactamente qué puede hacer cada rol
-- (grant), y después las reglas RLS (policy) filtran qué filas.

-- ---------------------------------------------------------------
-- Actividades: lista cerrada. No existe "otro".
-- ---------------------------------------------------------------
create table public.actividades (
  slug   text primary key,
  nombre text not null unique,
  orden  smallint not null unique,
  activa boolean not null default true
);

insert into public.actividades (slug, nombre, orden) values
  ('boda',             'Boda',                        1),
  ('cumpleanos',       'Cumpleaños en salón o local', 2),
  ('cena_empresa',     'Cena de empresa',             3),
  ('concierto',        'Concierto',                   4),
  ('cine',             'Cine',                        5),
  ('partido',          'Partido',                     6),
  ('feria',            'Feria',                       7),
  ('gimnasio',         'Gimnasio',                    8),
  ('caminata_deporte', 'Caminata o deporte',          9),
  ('compras',          'Compras',                    10),
  ('tramites',         'Trámites',                   11),
  ('conocer_ciudad',   'Conocer la ciudad',          12);

alter table public.actividades enable row level security;

-- Cualquiera puede ver la lista. Nadie la cambia desde la app.
revoke all on public.actividades from anon, authenticated;
grant select on public.actividades to anon, authenticated;

create policy "actividades: lectura pública"
  on public.actividades for select
  to anon, authenticated
  using (true);

-- ---------------------------------------------------------------
-- Perfiles. En la Fase 1 solo se usa para saber quién es admin.
-- En la Fase 2 se agregan foto, intereses, idiomas y verificación.
-- ---------------------------------------------------------------
create type public.rol as enum ('cliente', 'companero', 'admin');

create table public.perfiles (
  id        uuid primary key references auth.users (id) on delete cascade,
  nombre    text not null default '',
  rol       public.rol not null default 'cliente',
  creado_en timestamptz not null default now()
);

alter table public.perfiles enable row level security;

-- ¿La persona que hace la consulta es administrador?
-- "security definer" deja leer perfiles sin caer en las propias reglas
-- de RLS; solo devuelve verdadero o falso.
create function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles
    where id = (select auth.uid()) and rol = 'admin'
  );
$$;

revoke all on function public.es_admin() from public;
grant execute on function public.es_admin() to anon, authenticated;

-- Cada uno ve su propio perfil; el admin ve todos.
revoke all on public.perfiles from anon, authenticated;
grant select on public.perfiles to authenticated;

create policy "perfiles: ver el propio o ser admin"
  on public.perfiles for select
  to authenticated
  using (id = (select auth.uid()) or (select public.es_admin()));

-- Sin políticas de insert/update/delete: nadie puede cambiar su rol
-- desde la app. El primer admin se crea a mano en el panel de Supabase.

-- ---------------------------------------------------------------
-- Interesados: formulario de la landing.
-- ---------------------------------------------------------------
create type public.tipo_interesado as enum ('cliente', 'companero');

create table public.interesados (
  id               uuid primary key default gen_random_uuid(),
  tipo             public.tipo_interesado not null,
  nombre           text not null check (char_length(btrim(nombre)) between 2 and 80),
  celular          text not null check (celular ~ '^[67][0-9]{7}$'),
  actividad        text not null references public.actividades (slug),
  zona             text not null check (char_length(btrim(zona)) between 2 and 60),
  -- Presupuesto (cliente) o precio (compañero) por hora, en Bs.
  monto_bs         integer not null check (monto_bs between 10 and 5000),
  es_mayor_de_edad boolean not null check (es_mayor_de_edad),
  acepta_contacto  boolean not null check (acepta_contacto),
  creado_en        timestamptz not null default now()
);

create index interesados_creado_en_idx on public.interesados (creado_en desc);

alter table public.interesados enable row level security;

-- Cualquiera puede anotarse, pero no puede leer, cambiar ni borrar nada.
revoke all on public.interesados from anon, authenticated;
grant insert on public.interesados to anon, authenticated;
grant select, delete on public.interesados to authenticated;

create policy "interesados: cualquiera se anota"
  on public.interesados for insert
  to anon, authenticated
  with check (true);

-- Solo el admin ve la lista (tiene teléfonos).
create policy "interesados: solo admin lee"
  on public.interesados for select
  to authenticated
  using ((select public.es_admin()));

-- Solo el admin borra (cuando alguien pide que borren sus datos).
create policy "interesados: solo admin borra"
  on public.interesados for delete
  to authenticated
  using ((select public.es_admin()));
