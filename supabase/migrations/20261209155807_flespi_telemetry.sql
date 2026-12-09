create table public.tracker_integrations (
  id uuid primary key default gen_random_uuid(),
  imei text not null unique check (imei ~ '^[0-9]{15}$'),
  manufacturer text not null check (char_length(btrim(manufacturer)) between 1 and 100),
  model text not null check (char_length(btrim(model)) between 1 and 100),
  gateway text not null default 'flespi' check (gateway = 'flespi'),
  protocol text not null check (protocol ~ '^[a-z0-9_-]{1,50}$'),
  flespi_device_id integer not null unique check (flespi_device_id > 0),
  channel_id integer not null check (channel_id > 0),
  host text not null check (host ~ '^[a-zA-Z0-9.-]{1,253}$'),
  port integer not null check (port between 1 and 65535)
);

create table public.tracker_assignments (
  integration_id uuid primary key references public.tracker_integrations(id) on delete cascade,
  tracker_id uuid unique references public.trackers(id) on delete set null,
  approved_at timestamptz not null default clock_timestamp()
);

create function private.stamp_tracker_assignment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.tracker_id is distinct from old.tracker_id then
    new.approved_at := clock_timestamp();
  end if;
  return new;
end;
$$;
create trigger stamp_tracker_assignment before insert or update on public.tracker_assignments
for each row execute function private.stamp_tracker_assignment();

create table public.tracker_communications (
  integration_id uuid primary key references public.tracker_integrations(id) on delete cascade,
  last_received_at timestamptz not null,
  fix_at timestamptz,
  fix_valid boolean,
  ignition_at timestamptz,
  ignition boolean
);

create table public.tracker_positions (
  integration_id uuid not null references public.tracker_integrations(id) on delete cascade,
  fingerprint bytea not null,
  gps_at timestamptz not null,
  received_at timestamptz not null,
  ingested_at timestamptz not null default clock_timestamp(),
  fix_valid boolean,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  speed_kmh double precision check (speed_kmh >= 0),
  direction_deg double precision check (direction_deg between 0 and 360),
  altitude_m double precision,
  satellites integer check (satellites >= 0),
  ignition boolean,
  movement boolean,
  motion_alarm boolean,
  battery_pct double precision check (battery_pct between 0 and 100),
  battery_charging boolean,
  battery_v double precision check (battery_v >= 0),
  external_v double precision check (external_v >= 0),
  odometer_km double precision check (odometer_km >= 0),
  primary key (integration_id, fingerprint),
  check ((latitude is null) = (longitude is null)),
  check (latitude is null or fix_valid is true)
);
create index tracker_positions_history_idx on public.tracker_positions (integration_id, gps_at desc, fingerprint) where fix_valid is true;
create index tracker_positions_recent_idx on public.tracker_positions (gps_at desc, fingerprint) where fix_valid is true;

create table public.tracker_latest_positions (
  integration_id uuid primary key references public.tracker_integrations(id) on delete cascade,
  gps_at timestamptz not null,
  received_at timestamptz not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  speed_kmh double precision check (speed_kmh >= 0),
  direction_deg double precision check (direction_deg between 0 and 360),
  movement boolean
);

alter table public.tracker_integrations enable row level security;
alter table public.tracker_assignments enable row level security;
alter table public.tracker_communications enable row level security;
alter table public.tracker_positions enable row level security;
alter table public.tracker_latest_positions enable row level security;

revoke all on public.tracker_integrations, public.tracker_assignments, public.tracker_communications,
  public.tracker_positions, public.tracker_latest_positions from public, anon, authenticated;
grant select on public.tracker_integrations, public.tracker_assignments, public.tracker_communications,
  public.tracker_positions, public.tracker_latest_positions to authenticated;
grant insert (imei, manufacturer, model, protocol, flespi_device_id, channel_id, host, port)
  on public.tracker_integrations to authenticated;
grant insert (integration_id, tracker_id), update (tracker_id)
  on public.tracker_assignments to authenticated;
grant select on public.tracker_integrations to service_role;
grant select, insert on public.tracker_positions to service_role;
grant select, insert, update on public.tracker_communications, public.tracker_latest_positions to service_role;

create policy "Administrators read physical equipment" on public.tracker_integrations
  for select to authenticated using ((select public.is_viatrack_administrator()));
create policy "Administrators register physical equipment" on public.tracker_integrations
  for insert to authenticated with check ((select public.is_viatrack_administrator()));
create policy "Read approved assignments" on public.tracker_assignments for select to authenticated
  using ((select public.is_viatrack_administrator()) or exists (
    select 1 from public.trackers t where t.id = tracker_id and t.owner = (select auth.uid())
  ));
create policy "Administrators approve assignments" on public.tracker_assignments
  for insert to authenticated with check ((select public.is_viatrack_administrator()));
create policy "Administrators change assignments" on public.tracker_assignments
  for update to authenticated using ((select public.is_viatrack_administrator()))
  with check ((select public.is_viatrack_administrator()));
create function public.set_tracker_assignment(equipment_id uuid, vehicle_id uuid)
returns void language sql set search_path = '' as $$
  insert into public.tracker_assignments (integration_id, tracker_id)
  values (equipment_id, vehicle_id)
  on conflict (integration_id) do update set tracker_id = excluded.tracker_id;
$$;
revoke all on function public.set_tracker_assignment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.set_tracker_assignment(uuid, uuid) to authenticated;
create policy "Read equipment diagnostics" on public.tracker_communications for select to authenticated
  using ((select public.is_viatrack_administrator()) or exists (
    select 1 from public.tracker_assignments a
    where a.integration_id = tracker_communications.integration_id and a.tracker_id is not null
      and last_received_at >= a.approved_at
  ));
create policy "Read latest assigned position" on public.tracker_latest_positions for select to authenticated
  using (exists (
    select 1 from public.tracker_assignments a
    where a.integration_id = tracker_latest_positions.integration_id and a.tracker_id is not null
      and gps_at >= a.approved_at and received_at >= a.approved_at
  ));
create policy "Read assigned telemetry" on public.tracker_positions for select to authenticated
  using (exists (
    select 1 from public.tracker_assignments a
    where a.integration_id = tracker_positions.integration_id and a.tracker_id is not null
      and gps_at >= a.approved_at and received_at >= a.approved_at
  ));

create function private.viatrack_tracker_customers()
returns table (id uuid, label text) language sql stable security definer set search_path = '' as $$
  select u.id, coalesce(u.email::text, u.id::text)
  from auth.users u
  where (select public.is_viatrack_administrator())
    and exists (select 1 from public.trackers t where t.owner = u.id)
  order by 2;
$$;
revoke all on function private.viatrack_tracker_customers() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.viatrack_tracker_customers() to authenticated;
create function public.viatrack_tracker_customers()
returns table (id uuid, label text) language sql stable set search_path = '' as $$
  select * from private.viatrack_tracker_customers();
$$;
revoke all on function public.viatrack_tracker_customers() from public, anon, authenticated;
grant execute on function public.viatrack_tracker_customers() to authenticated;

create function public.ingest_flespi_telemetry(messages jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  msg public.tracker_positions;
  equipment uuid;
  payload jsonb;
  accepted int := 0;
  duplicate int := 0;
  unknown int := 0;
begin
  if jsonb_typeof(messages) is distinct from 'array' or jsonb_array_length(messages) > 200 then
    raise exception 'invalid batch';
  end if;
  -- Keep concurrent batches in the same device order.
  for payload in select value from jsonb_array_elements(messages) order by value->>'imei' loop
    select i.id into equipment from public.tracker_integrations i
    where i.imei = payload->>'imei' and i.flespi_device_id = (payload->>'device_id')::integer
      and i.channel_id = (payload->>'channel_id')::integer;
    if equipment is null then
      unknown := unknown + 1;
      continue;
    end if;
    perform pg_advisory_xact_lock(hashtextextended(equipment::text, 0));
    select * into msg from jsonb_populate_record(null::public.tracker_positions, payload);
    msg.integration_id := equipment;
    msg.fingerprint := sha256(convert_to((payload - 'received_at')::text, 'UTF8'));
    msg.ingested_at := clock_timestamp();

    insert into public.tracker_positions select msg.*
    on conflict (integration_id, fingerprint) do nothing;
    if not found then
      duplicate := duplicate + 1;
      continue;
    end if;

    insert into public.tracker_communications as c
      (integration_id, last_received_at, fix_at, fix_valid, ignition_at, ignition)
    values (equipment, msg.received_at,
      case when msg.fix_valid is not null then msg.gps_at end, msg.fix_valid,
      case when msg.ignition is not null then msg.gps_at end, msg.ignition)
    on conflict (integration_id) do update set
      last_received_at = greatest(c.last_received_at, excluded.last_received_at),
      fix_at = greatest(c.fix_at, excluded.fix_at),
      fix_valid = case when excluded.fix_at is not null and (c.fix_at is null or excluded.fix_at > c.fix_at)
        then excluded.fix_valid else c.fix_valid end,
      ignition_at = greatest(c.ignition_at, excluded.ignition_at),
      ignition = case when excluded.ignition_at is not null and (c.ignition_at is null or excluded.ignition_at > c.ignition_at)
        then excluded.ignition else c.ignition end
    where excluded.last_received_at > c.last_received_at
       or (excluded.fix_at is not null and (c.fix_at is null or excluded.fix_at > c.fix_at))
       or (excluded.ignition_at is not null and (c.ignition_at is null or excluded.ignition_at > c.ignition_at));

    if msg.fix_valid is true then
      insert into public.tracker_latest_positions as p
        (integration_id, gps_at, received_at, latitude, longitude, speed_kmh, direction_deg, movement)
      values (equipment, msg.gps_at, msg.received_at, msg.latitude, msg.longitude, msg.speed_kmh, msg.direction_deg, msg.movement)
      on conflict (integration_id) do update set
        gps_at = excluded.gps_at, received_at = excluded.received_at, latitude = excluded.latitude,
        longitude = excluded.longitude, speed_kmh = excluded.speed_kmh,
        direction_deg = excluded.direction_deg, movement = excluded.movement
      where excluded.gps_at > p.gps_at;
    end if;
    accepted := accepted + 1;
  end loop;
  return jsonb_build_object('accepted', accepted, 'duplicate', duplicate, 'unknown', unknown);
end;
$$;
revoke all on function public.ingest_flespi_telemetry(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_flespi_telemetry(jsonb) to service_role;

alter publication supabase_realtime add table public.tracker_assignments, public.tracker_communications,
  public.tracker_latest_positions;
