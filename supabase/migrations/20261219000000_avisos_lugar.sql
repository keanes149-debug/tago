-- El aviso "lugar por revisar" se marca como atendido SOLO cuando:
-- - el admin revisa el lugar (lo aprueba o lo rechaza), o
-- - el plan se cancela o vence.
-- Ya no se puede marcar a mano. Funciona sobre una base con datos y se
-- puede correr entera, de una sola vez, en el SQL Editor.

-- Se cierra solo, pase por donde pase el cambio del plan.
create function public.cerrar_aviso_lugar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.lugar_estado = 'pendiente' and new.lugar_estado <> 'pendiente')
     or (old.estado = 'solicitada' and new.estado <> 'solicitada') then
    update public.avisos_admin
       set atendido_en = now(),
           atendido_por = (select auth.uid()) -- el admin al revisar; nulo si venció solo
     where salida_id = new.id
       and tipo = 'lugar_por_revisar'
       and atendido_en is null;
  end if;
  return new;
end;
$$;

create trigger cerrar_aviso_lugar
  after update of lugar_estado, estado on public.salidas
  for each row execute function public.cerrar_aviso_lugar();

-- Marcar a mano: ya no sirve para los avisos de lugar.
create or replace function public.marcar_aviso_atendido(p_aviso uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede atender avisos.' using errcode = '42501';
  end if;
  if exists (select 1 from public.avisos_admin where id = p_aviso and tipo = 'lugar_por_revisar') then
    raise exception 'Este aviso se cierra solo cuando revisás el lugar (o si el plan se cancela o vence).'
      using errcode = '23514';
  end if;
  update public.avisos_admin
     set atendido_en = now(), atendido_por = (select auth.uid())
   where id = p_aviso and atendido_en is null;
end;
$$;

-- Los avisos de lugar que ya no tienen nada que revisar quedan atendidos.
update public.avisos_admin a
   set atendido_en = now()
  from public.salidas s
 where a.salida_id = s.id
   and a.tipo = 'lugar_por_revisar'
   and a.atendido_en is null
   and (s.lugar_estado <> 'pendiente' or s.estado <> 'solicitada');
