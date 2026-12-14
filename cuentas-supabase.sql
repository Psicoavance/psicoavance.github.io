-- Respaldo en la nube de cada alumno (avance, escenarios y agenda). Pegar en SQL Editor › Run.
-- Cada usuario solo puede leer y escribir su propia fila.
create table if not exists public.respaldos (
  usuario     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  datos       jsonb not null check (pg_column_size(datos) < 1000000),
  actualizado timestamptz not null default now()
);

alter table public.respaldos enable row level security;

drop policy if exists "ver mi respaldo" on public.respaldos;
drop policy if exists "crear mi respaldo" on public.respaldos;
drop policy if exists "cambiar mi respaldo" on public.respaldos;
drop policy if exists "borrar mi respaldo" on public.respaldos;
create policy "ver mi respaldo" on public.respaldos for select to authenticated using ((select auth.uid()) = usuario);
create policy "crear mi respaldo" on public.respaldos for insert to authenticated with check ((select auth.uid()) = usuario);
create policy "cambiar mi respaldo" on public.respaldos for update to authenticated using ((select auth.uid()) = usuario) with check ((select auth.uid()) = usuario);
create policy "borrar mi respaldo" on public.respaldos for delete to authenticated using ((select auth.uid()) = usuario);

revoke all on public.respaldos from anon;
grant select, insert, update, delete on public.respaldos to authenticated;
