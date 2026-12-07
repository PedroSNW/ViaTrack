begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('viatrack-vehicle-photos', 'viatrack-vehicle-photos', false, 5242880, array['image/png']);

create policy "Read photos of accessible ViaTrack vehicles"
on storage.objects for select to authenticated
using (
  bucket_id = 'viatrack-vehicle-photos' and exists (
    select 1 from public.trackers t
    where t.id::text = (storage.foldername(name))[1]
      and name = t.id::text || '/vehicle.png'
      and (t.owner = (select auth.uid()) or (select public.is_viatrack_administrator()))
  )
);

create policy "Upload photos of accessible ViaTrack vehicles"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'viatrack-vehicle-photos' and exists (
    select 1 from public.trackers t
    where t.id::text = (storage.foldername(name))[1]
      and name = t.id::text || '/vehicle.png'
      and t.owner = (select auth.uid())
  )
);

create policy "Replace photos of accessible ViaTrack vehicles"
on storage.objects for update to authenticated
using (
  bucket_id = 'viatrack-vehicle-photos' and exists (
    select 1 from public.trackers t
    where t.id::text = (storage.foldername(name))[1]
      and name = t.id::text || '/vehicle.png'
      and t.owner = (select auth.uid())
  )
)
with check (
  bucket_id = 'viatrack-vehicle-photos' and exists (
    select 1 from public.trackers t
    where t.id::text = (storage.foldername(name))[1]
      and name = t.id::text || '/vehicle.png'
      and t.owner = (select auth.uid())
  )
);
commit;
