begin;

create table public.trackers (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  serial text not null check (serial ~ '^[a-zA-Z0-9._-]{3,50}$'),
  label text not null check (char_length(btrim(label)) between 1 and 64),
  plate text not null default '' check (char_length(plate) <= 12),
  created_at timestamptz not null default now()
);

create unique index trackers_owner_serial_key on public.trackers (owner, lower(serial));
alter table public.trackers enable row level security;
revoke all on public.trackers from anon, authenticated;
grant select on public.trackers to authenticated;
grant insert (serial, label, plate) on public.trackers to authenticated;

create policy "Read own trackers" on public.trackers for select to authenticated
  using ((select auth.uid()) = owner);
create policy "Create own trackers" on public.trackers for insert to authenticated
  with check ((select auth.uid()) = owner);

commit;
