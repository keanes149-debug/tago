-- Fase 2 (2 de 2): planes (salidas), respuestas de los compañeros y
-- elección del cliente.
--
-- Cómo funciona:
-- 1. Un cliente verificado publica un plan: actividad, lugar, inicio y fin.
--    Motel, hotel, alojamiento o depto se rechazan al instante.
--    Casa, residencial, departamento, airbnb, domicilio, cabaña, quinta,
--    hostal, habitación o condominio llegan marcados al admin para revisar.
--    Nada de teléfonos, enlaces ni redes en el lugar.
--    Máximo 3 planes abiertos por cliente, sin cruces de horario entre ellos.
-- 2. El admin aprueba o rechaza el lugar.
-- 3. Con el lugar aprobado, lo ven los compañeros verificados de esa
--    actividad (solo el plan y el nombre de pila del cliente, sin foto).
-- 4. Cada compañero acepta o rechaza, sin castigo.
-- 5. El cliente ve el perfil y la foto solo de quienes aceptaron, y elige.
--    La base revisa otra vez que el compañero siga verificado y libre.
-- 6. Cualquiera de los dos puede cancelar, sin castigo.
-- 7. Cuando el plan deja de estar abierto, solo lo ven el cliente, el
--    compañero elegido y el admin. Los perfiles se dejan de ver 24 horas
--    después de la hora de fin.
--
-- Todos los cambios de estado pasan por UNA función (_cambiar_estado_salida)
-- que rechaza los saltos no permitidos. Los usuarios no pueden escribir en
-- estas tablas directamente: solo con las funciones de abajo.

create type public.estado_salida as enum ('solicitada', 'aceptada', 'rechazada', 'cancelada');
create type public.estado_lugar as enum ('pendiente', 'aprobado', 'rechazado');
create type public.respuesta_companero as enum ('aceptada', 'rechazada', 'retirada');

-- ---------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------
create table public.salidas (
  id                  uuid primary key default gen_random_uuid(),
  cliente_id          uuid not null references public.perfiles (id) on delete cascade,
  -- Lo único que el compañero ve del cliente antes de que lo elijan.
  cliente_nombre_pila text not null,
  actividad           text not null references public.actividades (slug),
  lugar               text not null check (char_length(btrim(lugar)) between 3 and 120),
  lugar_detalle       text check (lugar_detalle is null or char_length(lugar_detalle) <= 200),
  lugar_estado        public.estado_lugar not null default 'pendiente',
  -- Palabra que hizo marcar el lugar para revisión ("casa", "quinta", ...).
  lugar_marcado       text,
  lugar_revisado_por  uuid references public.perfiles (id) on delete set null,
  lugar_revisado_en   timestamptz,
  inicio              timestamptz not null,
  fin                 timestamptz not null,
  estado              public.estado_salida not null default 'solicitada',
  companero_id        uuid references public.perfiles (id) on delete set null,
  -- Precio del compañero elegido y monto acordado. La app no cobra nada.
  precio_hora_bs      integer,
  monto_bs            integer,
  creada_en           timestamptz not null default now(),
  actualizada_en      timestamptz not null default now(),
  constraint salidas_horas check (fin > inicio)
);

create index salidas_cliente_idx on public.salidas (cliente_id, inicio desc);
create index salidas_companero_idx on public.salidas (companero_id, inicio desc);
create index salidas_abiertas_idx on public.salidas (actividad, inicio) where estado = 'solicitada';

create table public.respuestas_salida (
  salida_id      uuid not null references public.salidas (id) on delete cascade,
  companero_id   uuid not null references public.perfiles (id) on delete cascade,
  respuesta      public.respuesta_companero not null,
  -- Precio del compañero en el momento de aceptar.
  precio_hora_bs integer not null,
  respondida_en  timestamptz not null default now(),
  primary key (salida_id, companero_id)
);

create index respuestas_companero_idx on public.respuestas_salida (companero_id);

-- Por qué se canceló un plan. Solo lo ve el admin: la otra persona
-- ve "plan cancelado", sin el motivo.
create table public.cancelaciones (
  salida_id     uuid primary key references public.salidas (id) on delete cascade,
  motivo        text not null check (motivo in ('cliente', 'companero', 'admin', 'vencido', 'cuenta')),
  cancelada_por uuid references public.perfiles (id) on delete set null,
  cancelada_en  timestamptz not null default now()
);

alter table public.avisos_admin
  add constraint avisos_admin_salida_fk
  foreign key (salida_id) references public.salidas (id) on delete cascade;

alter table public.salidas enable row level security;
alter table public.respuestas_salida enable row level security;
alter table public.cancelaciones enable row level security;

-- Solo lectura. Todo cambio pasa por las funciones de abajo.
revoke all on public.salidas from anon, authenticated;
revoke all on public.respuestas_salida from anon, authenticated;
revoke all on public.cancelaciones from anon, authenticated;
grant select on public.salidas to authenticated;
grant select on public.respuestas_salida to authenticated;
grant select on public.cancelaciones to authenticated;

-- ---------------------------------------------------------------
-- Quién ve qué
-- ---------------------------------------------------------------

-- ¿Puede ver este plan? Nadie sin verificar (salvo el admin).
create function public.puede_ver_salida(p_salida uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_yo uuid := (select auth.uid());
  s public.salidas%rowtype;
begin
  if v_yo is null then return false; end if;
  if public.es_admin() then return true; end if;
  if not public.es_verificado() then return false; end if;

  select * into s from public.salidas where id = p_salida;
  if not found then return false; end if;

  -- El cliente y el compañero elegido lo ven siempre.
  if s.cliente_id = v_yo or s.companero_id = v_yo then return true; end if;

  -- Los demás compañeros, solo mientras está abierto ("solicitada").
  if s.estado <> 'solicitada' then return false; end if;

  return exists (
           select 1 from public.respuestas_salida r
           where r.salida_id = s.id and r.companero_id = v_yo
         )
      or (
           s.lugar_estado = 'aprobado'
           and s.inicio > now()
           and exists (select 1 from public.perfiles p where p.id = v_yo and p.rol = 'companero')
           and exists (
                 select 1 from public.perfil_actividades a
                 where a.perfil_id = v_yo and a.actividad = s.actividad
               )
         );
end;
$$;

revoke all on function public.puede_ver_salida(uuid) from public;
grant execute on function public.puede_ver_salida(uuid) to authenticated;

create policy "salidas: ver las que corresponde"
  on public.salidas for select
  to authenticated
  using ((select public.puede_ver_salida(id)));

-- El compañero ve sus respuestas. El cliente ve solo quiénes ACEPTARON.
create function public.puede_ver_respuesta(p_salida uuid, p_companero uuid, p_respuesta public.respuesta_companero)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    public.es_admin()
    or (public.es_verificado() and (
          p_companero = (select auth.uid())
          or (p_respuesta = 'aceptada' and exists (
                select 1 from public.salidas s
                where s.id = p_salida and s.cliente_id = (select auth.uid())
              ))
       ))
  );
$$;

revoke all on function public.puede_ver_respuesta(uuid, uuid, public.respuesta_companero) from public;
grant execute on function public.puede_ver_respuesta(uuid, uuid, public.respuesta_companero) to authenticated;

create policy "respuestas_salida: ver las que corresponde"
  on public.respuestas_salida for select
  to authenticated
  using ((select public.puede_ver_respuesta(salida_id, companero_id, respuesta)));

create policy "cancelaciones: solo admin"
  on public.cancelaciones for select
  to authenticated
  using ((select public.es_admin()));

-- ¿Puede ver a esta persona (nombre de pila, foto, intereses, idiomas)?
-- - el cliente ve a los compañeros que aceptaron su plan abierto, y al elegido;
-- - el compañero elegido ve al cliente (y si no le gusta, cancela sin castigo);
-- - eso se termina 24 horas después de la hora de fin del plan.
-- Nadie sin verificar ve a otras personas.
create or replace function public.puede_ver_perfil(p_perfil uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_yo uuid := (select auth.uid());
begin
  if v_yo is null then return false; end if;
  if p_perfil = v_yo or public.es_admin() then return true; end if;
  if not public.es_verificado() then return false; end if;

  return exists (
           select 1
           from public.salidas s
           join public.respuestas_salida r on r.salida_id = s.id
           where s.cliente_id = v_yo
             and r.companero_id = p_perfil
             and r.respuesta = 'aceptada'
             and s.estado = 'solicitada'
             and s.inicio > now()
         )
      or exists (
           select 1 from public.salidas s
           where s.estado = 'aceptada'
             and s.fin > now() - interval '24 hours'
             and ((s.cliente_id = v_yo and s.companero_id = p_perfil)
               or (s.companero_id = v_yo and s.cliente_id = p_perfil))
         );
end;
$$;

-- ---------------------------------------------------------------
-- Reglas de lugar y horario
-- ---------------------------------------------------------------

-- Devuelve 'prohibido', la palabra a revisar ('casa', 'quinta', ...) o null.
create function public.revisar_texto_lugar(p_texto text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := translate(lower(coalesce(p_texto, '')), 'áéíóúüñ', 'aeiouun');
  v_palabra text;
begin
  if v ~ '\m(motel|moteles|hotel|hoteles|alojamiento|alojamientos|depto|deptos)\M' then
    return 'prohibido';
  end if;
  v_palabra := substring(v from
    '\m(casa|casas|residencial|residenciales|departamento|departamentos|airbnb|domicilio|domicilios|cabana|cabanas|quinta|quintas|hostal|hostales|habitacion|habitaciones|condominio|condominios)\M');
  return v_palabra;
end;
$$;

-- Horario permitido (hora de Bolivia). Lanza un error con el motivo.
-- - Se publica con al menos 24 horas de anticipación.
-- - Empieza desde las 7:00.
-- - Dura entre 30 minutos y 8 horas.
-- - Termina a más tardar a las 2:00 del día siguiente.
create function public.validar_horario(p_inicio timestamptz, p_fin timestamptz)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_inicio_local timestamp := p_inicio at time zone 'America/La_Paz';
  v_fin_local    timestamp := p_fin at time zone 'America/La_Paz';
begin
  if p_inicio is null or p_fin is null then
    raise exception 'Falta la hora de inicio o de fin.' using errcode = '23514';
  end if;
  if p_inicio < now() + interval '24 hours' then
    raise exception 'El plan se publica con al menos 24 horas de anticipación.' using errcode = '23514';
  end if;
  if v_inicio_local::time < time '07:00' then
    raise exception 'El plan empieza desde las 7:00.' using errcode = '23514';
  end if;
  if p_fin - p_inicio < interval '30 minutes' then
    raise exception 'El plan dura al menos 30 minutos.' using errcode = '23514';
  end if;
  if p_fin - p_inicio > interval '8 hours' then
    raise exception 'El plan dura como máximo 8 horas.' using errcode = '23514';
  end if;
  if v_fin_local > (v_inicio_local::date + 1) + time '02:00' then
    raise exception 'El plan termina a más tardar a las 2:00.' using errcode = '23514';
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- La única función que cambia el estado de un plan.
-- Saltos permitidos:
--   solicitada -> aceptada | rechazada | cancelada
--   aceptada   -> cancelada
-- (La Fase 3 agrega en_camino, en_curso, terminada, en_casa y en_alerta.)
-- No la llama nadie desde la app: la usan las funciones de abajo.
-- ---------------------------------------------------------------
create function public._cambiar_estado_salida(
  p_salida uuid,
  p_nuevo public.estado_salida,
  p_motivo text default null,
  p_quien uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actual public.estado_salida;
begin
  select estado into v_actual from public.salidas where id = p_salida for update;
  if not found then
    raise exception 'Ese plan no existe.' using errcode = 'P0002';
  end if;

  if not (
       (v_actual = 'solicitada' and p_nuevo in ('aceptada', 'rechazada', 'cancelada'))
    or (v_actual = 'aceptada'   and p_nuevo = 'cancelada')
  ) then
    raise exception 'Cambio de estado no permitido: % -> %.', v_actual, p_nuevo
      using errcode = 'TG001';
  end if;

  update public.salidas
     set estado = p_nuevo, actualizada_en = now()
   where id = p_salida;

  if p_nuevo = 'cancelada' then
    insert into public.cancelaciones (salida_id, motivo, cancelada_por)
    values (p_salida, coalesce(p_motivo, 'admin'), p_quien);
  end if;
end;
$$;

revoke all on function public._cambiar_estado_salida(uuid, public.estado_salida, text, uuid) from public;
revoke all on function public._cambiar_estado_salida(uuid, public.estado_salida, text, uuid) from anon, authenticated;

-- ¿El compañero tiene otro plan aceptado que se cruza con este horario?
create function public._companero_ocupado(
  p_companero uuid,
  p_inicio timestamptz,
  p_fin timestamptz,
  p_excepto uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.salidas s
    where s.companero_id = p_companero
      and s.estado = 'aceptada'
      and s.id <> p_excepto
      and tstzrange(s.inicio, s.fin) && tstzrange(p_inicio, p_fin)
  );
$$;

revoke all on function public._companero_ocupado(uuid, timestamptz, timestamptz, uuid) from public;
revoke all on function public._companero_ocupado(uuid, timestamptz, timestamptz, uuid) from anon, authenticated;

-- ---------------------------------------------------------------
-- Acciones del cliente
-- ---------------------------------------------------------------
create function public.crear_salida(
  p_actividad text,
  p_lugar text,
  p_lugar_detalle text,
  p_inicio timestamptz,
  p_fin timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo uuid := (select auth.uid());
  v_perfil public.perfiles%rowtype;
  v_revision text;
  v_id uuid;
begin
  if not public.es_verificado() then
    raise exception 'Tu cuenta tiene que estar verificada para publicar planes.' using errcode = '42501';
  end if;
  -- Se bloquea el perfil del cliente: si manda dos pedidos a la vez, el
  -- segundo espera al primero y ve el plan que se acaba de crear.
  select * into v_perfil from public.perfiles where id = v_yo for update;
  if v_perfil.rol is distinct from 'cliente' then
    raise exception 'Solo los clientes publican planes.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.actividades where slug = p_actividad and activa) then
    raise exception 'Elegí una actividad de la lista.' using errcode = '23514';
  end if;

  perform public.validar_horario(p_inicio, p_fin);

  if public.tiene_datos_de_contacto(p_lugar) or public.tiene_datos_de_contacto(p_lugar_detalle) then
    raise exception 'El lugar no puede tener teléfonos, enlaces ni redes sociales.' using errcode = '23514';
  end if;

  if (select count(*) from public.salidas
       where cliente_id = v_yo and estado = 'solicitada' and inicio > now()) >= 3 then
    raise exception 'Podés tener hasta 3 planes abiertos a la vez.' using errcode = '23514';
  end if;

  if exists (
       select 1 from public.salidas
       where cliente_id = v_yo
         and (estado = 'aceptada' or (estado = 'solicitada' and inicio > now()))
         and tstzrange(inicio, fin) && tstzrange(p_inicio, p_fin)
     ) then
    raise exception 'Ya tenés otro plan que se cruza con ese horario.' using errcode = '23514';
  end if;

  v_revision := public.revisar_texto_lugar(coalesce(p_lugar, '') || ' ' || coalesce(p_lugar_detalle, ''));
  if v_revision = 'prohibido' then
    raise exception 'Ese lugar no está permitido. Solo lugares públicos: nada de hoteles, moteles, alojamientos ni deptos.'
      using errcode = '23514';
  end if;

  insert into public.salidas (
    cliente_id, cliente_nombre_pila, actividad, lugar, lugar_detalle,
    lugar_marcado, inicio, fin
  ) values (
    v_yo,
    split_part(btrim(v_perfil.nombre), ' ', 1),
    p_actividad,
    btrim(p_lugar),
    nullif(btrim(coalesce(p_lugar_detalle, '')), ''),
    v_revision,
    p_inicio,
    p_fin
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- El cliente elige a uno de los compañeros que aceptaron.
create function public.elegir_companero(p_salida uuid, p_companero uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo uuid := (select auth.uid());
  s public.salidas%rowtype;
  r public.respuestas_salida%rowtype;
  c public.perfiles%rowtype;
  v_horas numeric;
begin
  if not public.es_verificado() then
    raise exception 'Tu cuenta tiene que estar verificada.' using errcode = '42501';
  end if;

  select * into s from public.salidas where id = p_salida for update;
  if not found or s.cliente_id <> v_yo then
    raise exception 'Ese plan no es tuyo.' using errcode = '42501';
  end if;
  if s.estado <> 'solicitada' or s.lugar_estado <> 'aprobado' or s.inicio <= now() then
    raise exception 'Este plan ya no está abierto.' using errcode = 'TG002';
  end if;

  select * into r from public.respuestas_salida
   where salida_id = p_salida and companero_id = p_companero;
  if not found or r.respuesta <> 'aceptada' then
    raise exception 'Esa persona no aceptó este plan.' using errcode = 'TG002';
  end if;

  -- Revisar otra vez, justo ahora, que siga verificado y libre.
  select * into c from public.perfiles where id = p_companero for update;
  if c.estado_verificacion <> 'verificado' or c.rol is distinct from 'companero' then
    raise exception 'Esa persona ya no está disponible.' using errcode = 'TG002';
  end if;
  if public._companero_ocupado(p_companero, s.inicio, s.fin, s.id) then
    raise exception 'Esa persona ya tiene otro plan a esa hora.' using errcode = 'TG002';
  end if;

  perform public._cambiar_estado_salida(p_salida, 'aceptada');

  v_horas := extract(epoch from (s.fin - s.inicio)) / 3600.0;
  update public.salidas
     set companero_id = p_companero,
         precio_hora_bs = r.precio_hora_bs,
         monto_bs = round(r.precio_hora_bs * v_horas)::integer
   where id = p_salida;

  -- Se retiran sus otras aceptaciones que se cruzan con este horario.
  update public.respuestas_salida rr
     set respuesta = 'retirada', respondida_en = now()
    from public.salidas o
   where rr.salida_id = o.id
     and rr.companero_id = p_companero
     and rr.respuesta = 'aceptada'
     and o.id <> p_salida
     and o.estado = 'solicitada'
     and tstzrange(o.inicio, o.fin) && tstzrange(s.inicio, s.fin);

  -- El admin coordina por WhatsApp. Nadie ve el celular del otro.
  insert into public.avisos_admin (tipo, perfil_id, salida_id, detalle)
  values ('plan_aceptado', v_yo, p_salida, 'Coordinar por WhatsApp con cliente y compañero.');
end;
$$;

-- ---------------------------------------------------------------
-- Acciones del compañero
-- ---------------------------------------------------------------
create function public.responder_salida(p_salida uuid, p_respuesta public.respuesta_companero)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo uuid := (select auth.uid());
  s public.salidas%rowtype;
  v_perfil public.perfiles%rowtype;
  v_anterior public.respuesta_companero;
begin
  if not public.es_verificado() then
    raise exception 'Tu cuenta tiene que estar verificada.' using errcode = '42501';
  end if;
  select * into v_perfil from public.perfiles where id = v_yo;
  if v_perfil.rol is distinct from 'companero' then
    raise exception 'Solo los compañeros responden planes.' using errcode = '42501';
  end if;

  select * into s from public.salidas where id = p_salida for update;
  if not found
     or s.estado <> 'solicitada'
     or s.lugar_estado <> 'aprobado'
     or s.inicio <= now()
     or s.cliente_id = v_yo
     or not exists (
          select 1 from public.perfil_actividades a
          where a.perfil_id = v_yo and a.actividad = s.actividad
        ) then
    raise exception 'Este plan ya no está disponible.' using errcode = 'TG002';
  end if;

  select respuesta into v_anterior from public.respuestas_salida
   where salida_id = p_salida and companero_id = v_yo;

  if p_respuesta = 'retirada' and v_anterior is distinct from 'aceptada' then
    raise exception 'Solo podés retirar un plan que aceptaste.' using errcode = 'TG002';
  end if;
  if p_respuesta = 'aceptada' then
    if v_perfil.precio_hora_bs is null then
      raise exception 'Poné tu precio por hora en tu perfil.' using errcode = '23514';
    end if;
    if public._companero_ocupado(v_yo, s.inicio, s.fin, s.id) then
      raise exception 'Ya tenés otro plan a esa hora.' using errcode = 'TG002';
    end if;
  end if;

  insert into public.respuestas_salida (salida_id, companero_id, respuesta, precio_hora_bs)
  values (p_salida, v_yo, p_respuesta, coalesce(v_perfil.precio_hora_bs, 0))
  on conflict (salida_id, companero_id) do update
    set respuesta = excluded.respuesta,
        precio_hora_bs = excluded.precio_hora_bs,
        respondida_en = now();
end;
$$;

-- ---------------------------------------------------------------
-- Cancelar (cliente, compañero elegido o admin), sin castigo.
-- ---------------------------------------------------------------
create function public.cancelar_salida(p_salida uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo uuid := (select auth.uid());
  s public.salidas%rowtype;
  v_motivo text;
begin
  select * into s from public.salidas where id = p_salida;
  if not found then
    raise exception 'Ese plan no existe.' using errcode = 'P0002';
  end if;

  if public.es_admin() then
    v_motivo := 'admin';
  elsif s.cliente_id = v_yo then
    v_motivo := 'cliente';
  elsif s.companero_id = v_yo and s.estado = 'aceptada' then
    v_motivo := 'companero';
  else
    raise exception 'No podés cancelar este plan.' using errcode = '42501';
  end if;

  perform public._cambiar_estado_salida(p_salida, 'cancelada', v_motivo, v_yo);
end;
$$;

-- ---------------------------------------------------------------
-- Acciones del admin
-- ---------------------------------------------------------------
create function public.revisar_lugar(p_salida uuid, p_aprobado boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.salidas%rowtype;
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador aprueba lugares.' using errcode = '42501';
  end if;
  select * into s from public.salidas where id = p_salida for update;
  if not found or s.estado <> 'solicitada' or s.lugar_estado <> 'pendiente' then
    raise exception 'Este lugar ya fue revisado o el plan ya no está abierto.' using errcode = 'TG002';
  end if;

  update public.salidas
     set lugar_estado = case when p_aprobado then 'aprobado'::public.estado_lugar else 'rechazado' end,
         lugar_revisado_por = (select auth.uid()),
         lugar_revisado_en = now()
   where id = p_salida;

  if not p_aprobado then
    perform public._cambiar_estado_salida(p_salida, 'rechazada');
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- Automáticas
-- ---------------------------------------------------------------

-- Planes que llegaron a su hora sin compañero elegido: "cancelada",
-- motivo "vencido". Se puede llamar cuantas veces se quiera.
create function public.vencer_salidas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_cantidad integer := 0;
begin
  for v_id in
    select id from public.salidas
    where estado = 'solicitada' and inicio <= now()
    for update skip locked
  loop
    perform public._cambiar_estado_salida(v_id, 'cancelada', 'vencido');
    v_cantidad := v_cantidad + 1;
  end loop;
  return v_cantidad;
end;
$$;

-- Si una cuenta deja de estar verificada (suspendida, pendiente o
-- rechazada): se cancelan sus planes futuros y se retiran sus aceptaciones.
create function public.cancelar_planes_de_cuenta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if old.estado_verificacion = 'verificado' and new.estado_verificacion <> 'verificado' then
    for v_id in
      select id from public.salidas
      where inicio > now()
        and ((cliente_id = new.id and estado in ('solicitada', 'aceptada'))
          or (companero_id = new.id and estado = 'aceptada'))
      for update
    loop
      perform public._cambiar_estado_salida(v_id, 'cancelada', 'cuenta');
    end loop;

    update public.respuestas_salida r
       set respuesta = 'retirada', respondida_en = now()
      from public.salidas s
     where r.salida_id = s.id
       and r.companero_id = new.id
       and r.respuesta = 'aceptada'
       and s.estado = 'solicitada';
  end if;
  return new;
end;
$$;

-- Corre en todo cambio (no solo "update of estado_verificacion"): el estado
-- también cambia solo cuando alguien verificado cambia su foto o nombre.
create trigger cancelar_planes_de_cuenta
  after update on public.perfiles
  for each row execute function public.cancelar_planes_de_cuenta();

-- ---------------------------------------------------------------
-- Permisos de las funciones
-- ---------------------------------------------------------------
revoke all on function public.crear_salida(text, text, text, timestamptz, timestamptz) from public;
revoke all on function public.elegir_companero(uuid, uuid) from public;
revoke all on function public.responder_salida(uuid, public.respuesta_companero) from public;
revoke all on function public.cancelar_salida(uuid) from public;
revoke all on function public.revisar_lugar(uuid, boolean) from public;
revoke all on function public.vencer_salidas() from public;
revoke all on function public.validar_horario(timestamptz, timestamptz) from public;

grant execute on function public.crear_salida(text, text, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.elegir_companero(uuid, uuid) to authenticated;
grant execute on function public.responder_salida(uuid, public.respuesta_companero) to authenticated;
grant execute on function public.cancelar_salida(uuid) to authenticated;
grant execute on function public.revisar_lugar(uuid, boolean) to authenticated;
-- Cualquiera con sesión puede "pasar la escoba": solo cancela planes vencidos.
grant execute on function public.vencer_salidas() to authenticated;
grant execute on function public.validar_horario(timestamptz, timestamptz) to authenticated;
grant execute on function public.revisar_texto_lugar(text) to authenticated;

-- ---------------------------------------------------------------
-- Vencer planes cada minuto, en el servidor (pg_cron de Supabase).
-- Si pg_cron no está disponible, la app igual llama a vencer_salidas()
-- antes de mostrar planes.
-- ---------------------------------------------------------------
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron no está disponible: los planes vencidos se cancelan desde la app.';
  end;

  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('tago-vencer-salidas', '* * * * *', 'select public.vencer_salidas()');
  end if;
end;
$$;
