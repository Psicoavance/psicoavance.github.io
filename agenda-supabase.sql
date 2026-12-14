-- Agenda compartida de PsicoAvance.
-- Pegar entero en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez.
--
-- Seguridad: la tabla no se puede leer ni escribir directo con la clave pública.
-- Solo se accede con las dos funciones de abajo, y hay que conocer el id del grupo
-- (16+ caracteres al azar, viaja en el link de invitación). Quien tiene el link ve y edita esa agenda.

create table if not exists public.agenda_eventos (
  id          text primary key check (length(id) between 8 and 40),
  grupo       text not null check (length(grupo) between 16 and 40),
  datos       jsonb not null check (pg_column_size(datos) < 4096),
  actualizado timestamptz not null,
  borrado     boolean not null default false,
  recibido    timestamptz not null default now()
);
create index if not exists agenda_eventos_grupo_recibido on public.agenda_eventos (grupo, recibido);

alter table public.agenda_eventos enable row level security;
revoke all on public.agenda_eventos from anon, authenticated;

-- Sube eventos de un grupo. Gana la versión con "actualizado" más nuevo.
create or replace function public.agenda_guardar(p_grupo text, p_eventos jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  if length(p_grupo) < 16 or length(p_grupo) > 40 then raise exception 'grupo inválido'; end if;
  if jsonb_typeof(p_eventos) <> 'array' or jsonb_array_length(p_eventos) > 200 then raise exception 'lote inválido'; end if;
  insert into agenda_eventos as a (id, grupo, datos, actualizado, borrado, recibido)
  select e->>'id', p_grupo, e, (e->>'actualizado')::timestamptz, coalesce((e->>'borrado')::boolean, false), now()
  from jsonb_array_elements(p_eventos) e
  on conflict (id) do update
    set datos = excluded.datos, actualizado = excluded.actualizado, borrado = excluded.borrado, recibido = now()
    where a.grupo = excluded.grupo and a.actualizado < excluded.actualizado;
  get diagnostics n = row_count;
  return n;
end $$;

-- Trae los eventos de un grupo que cambiaron desde "p_desde" (null = todos).
create or replace function public.agenda_traer(p_grupo text, p_desde timestamptz default null)
returns table (datos jsonb, recibido timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select a.datos, a.recibido from agenda_eventos a
  where length(p_grupo) >= 16 and a.grupo = p_grupo and a.recibido > coalesce(p_desde, '-infinity'::timestamptz)
  order by a.recibido
  limit 2000;
$$;

revoke all on function public.agenda_guardar(text, jsonb) from public;
revoke all on function public.agenda_traer(text, timestamptz) from public;
grant execute on function public.agenda_guardar(text, jsonb) to anon, authenticated;
grant execute on function public.agenda_traer(text, timestamptz) to anon, authenticated;
