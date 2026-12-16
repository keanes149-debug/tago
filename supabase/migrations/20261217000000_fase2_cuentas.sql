-- Fase 2 (1 de 2): cuentas con Google, perfil, datos privados,
-- verificación en persona, suspensión y avisos para el administrador.
--
-- Reglas que hace cumplir la base, aunque alguien llame directo a Supabase:
-- - Cada persona lee y cambia solo SU perfil y SUS datos privados.
-- - El rol (cliente o compañero) se elige una sola vez. Después solo lo
--   cambia el admin. Nadie se hace admin desde la app.
-- - Nadie se verifica solo. Solo el admin verifica, y solo perfiles completos.
-- - Si alguien verificado cambia su foto, nombre, intereses u horario,
--   vuelve a "pendiente".
-- - Nombre, intereses y horario no pueden tener teléfonos, enlaces ni redes.
-- - Entre usuarios se ve solo el nombre de pila (función ver_personas).
--   La tabla perfiles solo le entrega a cada uno SU fila (y todo al admin).
-- - Si alguien cambia su celular, el admin recibe un aviso.
-- - Al verificar, la foto tiene que ser la misma que vio el admin.
-- - Las fotos son privadas. Solo el servidor las sube (para borrarles
--   la ubicación escondida). Las ve quien puede ver el perfil.

-- ---------------------------------------------------------------
-- Ayudantes
-- ---------------------------------------------------------------

-- ¿Todos los textos de la lista tienen entre 1 y `maximo` caracteres?
create function public.textos_cortos(lista text[], maximo integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(char_length(btrim(x)) between 1 and maximo), true)
  from unnest(lista) as x;
$$;

-- ¿El texto trae un teléfono, un enlace o una red social?
-- Así nadie se pasa el contacto por fuera del equipo. La misma regla está
-- en la app (src/lib/textos.ts) para mostrar el error antes.
create function public.tiene_datos_de_contacto(p_texto text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_texto is not null and (
       -- 7 o más dígitos seguidos, aunque estén separados por espacios, puntos o
       -- guiones. Antes se quitan las horas ("14.00", "8:30", "9h00") y los
       -- rangos de horas ("14-18"), para no confundir un horario con un teléfono.
       -- Solo cuentan como hora si son horas reales (0 a 24, minutos 00 a 59)
       -- y no tienen dígitos pegados: "700-12-345" sigue siendo un teléfono.
       regexp_replace(
         regexp_replace(
           regexp_replace(p_texto,
             '(^|[^0-9.:])([01]?[0-9]|2[0-3])[.:hH][0-5][0-9](?![0-9]|[.:][0-9])', '\1 ', 'g'),
           '(^|[^0-9.:–—-])([01]?[0-9]|2[0-4])[[:space:]]*[-–—][[:space:]]*([01]?[0-9]|2[0-4])(?![0-9.:]|[[:space:]]*[-–—][[:space:]]*[0-9])',
           '\1 ', 'g'),
         '[[:space:].()/+–—-]', '', 'g') ~ '[0-9]{7,}'
       -- enlaces
    or lower(p_texto) ~ '(https?://|www\.|wa\.me|t\.me|bit\.ly)'
    or lower(p_texto) ~ '[a-z0-9-]+\.(com|net|org|bo|me|io|app|link|ly|co|info|xyz|gg|tv)\M'
       -- usuarios de redes (@algo) y nombres de redes o apps de mensajes
    or p_texto ~ '@[A-Za-z0-9_.]{2,}'
    or translate(lower(p_texto), 'áéíóúü', 'aeiouu')
         ~ '\m(instagram|insta|ig|tiktok|facebook|face|fb|whatsapp|wsp|wpp|wasap|guasap|telegram|snapchat|snap|onlyfans|twitter|threads)\M'
  );
$$;

-- ¿Algún texto de la lista trae datos de contacto?
create function public.lista_tiene_datos_de_contacto(p_lista text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_or(public.tiene_datos_de_contacto(x)), false)
  from unnest(p_lista) as x;
$$;

-- ---------------------------------------------------------------
-- Perfiles: columnas nuevas
-- ---------------------------------------------------------------
create type public.estado_verificacion as enum ('pendiente', 'verificado', 'rechazado', 'suspendido');

-- El rol empieza vacío: la persona lo elige una sola vez al completar su perfil.
alter table public.perfiles
  alter column rol drop default,
  alter column rol drop not null;

alter table public.perfiles
  add column foto_path text,
  add column intereses text[] not null default '{}',
  add column idiomas text[] not null default '{}',
  -- Solo compañeros:
  add column precio_hora_bs integer,
  add column horario text,
  -- La persona confirma que es mayor de 18. El admin lo comprueba en persona.
  add column mayor_de_edad boolean not null default false,
  -- De la verificación solo se guarda: el estado, quién y cuándo.
  add column estado_verificacion public.estado_verificacion not null default 'pendiente',
  add column verificado_por uuid references public.perfiles (id) on delete set null,
  add column verificado_en timestamptz,
  add column borrado_solicitado_en timestamptz,
  add column actualizado_en timestamptz not null default now(),
  add constraint perfiles_nombre_largo check (char_length(nombre) <= 80),
  -- La foto tiene que estar en la carpeta de la propia persona.
  add constraint perfiles_foto_propia check (foto_path is null or foto_path like id::text || '/%'),
  add constraint perfiles_intereses check (
    cardinality(intereses) <= 10 and public.textos_cortos(intereses, 30)
  ),
  add constraint perfiles_idiomas check (
    idiomas <@ array['es', 'en', 'pt', 'qu', 'gn', 'ay', 'fr', 'de', 'it']
  ),
  add constraint perfiles_precio check (precio_hora_bs is null or precio_hora_bs between 10 and 5000),
  add constraint perfiles_horario check (horario is null or char_length(horario) <= 200),
  add constraint perfiles_sin_contacto check (
    not public.tiene_datos_de_contacto(nombre)
    and not public.tiene_datos_de_contacto(horario)
    and not public.lista_tiene_datos_de_contacto(intereses)
  );

-- Los admins que ya existen quedan verificados.
update public.perfiles
   set estado_verificacion = 'verificado', verificado_en = now()
 where rol = 'admin';

-- Cada uno puede cambiar estas columnas de SU perfil y nada más.
-- El estado de verificación no está: solo lo cambia el admin con una función.
grant update (
  nombre, rol, foto_path, intereses, idiomas, precio_hora_bs, horario,
  mayor_de_edad, borrado_solicitado_en
) on public.perfiles to authenticated;

create policy "perfiles: cada uno cambia el suyo"
  on public.perfiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Protecciones que corren en cada cambio de un perfil.
create function public.proteger_perfil()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
begin
  -- Sin usuario de la app (auth.uid() nulo) es un cambio hecho a mano desde
  -- el panel de Supabase: se permite todo.
  if v_usuario is not null and new.rol is distinct from old.rol then
    if old.rol = 'admin' or new.rol is null or new.rol = 'admin' then
      raise exception 'El rol de administrador no se cambia desde la app.'
        using errcode = '42501';
    end if;
    -- Una sola vez: de vacío a cliente o compañero. Después, solo el admin.
    if old.rol is not null and not public.es_admin() then
      raise exception 'El rol se elige una sola vez. Para cambiarlo, hablá con el equipo.'
        using errcode = '42501';
    end if;
  end if;

  -- Si cambia lo que el admin revisó, hay que verificar de nuevo.
  if old.estado_verificacion = 'verificado'
     and new.estado_verificacion = 'verificado'
     and old.rol is distinct from 'admin'
     and (new.foto_path is distinct from old.foto_path
          or new.nombre is distinct from old.nombre
          or new.intereses is distinct from old.intereses
          or new.horario is distinct from old.horario) then
    new.estado_verificacion := 'pendiente';
    new.verificado_por := null;
    new.verificado_en := null;
  end if;

  new.actualizado_en := now();
  return new;
end;
$$;

create trigger proteger_perfil
  before update on public.perfiles
  for each row execute function public.proteger_perfil();

-- Al crear una cuenta (por ejemplo con Google) se crea su perfil vacío,
-- con el nombre que trae Google, sin rol y sin verificar.
-- Si el nombre de Google trae un teléfono o un enlace, el perfil se crea
-- con el nombre vacío (si no, la regla de abajo haría fallar el registro):
-- la persona lo escribe al completar su perfil.
create function public.crear_perfil_nuevo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nombre text := left(btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  )), 80);
begin
  if public.tiene_datos_de_contacto(v_nombre) then
    v_nombre := '';
  end if;
  insert into public.perfiles (id, nombre)
  values (new.id, v_nombre)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger crear_perfil_nuevo
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo();

-- ---------------------------------------------------------------
-- ¿Quién puede ver a una persona (su nombre de pila, foto, intereses e
-- idiomas)? Por ahora: ella misma y el admin. La migración de planes amplía
-- esto (cliente y compañero de un plan).
-- ---------------------------------------------------------------
create function public.puede_ver_perfil(p_perfil uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and (p_perfil = (select auth.uid()) or public.es_admin());
$$;

revoke all on function public.puede_ver_perfil(uuid) from public;
grant execute on function public.puede_ver_perfil(uuid) to authenticated;

-- La tabla perfiles sigue entregando solo la fila propia (o todas al admin):
-- la política "perfiles: ver el propio o ser admin" de la Fase 1 queda igual.
-- Entre usuarios se usa esta función, que entrega solo lo que se puede ver:
-- nombre de pila, foto, intereses e idiomas. Nada de nombre completo,
-- horario, quién verificó ni pedido de borrado.
create function public.ver_personas(p_ids uuid[])
returns table (
  id uuid,
  nombre_pila text,
  foto_path text,
  intereses text[],
  idiomas text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, split_part(btrim(p.nombre), ' ', 1), p.foto_path, p.intereses, p.idiomas
  from public.perfiles p
  where p.id = any(p_ids)
    and p.id <> (select auth.uid())
    and public.puede_ver_perfil(p.id);
$$;

revoke all on function public.ver_personas(uuid[]) from public;
grant execute on function public.ver_personas(uuid[]) to authenticated;

-- ---------------------------------------------------------------
-- Actividades de cada compañero
-- ---------------------------------------------------------------
create table public.perfil_actividades (
  perfil_id uuid not null references public.perfiles (id) on delete cascade,
  actividad text not null references public.actividades (slug),
  primary key (perfil_id, actividad)
);

alter table public.perfil_actividades enable row level security;

revoke all on public.perfil_actividades from anon, authenticated;
grant select, insert, delete on public.perfil_actividades to authenticated;

create policy "perfil_actividades: ver las propias o ser admin"
  on public.perfil_actividades for select
  to authenticated
  using (perfil_id = (select auth.uid()) or (select public.es_admin()));

create policy "perfil_actividades: agregar las propias"
  on public.perfil_actividades for insert
  to authenticated
  with check (perfil_id = (select auth.uid()));

create policy "perfil_actividades: quitar las propias"
  on public.perfil_actividades for delete
  to authenticated
  using (perfil_id = (select auth.uid()));

-- ---------------------------------------------------------------
-- Avisos para el admin (cambio de celular, plan aceptado, ...).
-- Solo los ve el admin. Los crea la base, nunca un usuario.
-- ---------------------------------------------------------------
create type public.tipo_aviso as enum ('cambio_celular', 'plan_aceptado');

create table public.avisos_admin (
  id           uuid primary key default gen_random_uuid(),
  tipo         public.tipo_aviso not null,
  perfil_id    uuid references public.perfiles (id) on delete cascade,
  salida_id    uuid, -- se conecta con la tabla de planes en la siguiente migración
  detalle      text,
  creado_en    timestamptz not null default now(),
  atendido_en  timestamptz,
  atendido_por uuid references public.perfiles (id) on delete set null
);

create index avisos_admin_pendientes_idx on public.avisos_admin (creado_en desc) where atendido_en is null;

alter table public.avisos_admin enable row level security;

revoke all on public.avisos_admin from anon, authenticated;
grant select on public.avisos_admin to authenticated;

create policy "avisos_admin: solo admin"
  on public.avisos_admin for select
  to authenticated
  using ((select public.es_admin()));

create function public.marcar_aviso_atendido(p_aviso uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede atender avisos.' using errcode = '42501';
  end if;
  update public.avisos_admin
     set atendido_en = now(), atendido_por = (select auth.uid())
   where id = p_aviso and atendido_en is null;
end;
$$;

revoke all on function public.marcar_aviso_atendido(uuid) from public;
grant execute on function public.marcar_aviso_atendido(uuid) to authenticated;

-- ---------------------------------------------------------------
-- Datos privados: solo la persona y el admin los ven.
-- Ningún otro usuario, ni siquiera en un plan aceptado.
-- (La frase clave se agrega en la Fase 3.)
-- ---------------------------------------------------------------
create table public.datos_privados (
  perfil_id          uuid primary key references public.perfiles (id) on delete cascade,
  celular            text not null check (celular ~ '^[67][0-9]{7}$'),
  emergencia_nombre  text not null check (char_length(btrim(emergencia_nombre)) between 2 and 80),
  -- Puede ser celular o teléfono fijo (8 dígitos).
  emergencia_celular text not null check (emergencia_celular ~ '^[2-7][0-9]{7}$'),
  actualizado_en     timestamptz not null default now(),
  constraint datos_privados_emergencia_distinta check (emergencia_celular <> celular)
);

alter table public.datos_privados enable row level security;

revoke all on public.datos_privados from anon, authenticated;
grant select, insert, update on public.datos_privados to authenticated;

create policy "datos_privados: ver los propios o ser admin"
  on public.datos_privados for select
  to authenticated
  using (perfil_id = (select auth.uid()) or (select public.es_admin()));

create policy "datos_privados: guardar los propios"
  on public.datos_privados for insert
  to authenticated
  with check (perfil_id = (select auth.uid()));

create policy "datos_privados: cambiar los propios"
  on public.datos_privados for update
  to authenticated
  using (perfil_id = (select auth.uid()))
  with check (perfil_id = (select auth.uid()));

-- Si cambia el celular, el admin recibe un aviso con el número anterior.
create function public.avisar_cambio_celular()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  if new.celular is distinct from old.celular then
    insert into public.avisos_admin (tipo, perfil_id, detalle)
    values ('cambio_celular', new.perfil_id, 'Celular anterior: ' || old.celular);
  end if;
  return new;
end;
$$;

create trigger avisar_cambio_celular
  before update on public.datos_privados
  for each row execute function public.avisar_cambio_celular();

-- ---------------------------------------------------------------
-- Verificación, suspensión y rol (solo admin)
-- ---------------------------------------------------------------

-- ¿La persona que hace la consulta está verificada?
create function public.es_verificado()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles
    where id = (select auth.uid()) and estado_verificacion = 'verificado'
  );
$$;

revoke all on function public.es_verificado() from public;
grant execute on function public.es_verificado() to authenticated;

-- Única forma de cambiar el estado de una cuenta: verificar, rechazar,
-- suspender o volver a pendiente. Guarda quién y cuándo.
-- p_foto: la foto que el admin tenía en pantalla. Para verificar tiene que
-- ser exactamente la foto actual (si la persona la cambió mientras tanto,
-- no se verifica).
create function public.cambiar_verificacion(
  p_perfil uuid,
  p_estado public.estado_verificacion,
  p_foto text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perfil public.perfiles%rowtype;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar el estado de una cuenta.'
      using errcode = '42501';
  end if;
  if p_perfil = (select auth.uid()) then
    raise exception 'No podés cambiar el estado de tu propia cuenta.' using errcode = '42501';
  end if;

  select * into v_perfil from public.perfiles where id = p_perfil for update;
  if not found then
    raise exception 'Esa cuenta no existe.' using errcode = 'P0002';
  end if;
  if v_perfil.rol = 'admin' then
    raise exception 'Las cuentas de administrador no se verifican desde la app.' using errcode = '42501';
  end if;

  if p_estado = 'verificado' and (
       v_perfil.rol is null
       or v_perfil.foto_path is null
       or char_length(btrim(v_perfil.nombre)) < 2
       or not v_perfil.mayor_de_edad
       or cardinality(v_perfil.idiomas) = 0
       or not exists (select 1 from public.datos_privados d where d.perfil_id = p_perfil)
       or (v_perfil.rol = 'companero' and (
             v_perfil.precio_hora_bs is null
             or v_perfil.horario is null
             or not exists (select 1 from public.perfil_actividades a where a.perfil_id = p_perfil)
          ))
     ) then
    raise exception 'El perfil está incompleto: no se puede verificar todavía.'
      using errcode = '23514';
  end if;

  if p_estado = 'verificado' and p_foto is distinct from v_perfil.foto_path then
    raise exception 'La foto cambió desde que la abriste. Recargá la página y mirala de nuevo.'
      using errcode = 'TG003';
  end if;

  update public.perfiles
     set estado_verificacion = p_estado,
         verificado_por = case when p_estado = 'pendiente' then null else (select auth.uid()) end,
         verificado_en  = case when p_estado = 'pendiente' then null else now() end
   where id = p_perfil;
end;
$$;

revoke all on function public.cambiar_verificacion(uuid, public.estado_verificacion, text) from public;
grant execute on function public.cambiar_verificacion(uuid, public.estado_verificacion, text) to authenticated;

-- El admin cambia el rol de alguien (solo entre cliente y compañero).
-- Si estaba verificado, vuelve a pendiente: hay que verificar de nuevo.
create function public.cambiar_rol(p_perfil uuid, p_rol public.rol)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede cambiar el rol.' using errcode = '42501';
  end if;
  if p_rol is null or p_rol = 'admin' then
    raise exception 'El rol tiene que ser cliente o compañero.' using errcode = '42501';
  end if;
  if p_perfil = (select auth.uid()) then
    raise exception 'No podés cambiar tu propio rol.' using errcode = '42501';
  end if;

  update public.perfiles
     set rol = p_rol,
         estado_verificacion = case when estado_verificacion = 'verificado' then 'pendiente' else estado_verificacion end,
         verificado_por = case when estado_verificacion = 'verificado' then null else verificado_por end,
         verificado_en  = case when estado_verificacion = 'verificado' then null else verificado_en end
   where id = p_perfil and rol is distinct from 'admin';
  if not found then
    raise exception 'Esa cuenta no existe o es de administrador.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.cambiar_rol(uuid, public.rol) from public;
grant execute on function public.cambiar_rol(uuid, public.rol) to authenticated;

-- ---------------------------------------------------------------
-- Fotos de rostro: almacenamiento privado, solo JPG.
-- Las sube el servidor (que antes borra la ubicación escondida), así
-- que los usuarios no tienen permiso para subir ni borrar.
-- Las ve quien puede ver el perfil, siempre con enlaces temporales.
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-perfil', 'fotos-perfil', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- ¿Puede ver la foto "carpeta/archivo.jpg"? La carpeta es el id del perfil.
create function public.puede_ver_foto(p_nombre text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_carpeta text := (storage.foldername(p_nombre))[1];
begin
  if v_carpeta is null
     or v_carpeta !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.puede_ver_perfil(v_carpeta::uuid);
end;
$$;

revoke all on function public.puede_ver_foto(text) from public;
grant execute on function public.puede_ver_foto(text) to authenticated;

create policy "fotos-perfil: las ve quien puede ver el perfil"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'fotos-perfil' and (select public.puede_ver_foto(name)));
