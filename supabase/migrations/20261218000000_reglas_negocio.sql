-- Mensaje 2: reglas nuevas del negocio.
--
-- Esta migración corre sobre una base que YA tiene cuentas y planes.
-- No borra columnas ni datos: deja de pedirlos y de usarlos.
-- Se puede correr entera, de una sola vez, en el SQL Editor de Supabase.
--
-- Qué cambia:
-- 1. Precio fijo: hasta 3 horas, Bs 130; cada hora extra (empezada), Bs 35.
--    El monto y la comisión se calculan y se guardan AL PUBLICAR el plan.
-- 2. Comisión configurable (hoy 0), guardada en cada plan.
-- 3. Se publica con 2 horas de anticipación (antes 24). Si el plan empieza
--    en menos de 12 horas, solo dentro del horario de atención (8:00 a
--    22:00). Una hora antes del inicio, un plan sin compañero elegido se
--    cancela solo ("vencido"). Con menos de una hora no se acepta ni se elige.
-- 4. Lugares ya aprobados por el admin.
-- 5. Vestimenta del evento (obligatoria) y otro detalle (opcional).
-- 6. Permisos: reglas, datos y ubicación (obligatorios) y avisos (opcional).
--    Sin los tres primeros no se verifica ni se publica, acepta o elige.
-- 7. Avisos nuevos al admin: lugar por revisar y plan acordado cancelado.

-- ---------------------------------------------------------------
-- 1, 2 y 3. Configuración: una sola fila. Se cambia desde el SQL Editor.
-- La app tiene una copia para mostrar (src/config/reglas.ts) y una prueba
-- revisa que las dos coincidan.
-- ---------------------------------------------------------------
create table public.configuracion (
  id                      boolean primary key default true check (id),
  tarifa_base_bs          integer not null check (tarifa_base_bs > 0),
  horas_incluidas         integer not null check (horas_incluidas > 0),
  hora_extra_bs           integer not null check (hora_extra_bs >= 0),
  comision_bs             integer not null check (comision_bs >= 0),
  atencion_desde          time not null,
  atencion_hasta          time not null,
  anticipacion_minima     interval not null,
  ventana_atencion        interval not null,
  cierre_antes_del_inicio interval not null,
  actualizada_en          timestamptz not null default now(),
  constraint configuracion_atencion check (atencion_desde < atencion_hasta)
);

insert into public.configuracion (
  tarifa_base_bs, horas_incluidas, hora_extra_bs, comision_bs,
  atencion_desde, atencion_hasta,
  anticipacion_minima, ventana_atencion, cierre_antes_del_inicio
) values (130, 3, 35, 0, '08:00', '22:00', '2 hours', '12 hours', '1 hour');

alter table public.configuracion enable row level security;
revoke all on public.configuracion from anon, authenticated;
grant select on public.configuracion to anon, authenticated;

-- Los precios y horarios son públicos. Nadie los cambia desde la app.
create policy "configuracion: lectura pública"
  on public.configuracion for select
  to anon, authenticated
  using (true);

-- Tarifa de un plan según cuánto dura. Una hora empezada se cobra entera.
create function public.calcular_tarifa(p_inicio timestamptz, p_fin timestamptz)
returns integer
language plpgsql
stable
set search_path = ''
as $$
declare
  c public.configuracion%rowtype;
  v_segundos numeric := extract(epoch from (p_fin - p_inicio));
  v_extra numeric;
begin
  select * into c from public.configuracion;
  v_extra := v_segundos - c.horas_incluidas * 3600;
  if v_extra <= 0 then
    return c.tarifa_base_bs;
  end if;
  return c.tarifa_base_bs + ceil(v_extra / 3600) * c.hora_extra_bs;
end;
$$;

-- ¿Ese momento está dentro del horario de atención? (8:00 sí, 22:00 ya no)
create function public.en_horario_atencion(p_momento timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (p_momento at time zone 'America/La_Paz')::time >= c.atencion_desde
     and (p_momento at time zone 'America/La_Paz')::time <  c.atencion_hasta
  from public.configuracion c;
$$;

-- ---------------------------------------------------------------
-- 6. Permisos (la fecha la pone la base)
-- ---------------------------------------------------------------
alter table public.perfiles
  add column acepto_reglas_en    timestamptz,
  add column acepto_datos_en     timestamptz,
  add column acepto_ubicacion_en timestamptz,
  add column acepto_avisos_en    timestamptz;

-- Estas columnas NO están en el permiso de "update" de cada usuario:
-- solo se cambian con esta función.
create function public.aceptar_permisos(
  p_reglas boolean,
  p_datos boolean,
  p_ubicacion boolean,
  p_avisos boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo uuid := (select auth.uid());
begin
  if v_yo is null then
    raise exception 'Tenés que entrar a tu cuenta.' using errcode = '42501';
  end if;
  update public.perfiles
     set acepto_reglas_en    = case when p_reglas    then coalesce(acepto_reglas_en, now())    else acepto_reglas_en end,
         acepto_datos_en     = case when p_datos     then coalesce(acepto_datos_en, now())     else acepto_datos_en end,
         acepto_ubicacion_en = case when p_ubicacion then coalesce(acepto_ubicacion_en, now()) else acepto_ubicacion_en end,
         -- Los avisos son opcionales: se pueden prender y apagar.
         acepto_avisos_en    = case when p_avisos    then coalesce(acepto_avisos_en, now())    else null end
   where id = v_yo;
end;
$$;

-- ¿Aceptó los tres permisos obligatorios?
create function public.tiene_permisos(p_perfil uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles
    where id = p_perfil
      and acepto_reglas_en is not null
      and acepto_datos_en is not null
      and acepto_ubicacion_en is not null
  );
$$;

-- Para publicar, aceptar o elegir: verificado Y con los tres permisos.
-- Lanza el error que corresponde. (Al admin no le aplica: no usa estas acciones.)
create function public._exigir_habilitado()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.es_verificado() then
    raise exception 'Tu cuenta tiene que estar verificada.' using errcode = '42501';
  end if;
  if not public.es_admin() and not public.tiene_permisos((select auth.uid())) then
    raise exception 'Antes, aceptá las reglas, el uso de tus datos y compartir tu ubicación en Mi cuenta.'
      using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- 4. Lugares ya aprobados. Solo el admin los cambia. Empieza vacía.
-- ---------------------------------------------------------------
create table public.lugares_aprobados (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null check (char_length(btrim(nombre)) between 3 and 120),
  direccion      text check (direccion is null or char_length(direccion) <= 200),
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint lugares_sin_contacto check (
    not public.tiene_datos_de_contacto(nombre) and not public.tiene_datos_de_contacto(direccion)
  )
);

alter table public.lugares_aprobados enable row level security;
revoke all on public.lugares_aprobados from anon, authenticated;
grant select, insert, update (nombre, direccion, activo) on public.lugares_aprobados to authenticated;

create policy "lugares_aprobados: los activos los ven las cuentas verificadas"
  on public.lugares_aprobados for select
  to authenticated
  using ((activo and (select public.es_verificado())) or (select public.es_admin()));

create policy "lugares_aprobados: solo admin agrega"
  on public.lugares_aprobados for insert
  to authenticated
  with check ((select public.es_admin()));

create policy "lugares_aprobados: solo admin cambia"
  on public.lugares_aprobados for update
  to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

-- ---------------------------------------------------------------
-- 1, 2, 4 y 5. Columnas nuevas de los planes
-- ---------------------------------------------------------------
create type public.vestimenta_evento as enum ('casual', 'elegante_sport', 'formal', 'de_gala');

alter table public.salidas
  add column lugar_aprobado_id uuid references public.lugares_aprobados (id) on delete set null,
  add column vestimenta        public.vestimenta_evento,
  add column otro_detalle      text check (otro_detalle is null or char_length(otro_detalle) <= 240),
  -- Comisión del servicio al publicar (la paga el cliente; al compañero
  -- nunca se le descuenta). Los planes viejos quedan en 0.
  add column comision_bs       integer not null default 0 check (comision_bs >= 0),
  -- Para que el cliente vea "No conseguimos compañero esta vez." sin
  -- mostrar ningún otro motivo de cancelación.
  add column vencida           boolean not null default false;

-- Planes abiertos que todavía no tenían monto: se calcula con la tarifa.
-- Los planes ya acordados conservan su monto.
update public.salidas
   set monto_bs = public.calcular_tarifa(inicio, fin)
 where estado = 'solicitada' and monto_bs is null;

-- La respuesta del compañero ya no lleva precio.
alter table public.respuestas_salida alter column precio_hora_bs drop not null;

-- El formulario de la portada ya no pregunta presupuesto ni precio.
alter table public.interesados alter column monto_bs drop not null;

-- ---------------------------------------------------------------
-- 7. Avisos nuevos para el admin
-- ---------------------------------------------------------------
alter type public.tipo_aviso add value if not exists 'lugar_por_revisar';
alter type public.tipo_aviso add value if not exists 'plan_cancelado';

-- ---------------------------------------------------------------
-- La única función que cambia el estado de un plan (mismos saltos que
-- antes). Ahora además marca los vencidos y avisa al admin cuando se
-- cancela un plan que ya estaba acordado, venga de donde venga.
-- ---------------------------------------------------------------
create or replace function public._cambiar_estado_salida(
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
     set estado = p_nuevo,
         vencida = (p_nuevo = 'cancelada' and p_motivo = 'vencido'),
         actualizada_en = now()
   where id = p_salida;

  if p_nuevo = 'cancelada' then
    insert into public.cancelaciones (salida_id, motivo, cancelada_por)
    values (p_salida, coalesce(p_motivo, 'admin'), p_quien);
  end if;

  if v_actual = 'aceptada' and p_nuevo = 'cancelada' then
    insert into public.avisos_admin (tipo, perfil_id, salida_id, detalle)
    values ('plan_cancelado', p_quien, p_salida,
            'Se canceló un plan acordado (motivo: ' || coalesce(p_motivo, 'admin') || '). Avisá a la otra persona por WhatsApp.');
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- 3. Horario permitido. p_ahora es para poder probar los límites exactos;
-- desde la app siempre se usa la hora real del servidor.
-- ---------------------------------------------------------------
drop function public.crear_salida(text, text, text, timestamptz, timestamptz);
drop function public.validar_horario(timestamptz, timestamptz);

create function public.validar_horario(
  p_inicio timestamptz,
  p_fin timestamptz,
  p_ahora timestamptz default now()
)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  c public.configuracion%rowtype;
  v_inicio_local timestamp := p_inicio at time zone 'America/La_Paz';
  v_fin_local    timestamp := p_fin at time zone 'America/La_Paz';
begin
  select * into c from public.configuracion;
  if p_inicio is null or p_fin is null then
    raise exception 'Falta la hora de inicio o de fin.' using errcode = '23514';
  end if;
  if p_inicio < p_ahora + c.anticipacion_minima then
    raise exception 'El plan se publica con al menos 2 horas de anticipación.' using errcode = '23514';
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
  -- Si empieza pronto, tiene que haber alguien del equipo para revisarlo.
  if p_inicio < p_ahora + c.ventana_atencion and not public.en_horario_atencion(p_ahora) then
    raise exception 'Ahora no hay nadie del equipo. Atendemos de % a %.',
      to_char(c.atencion_desde, 'FMHH24:MI'), to_char(c.atencion_hasta, 'FMHH24:MI')
      using errcode = '23514';
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- Publicar un plan (cliente)
-- ---------------------------------------------------------------
create function public.crear_salida(
  p_actividad text,
  p_lugar_aprobado uuid,
  p_lugar text,
  p_lugar_detalle text,
  p_inicio timestamptz,
  p_fin timestamptz,
  p_vestimenta public.vestimenta_evento,
  p_otro_detalle text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_yo uuid := (select auth.uid());
  v_perfil public.perfiles%rowtype;
  v_aprobado public.lugares_aprobados%rowtype;
  c public.configuracion%rowtype;
  v_lugar text;
  v_detalle text;
  v_otro text := nullif(btrim(coalesce(p_otro_detalle, '')), '');
  v_revision text;
  v_revision_otro text;
  v_estado_lugar public.estado_lugar;
  v_id uuid;
begin
  perform public._exigir_habilitado();
  -- Se bloquea el perfil del cliente: si manda dos pedidos a la vez, el
  -- segundo espera al primero y ve el plan que se acaba de crear.
  select * into v_perfil from public.perfiles where id = v_yo for update;
  if v_perfil.rol is distinct from 'cliente' then
    raise exception 'Solo los clientes publican planes.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.actividades where slug = p_actividad and activa) then
    raise exception 'Elegí una actividad de la lista.' using errcode = '23514';
  end if;
  if p_vestimenta is null then
    raise exception 'Elegí la vestimenta del evento.' using errcode = '23514';
  end if;

  perform public.validar_horario(p_inicio, p_fin, now());

  select * into c from public.configuracion;

  if (select count(*) from public.salidas
       where cliente_id = v_yo and estado = 'solicitada'
         and inicio > now() + c.cierre_antes_del_inicio) >= 3 then
    raise exception 'Podés tener hasta 3 planes abiertos a la vez.' using errcode = '23514';
  end if;
  if exists (
       select 1 from public.salidas
       where cliente_id = v_yo
         and (estado = 'aceptada'
              or (estado = 'solicitada' and inicio > now() + c.cierre_antes_del_inicio))
         and tstzrange(inicio, fin) && tstzrange(p_inicio, p_fin)
     ) then
    raise exception 'Ya tenés otro plan que se cruza con ese horario.' using errcode = '23514';
  end if;

  -- Otro detalle: mismos filtros que el lugar.
  if v_otro is not null and char_length(v_otro) > 240 then
    raise exception 'El detalle puede tener hasta 240 letras.' using errcode = '23514';
  end if;
  if public.tiene_datos_de_contacto(v_otro) then
    raise exception 'El detalle no puede tener teléfonos, enlaces ni redes sociales.' using errcode = '23514';
  end if;
  v_revision_otro := public.revisar_texto_lugar(v_otro);
  if v_revision_otro = 'prohibido' then
    raise exception 'Solo lugares públicos: nada de hoteles, moteles, alojamientos ni deptos.' using errcode = '23514';
  end if;

  if p_lugar_aprobado is not null then
    -- Lugar de la lista: el nombre y la dirección los pone la base.
    select * into v_aprobado from public.lugares_aprobados where id = p_lugar_aprobado and activo;
    if not found then
      raise exception 'Ese lugar ya no está en la lista. Elegí otro.' using errcode = '23514';
    end if;
    v_lugar := v_aprobado.nombre;
    v_detalle := v_aprobado.direccion;
    v_revision := v_revision_otro; -- si el detalle dice "casa", "quinta"..., lo revisa el admin
  else
    -- Lugar escrito a mano: siempre lo revisa el admin (aunque se llame igual que uno de la lista).
    v_lugar := btrim(coalesce(p_lugar, ''));
    v_detalle := nullif(btrim(coalesce(p_lugar_detalle, '')), '');
    if char_length(v_lugar) < 3 or char_length(v_lugar) > 120 then
      raise exception 'Escribí el lugar.' using errcode = '23514';
    end if;
    if public.tiene_datos_de_contacto(v_lugar) or public.tiene_datos_de_contacto(v_detalle) then
      raise exception 'El lugar no puede tener teléfonos, enlaces ni redes sociales.' using errcode = '23514';
    end if;
    v_revision := public.revisar_texto_lugar(v_lugar || ' ' || coalesce(v_detalle, ''));
    if v_revision = 'prohibido' then
      raise exception 'Ese lugar no está permitido. Solo lugares públicos: nada de hoteles, moteles, alojamientos ni deptos.'
        using errcode = '23514';
    end if;
    v_revision := coalesce(v_revision, v_revision_otro);
  end if;

  v_estado_lugar := case
    when p_lugar_aprobado is not null and v_revision is null then 'aprobado'::public.estado_lugar
    else 'pendiente'::public.estado_lugar
  end;

  insert into public.salidas (
    cliente_id, cliente_nombre_pila, actividad, lugar, lugar_detalle, lugar_aprobado_id,
    lugar_estado, lugar_marcado, lugar_revisado_en, inicio, fin, vestimenta, otro_detalle,
    monto_bs, comision_bs
  ) values (
    v_yo,
    split_part(btrim(v_perfil.nombre), ' ', 1),
    p_actividad,
    v_lugar,
    v_detalle,
    p_lugar_aprobado,
    v_estado_lugar,
    v_revision,
    case when v_estado_lugar = 'aprobado' then now() end,
    p_inicio,
    p_fin,
    p_vestimenta,
    v_otro,
    -- Monto y comisión quedan fijos desde ahora hasta el final del plan.
    public.calcular_tarifa(p_inicio, p_fin),
    c.comision_bs
  )
  returning id into v_id;

  if v_estado_lugar = 'pendiente' then
    insert into public.avisos_admin (tipo, perfil_id, salida_id, detalle)
    values ('lugar_por_revisar', v_yo, v_id,
            'Revisá el lugar: "' || v_lugar || '"' || coalesce(' (dice "' || v_revision || '")', '') || '.');
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------
-- Aceptar o rechazar (compañero). Nada a menos de una hora.
-- ---------------------------------------------------------------
create or replace function public.responder_salida(p_salida uuid, p_respuesta public.respuesta_companero)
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
  v_cierre interval := (select cierre_antes_del_inicio from public.configuracion);
begin
  perform public._exigir_habilitado();
  select * into v_perfil from public.perfiles where id = v_yo;
  if v_perfil.rol is distinct from 'companero' then
    raise exception 'Solo los compañeros responden planes.' using errcode = '42501';
  end if;

  select * into s from public.salidas where id = p_salida for update;
  if not found
     or s.estado <> 'solicitada'
     or s.lugar_estado <> 'aprobado'
     or s.inicio <= now() + v_cierre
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
  if p_respuesta = 'aceptada' and public._companero_ocupado(v_yo, s.inicio, s.fin, s.id) then
    raise exception 'Ya tenés otro plan a esa hora.' using errcode = 'TG002';
  end if;

  insert into public.respuestas_salida (salida_id, companero_id, respuesta, precio_hora_bs)
  values (p_salida, v_yo, p_respuesta, null)
  on conflict (salida_id, companero_id) do update
    set respuesta = excluded.respuesta,
        precio_hora_bs = null,
        respondida_en = now();
end;
$$;

-- ---------------------------------------------------------------
-- Elegir compañero (cliente). El monto ya quedó fijo al publicar.
-- ---------------------------------------------------------------
create or replace function public.elegir_companero(p_salida uuid, p_companero uuid)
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
  v_cierre interval := (select cierre_antes_del_inicio from public.configuracion);
begin
  perform public._exigir_habilitado();

  select * into s from public.salidas where id = p_salida for update;
  if not found or s.cliente_id <> v_yo then
    raise exception 'Ese plan no es tuyo.' using errcode = '42501';
  end if;
  if s.estado <> 'solicitada' or s.lugar_estado <> 'aprobado' or s.inicio <= now() + v_cierre then
    raise exception 'Este plan ya no está abierto.' using errcode = 'TG002';
  end if;

  select * into r from public.respuestas_salida
   where salida_id = p_salida and companero_id = p_companero;
  if not found or r.respuesta <> 'aceptada' then
    raise exception 'Esa persona no aceptó este plan.' using errcode = 'TG002';
  end if;

  -- Revisar otra vez, justo ahora, que siga verificada, con permisos y libre.
  select * into c from public.perfiles where id = p_companero for update;
  if c.estado_verificacion <> 'verificado' or c.rol is distinct from 'companero'
     or not public.tiene_permisos(p_companero) then
    raise exception 'Esa persona ya no está disponible.' using errcode = 'TG002';
  end if;
  if public._companero_ocupado(p_companero, s.inicio, s.fin, s.id) then
    raise exception 'Esa persona ya tiene otro plan a esa hora.' using errcode = 'TG002';
  end if;

  perform public._cambiar_estado_salida(p_salida, 'aceptada');

  update public.salidas set companero_id = p_companero where id = p_salida;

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
-- Vencidos: una hora antes del inicio, sin compañero elegido.
-- ---------------------------------------------------------------
create or replace function public.vencer_salidas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_cantidad integer := 0;
  v_cierre interval := (select cierre_antes_del_inicio from public.configuracion);
begin
  for v_id in
    select id from public.salidas
    where estado = 'solicitada' and inicio <= now() + v_cierre
    for update skip locked
  loop
    perform public._cambiar_estado_salida(v_id, 'cancelada', 'vencido');
    v_cantidad := v_cantidad + 1;
  end loop;
  return v_cantidad;
end;
$$;

-- ---------------------------------------------------------------
-- Quién ve qué: un plan "abierto" ahora es hasta una hora antes del inicio.
-- (La regla de dejar de ver perfiles 24 horas después del fin queda igual.)
-- ---------------------------------------------------------------
create or replace function public.puede_ver_salida(p_salida uuid)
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
           and s.inicio > now() + (select cierre_antes_del_inicio from public.configuracion)
           and exists (select 1 from public.perfiles p where p.id = v_yo and p.rol = 'companero')
           and exists (
                 select 1 from public.perfil_actividades a
                 where a.perfil_id = v_yo and a.actividad = s.actividad
               )
         );
end;
$$;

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
             and s.inicio > now() + (select cierre_antes_del_inicio from public.configuracion)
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
-- Verificar: ya no pide precio; sí pide los tres permisos.
-- ---------------------------------------------------------------
create or replace function public.cambiar_verificacion(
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
             v_perfil.horario is null
             or not exists (select 1 from public.perfil_actividades a where a.perfil_id = p_perfil)
          ))
     ) then
    raise exception 'El perfil está incompleto: no se puede verificar todavía.'
      using errcode = '23514';
  end if;

  if p_estado = 'verificado' and not public.tiene_permisos(p_perfil) then
    raise exception 'Falta que acepte las reglas, el uso de sus datos y compartir su ubicación.'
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

-- ---------------------------------------------------------------
-- Permisos de las funciones
-- ---------------------------------------------------------------
revoke all on function public.calcular_tarifa(timestamptz, timestamptz) from public;
revoke all on function public.en_horario_atencion(timestamptz) from public;
revoke all on function public.aceptar_permisos(boolean, boolean, boolean, boolean) from public;
revoke all on function public.tiene_permisos(uuid) from public;
revoke all on function public._exigir_habilitado() from public;
revoke all on function public.validar_horario(timestamptz, timestamptz, timestamptz) from public;
revoke all on function public.crear_salida(text, uuid, text, text, timestamptz, timestamptz, public.vestimenta_evento, text) from public;

-- Internas: nadie las llama desde la app.
revoke all on function public.tiene_permisos(uuid) from anon, authenticated;
revoke all on function public._exigir_habilitado() from anon, authenticated;
revoke all on function public.validar_horario(timestamptz, timestamptz, timestamptz) from anon, authenticated;

grant execute on function public.calcular_tarifa(timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.en_horario_atencion(timestamptz) to anon, authenticated;
grant execute on function public.aceptar_permisos(boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.crear_salida(text, uuid, text, text, timestamptz, timestamptz, public.vestimenta_evento, text) to authenticated;
