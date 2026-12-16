-- Límite de envíos del formulario de la landing.
-- Lo hace cumplir la base, así que vale aunque alguien escriba directo
-- a Supabase sin pasar por la página.
--
-- 1. Si ese celular ya está anotado con el mismo tipo, el envío se descarta
--    en silencio. Quien envía ve lo mismo que una persona nueva, así nadie
--    puede averiguar quién está en la lista.
-- 2. Máximo 30 registros por hora entre todos. Si se pasa, error 54000.
-- 3. La fecha la pone la base: nadie puede mandar una fecha vieja para
--    esquivar el límite.

create function public.limitar_interesados()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.creado_en := now();

  -- Que dos envíos del mismo celular no pasen a la vez.
  perform pg_advisory_xact_lock(hashtext('interesados:' || new.celular));

  if exists (
    select 1 from public.interesados
    where celular = new.celular and tipo = new.tipo
  ) then
    return null; -- ya estaba anotado: no se guarda de nuevo
  end if;

  if (
    select count(*) from public.interesados
    where creado_en > now() - interval '1 hour'
  ) >= 30 then
    raise exception 'Demasiados registros en este momento.'
      using errcode = '54000';
  end if;

  return new;
end;
$$;

create trigger limitar_interesados
  before insert on public.interesados
  for each row execute function public.limitar_interesados();
