-- Shared public storefront preferences. No private user information belongs here.
create table public.store_home_settings (
  id integer primary key default 1 check (id = 1),
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint home_config_shape check (
    jsonb_typeof(config) = 'object'
    and octet_length(config::text) <= 32768
    and (not (config ? 'sections') or jsonb_typeof(config->'sections') = 'array')
    and (not (config ? 'collections') or jsonb_typeof(config->'collections') = 'array')
  )
);
alter table public.store_home_settings enable row level security;
revoke all on public.store_home_settings from public, anon, authenticated;
grant select on public.store_home_settings to anon, authenticated;
grant update(config, updated_at) on public.store_home_settings to authenticated;
create policy home_settings_public_read on public.store_home_settings for select to anon, authenticated using (true);
create policy home_settings_admin_update on public.store_home_settings for update to authenticated
  using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
  with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
insert into public.store_home_settings(id) values(1);
