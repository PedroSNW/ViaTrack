
create table public.viatrack_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or (
    char_length(display_name) between 2 and 80 and display_name = btrim(display_name)
  )),
  avatar_path text check (avatar_path is null or
    avatar_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}\.jpg$')),
  avatar_default boolean not null default false,
  check (avatar_path is null or not avatar_default)
);

create table public.viatrack_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value jsonb not null,
  primary key (user_id, key),
  check (case key
    when 'theme' then value in ('"auto"', '"light"', '"dark"')
    when 'text' then value in ('"normal"', '"large"', '"extra"')
    when 'density' then value in ('"comfortable"', '"compact"')
    when 'sidebar' then value in ('"expanded"', '"collapsed"')
    when 'start' then value in ('"overview"', '"vehicles"')
    else key in ('contrast','motion','links','simple','mapLabels') and jsonb_typeof(value) = 'boolean'
  end)
);

alter table public.viatrack_profiles enable row level security;
alter table public.viatrack_preferences enable row level security;
revoke all on public.viatrack_profiles, public.viatrack_preferences from public, anon, authenticated;
grant select, insert, update on public.viatrack_profiles, public.viatrack_preferences to authenticated;

create policy "Read own profile" on public.viatrack_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Create own profile" on public.viatrack_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Update own profile" on public.viatrack_profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "Read own preferences" on public.viatrack_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Create own preferences" on public.viatrack_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Update own preferences" on public.viatrack_preferences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars','avatars',false,1048576,array['image/jpeg']);

create policy "Read own avatars" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Upload own avatars" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and
    name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$'));
create policy "Replace own avatars" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and
    name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$'));
create policy "Remove unused own avatars" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and
    not exists (select 1 from public.viatrack_profiles
      where user_id = (select auth.uid()) and avatar_path = storage.objects.name));

