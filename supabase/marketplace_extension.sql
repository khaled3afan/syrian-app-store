-- Marketplace extension for the existing Syrian App Store schema.
-- Apply after schema.sql. This is additive and preserves existing records.

alter table public.developers
  add column if not exists full_name text,
  add column if not exists phone text,
  add column if not exists whatsapp text;
alter table public.developers alter column organization_name drop not null;

alter table public.apps
  add column if not exists listing_source text not null default 'admin',
  add column if not exists original_developer_name text;
do $$ begin
  alter table public.apps add constraint apps_listing_source_check check (listing_source in ('admin','developer'));
exception when duplicate_object then null; end $$;

create table if not exists public.app_platforms (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  platform text not null check (platform in ('android','ios','web')),
  store_url text,
  website_url text,
  created_at timestamptz not null default now(),
  unique(app_id,platform)
);

create table if not exists public.app_download_sources (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  platform text not null check (platform in ('android','ios','web')),
  source_type text not null check (source_type in ('external_file','hosted_file')),
  label text,
  external_url text,
  storage_path text,
  version_name text,
  release_notes text,
  status text not null default 'pending' check (status in ('pending','published','rejected','archived')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  constraint app_download_sources_location_check check (
    (source_type='external_file' and external_url is not null and storage_path is null)
    or (source_type='hosted_file' and storage_path is not null and external_url is null)
  )
);

create table if not exists public.app_change_requests (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  developer_id uuid not null references public.developers(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id) on delete restrict,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.app_transfer_requests (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  developer_id uuid not null references public.developers(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  message text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create unique index if not exists app_transfer_one_pending_idx on public.app_transfer_requests(app_id) where status='pending';

create table if not exists public.app_download_events (
  id bigint generated always as identity primary key,
  app_id uuid not null references public.apps(id) on delete cascade,
  platform text not null check (platform in ('android','ios','web')),
  source_id uuid references public.app_download_sources(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.promoted_apps (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  placement text not null check (placement in ('trending','promoted')),
  sort_order integer not null default 0,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(app_id,placement),
  check (ends_at is null or ends_at > starts_at)
);

create index if not exists app_platforms_app_idx on public.app_platforms(app_id,platform);
create index if not exists app_download_sources_app_idx on public.app_download_sources(app_id,status,created_at desc);
create index if not exists app_change_requests_status_idx on public.app_change_requests(status,created_at);
create index if not exists app_transfer_requests_status_idx on public.app_transfer_requests(status,created_at);
create index if not exists app_download_events_app_idx on public.app_download_events(app_id,created_at desc);
create index if not exists promoted_apps_placement_idx on public.promoted_apps(placement,is_active,sort_order);

alter table public.app_platforms enable row level security;
alter table public.app_download_sources enable row level security;
alter table public.app_change_requests enable row level security;
alter table public.app_transfer_requests enable row level security;
alter table public.app_download_events enable row level security;
alter table public.promoted_apps enable row level security;

drop policy if exists app_platforms_public_read on public.app_platforms;
create policy app_platforms_public_read on public.app_platforms for select to anon,authenticated
using (
  exists(select 1 from public.apps a where a.id=app_id and a.status='published')
  or exists(select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()))
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')
);
drop policy if exists app_platforms_owner_insert on public.app_platforms;
create policy app_platforms_owner_insert on public.app_platforms for insert to authenticated
with check (exists(
  select 1 from public.apps a join public.developers d on d.id=a.developer_id
  where a.id=app_id and a.submitted_by=(select auth.uid()) and a.status='pending'
    and d.user_id=(select auth.uid()) and d.status='approved'
));
drop policy if exists app_platforms_owner_update on public.app_platforms;
create policy app_platforms_owner_update on public.app_platforms for update to authenticated
using (exists(select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()) and a.status='pending'))
with check (exists(select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()) and a.status='pending'));
drop policy if exists app_platforms_owner_delete on public.app_platforms;
create policy app_platforms_owner_delete on public.app_platforms for delete to authenticated
using (exists(select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()) and a.status='pending'));
drop policy if exists app_platforms_admin_manage on public.app_platforms;
create policy app_platforms_admin_manage on public.app_platforms for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

drop policy if exists app_download_sources_read on public.app_download_sources;
create policy app_download_sources_read on public.app_download_sources for select to anon,authenticated
using (
  (status='published' and exists(select 1 from public.apps a where a.id=app_id and a.status='published'))
  or exists(select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()))
  or exists(select 1 from public.developers d join public.apps a on a.developer_id=d.id where a.id=app_id and d.user_id=(select auth.uid()))
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')
);
drop policy if exists app_download_sources_owner_insert on public.app_download_sources;
create policy app_download_sources_owner_insert on public.app_download_sources for insert to authenticated
with check (
  created_by=(select auth.uid()) and status='pending'
  and exists(select 1 from public.apps a join public.developers d on d.id=a.developer_id
    where a.id=app_id and a.submitted_by=(select auth.uid()) and d.user_id=(select auth.uid()) and d.status='approved')
  or (created_by=(select auth.uid()) and status='pending'
    and exists(select 1 from public.apps a join public.developers d on d.id=a.developer_id
      where a.id=app_id and a.status='published' and d.user_id=(select auth.uid()) and d.status='approved'))
);
drop policy if exists app_download_sources_admin_manage on public.app_download_sources;
create policy app_download_sources_admin_manage on public.app_download_sources for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

drop policy if exists app_change_requests_read on public.app_change_requests;
create policy app_change_requests_read on public.app_change_requests for select to authenticated
using (submitted_by=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists app_change_requests_insert on public.app_change_requests;
create policy app_change_requests_insert on public.app_change_requests for insert to authenticated
with check (
  submitted_by=(select auth.uid()) and status='pending'
  and exists(select 1 from public.developers d where d.id=developer_id and d.user_id=(select auth.uid()) and d.status='approved')
  and exists(select 1 from public.apps a where a.id=app_id and a.developer_id=developer_id and a.status='published')
);
drop policy if exists app_change_requests_admin_manage on public.app_change_requests;
create policy app_change_requests_admin_manage on public.app_change_requests for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

drop policy if exists app_transfer_requests_read on public.app_transfer_requests;
create policy app_transfer_requests_read on public.app_transfer_requests for select to authenticated
using (requested_by=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists app_transfer_requests_insert on public.app_transfer_requests;
create policy app_transfer_requests_insert on public.app_transfer_requests for insert to authenticated
with check (
  requested_by=(select auth.uid()) and status='pending'
  and exists(select 1 from public.developers d where d.id=developer_id and d.user_id=(select auth.uid()) and d.status='approved')
  and exists(select 1 from public.apps a where a.id=app_id and a.status='published' and a.listing_source='admin' and a.developer_id is null)
);
drop policy if exists app_transfer_requests_admin_manage on public.app_transfer_requests;
create policy app_transfer_requests_admin_manage on public.app_transfer_requests for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

drop policy if exists app_download_events_public_read on public.app_download_events;
create policy app_download_events_public_read on public.app_download_events for select to anon,authenticated using(true);
drop policy if exists app_download_events_public_insert on public.app_download_events;
create policy app_download_events_public_insert on public.app_download_events for insert to anon,authenticated
with check(exists(select 1 from public.apps a where a.id=app_id and a.status='published'));

drop policy if exists promoted_apps_public_read on public.promoted_apps;
create policy promoted_apps_public_read on public.promoted_apps for select to anon,authenticated
using(is_active=true and starts_at<=now() and (ends_at is null or ends_at>now())
  and exists(select 1 from public.apps a where a.id=app_id and a.status='published'));
drop policy if exists promoted_apps_admin_manage on public.promoted_apps;
create policy promoted_apps_admin_manage on public.promoted_apps for all to authenticated
using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

grant select on public.app_platforms,public.app_download_sources,public.promoted_apps,public.app_download_events to anon,authenticated;
grant insert,update,delete on public.app_platforms to authenticated;
grant select,insert,update,delete on public.app_download_sources to authenticated;
grant select,insert,update,delete on public.app_change_requests,public.app_transfer_requests to authenticated;
grant insert on public.app_download_events to anon,authenticated;
grant select,insert,update,delete on public.promoted_apps to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('app-files','app-files',false,209715200,array['application/vnd.android.package-archive','application/octet-stream'])
on conflict(id) do update set public=false,file_size_limit=209715200,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists app_files_published_read on storage.objects;
create policy app_files_published_read on storage.objects for select to anon,authenticated
using (
  bucket_id='app-files' and (
    exists(select 1 from public.app_download_sources s join public.apps a on a.id=s.app_id
      where s.storage_path=storage.objects.name and s.status='published' and a.status='published')
    or ((select auth.uid()) is not null and (storage.foldername(name))[1]=(select auth.uid())::text)
    or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')
  )
);
drop policy if exists app_files_upload_own_folder on storage.objects;
create policy app_files_upload_own_folder on storage.objects for insert to authenticated
with check (
  bucket_id='app-files' and (storage.foldername(name))[1]=(select auth.uid())::text
  and storage.extension(name)='apk'
  and (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')
    or exists(select 1 from public.developers d where d.user_id=(select auth.uid()) and d.status='approved'))
);
drop policy if exists app_files_update_own_folder on storage.objects;
create policy app_files_update_own_folder on storage.objects for update to authenticated
using(bucket_id='app-files' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check(bucket_id='app-files' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists app_files_delete_own_folder on storage.objects;
create policy app_files_delete_own_folder on storage.objects for delete to authenticated
using(bucket_id='app-files' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Preserve legacy Google Play links in the new per-platform structure.
insert into public.app_platforms(app_id,platform,store_url,website_url)
select a.id,'android',v.external_url,a.website_url
from public.apps a
join lateral (
  select external_url from public.app_versions
  where app_id=a.id and status='published' and source_type='official_url'
  order by created_at desc limit 1
) v on true
on conflict(app_id,platform) do update set store_url=excluded.store_url,website_url=excluded.website_url;

-- Existing listings were added by the store administrator. Keep the original
-- developer as informational text only; it is not a clickable developer profile.
update public.apps set original_developer_name = case slug
  when 'civil-affairs-syria' then 'MOFA SY'
  when 'syria-cash' then 'إرتقاء سوفت'
  when 'bayan-ai' then 'سيريتل / aixplain'
  when 'dealio-syria' then 'INNOVEEV MENA - FZCO'
  else original_developer_name end
where slug in ('civil-affairs-syria','syria-cash','bayan-ai','dealio-syria');

-- Developers must use reviewed change requests for edits to already-published apps.
drop policy if exists apps_submitter_update_pending on public.apps;

-- Cover the foreign keys used by RLS joins and admin review queues.
create index if not exists apps_developer_id_idx on public.apps(developer_id);
create index if not exists apps_submitted_by_idx on public.apps(submitted_by);
create index if not exists app_download_sources_created_by_idx on public.app_download_sources(created_by);
create index if not exists app_change_requests_app_id_idx on public.app_change_requests(app_id);
create index if not exists app_change_requests_developer_id_idx on public.app_change_requests(developer_id);
create index if not exists app_change_requests_submitted_by_idx on public.app_change_requests(submitted_by);
create index if not exists app_transfer_requests_developer_id_idx on public.app_transfer_requests(developer_id);
create index if not exists app_transfer_requests_requested_by_idx on public.app_transfer_requests(requested_by);
create index if not exists app_download_events_source_id_idx on public.app_download_events(source_id);
create index if not exists app_reports_app_id_idx on public.app_reports(app_id);
create index if not exists app_reports_reporter_id_idx on public.app_reports(reporter_id);
create index if not exists app_versions_created_by_idx on public.app_versions(created_by);
create index if not exists favorites_app_id_idx on public.favorites(app_id);

-- Developers may submit only their own listings; the source label cannot be forged.
drop policy if exists apps_submitter_insert on public.apps;
create policy apps_submitter_insert on public.apps for insert to authenticated
with check (
  submitted_by=(select auth.uid()) and status='pending' and listing_source='developer'
  and developer_id is not null
  and exists(select 1 from public.developers d where d.id=developer_id and d.user_id=(select auth.uid()) and d.status='approved')
);

-- Allow a verified developer to submit reviewed edits for their own pending,
-- rejected, or published listings. The app itself remains read-only to them.
drop policy if exists app_change_requests_insert on public.app_change_requests;
create policy app_change_requests_insert on public.app_change_requests for insert to authenticated
with check (
  submitted_by=(select auth.uid()) and status='pending'
  and exists(select 1 from public.developers d where d.id=app_change_requests.developer_id and d.user_id=(select auth.uid()) and d.status='approved')
  and exists(select 1 from public.apps a where a.id=app_change_requests.app_id and a.developer_id=app_change_requests.developer_id and a.status in ('pending','rejected','published'))
);
