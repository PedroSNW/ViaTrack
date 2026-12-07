begin;
create schema if not exists private;
create table private.viatrack_administrator (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade
);
alter table private.viatrack_administrator enable row level security;
revoke all on table private.viatrack_administrator from public, anon, authenticated;

create function public.is_viatrack_administrator()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select user_id = (select auth.uid()) from private.viatrack_administrator where singleton), false);
$$;
revoke all on function public.is_viatrack_administrator() from public, anon, authenticated;
grant execute on function public.is_viatrack_administrator() to authenticated;

create policy "Administrator reads all trackers"
  on public.trackers for select to authenticated
  using ((select public.is_viatrack_administrator()));
commit;
