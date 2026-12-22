-- Historical record exported from the Syrian App Store database on 2026-12-21.
-- NOT a standalone bootstrap script. The marketplace_extension.sql changes are
-- present live but are not represented in this migration history. Do not replay
-- this file against production. The separate hardening script is already applied.

-- Recorded migration: 20261218205238 initial_app_store_schema
-- متجر تطبيقات سوريا: initial MVP schema
-- Apply this only to a new, dedicated Supabase project.
create extension if not exists pgcrypto;

do $$ begin create type public.app_status as enum ('draft','pending','published','rejected','archived');
exception when duplicate_object then null; end $$;
do $$ begin create type public.developer_status as enum ('pending','approved','rejected','suspended');
exception when duplicate_object then null; end $$;
do $$ begin create type public.version_status as enum ('pending','published','rejected','archived');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id,full_name)
  values (new.id,coalesce(new.raw_user_meta_data ->> 'full_name',split_part(coalesce(new.email,''),'@',1)))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  slug text not null unique,
  icon text not null default '▦',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.developers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  organization_name text not null,
  website_url text,
  description text,
  status public.developer_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.apps (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  tagline text,
  description text not null,
  icon_url text,
  website_url text,
  privacy_policy_url text,
  category_id uuid references public.categories(id) on delete set null,
  developer_id uuid references public.developers(id) on delete set null,
  submitted_by uuid not null references public.profiles(id) on delete restrict,
  platform text not null default 'android' check (platform in ('android','ios','web','multi')),
  status public.app_status not null default 'pending',
  is_featured boolean not null default false,
  rejection_reason text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_versions (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  version_name text not null,
  release_notes text,
  min_android text,
  source_type text not null default 'official_url' check (source_type in ('official_url','external_apk','hosted_apk')),
  external_url text,
  storage_path text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  sha256 text,
  signature_sha256 text,
  status public.version_status not null default 'pending',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  constraint app_versions_source_check check (
    (source_type in ('official_url','external_apk') and external_url is not null)
    or (source_type = 'hosted_apk' and storage_path is not null)
  )
);

create table if not exists public.app_screenshots (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  image_url text not null,
  alt_text text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  app_id uuid not null references public.apps(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id,app_id)
);

create table if not exists public.app_reports (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  reporter_id uuid references public.profiles(id) on delete set null,
  reason text not null check (reason in ('fake','malware','broken_link','copyright','other')),
  details text,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists apps_listing_idx on public.apps(status,is_featured desc,created_at desc);
create index if not exists apps_category_idx on public.apps(category_id,status);
create index if not exists app_versions_app_idx on public.app_versions(app_id,created_at desc);
create index if not exists screenshots_app_idx on public.app_screenshots(app_id,sort_order);
create index if not exists reports_status_idx on public.app_reports(status,created_at desc);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists developers_set_updated_at on public.developers;
create trigger developers_set_updated_at before update on public.developers
for each row execute function public.set_updated_at();
drop trigger if exists apps_set_updated_at on public.apps;
create trigger apps_set_updated_at before update on public.apps
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.developers enable row level security;
alter table public.apps enable row level security;
alter table public.app_versions enable row level security;
alter table public.app_screenshots enable row level security;
alter table public.favorites enable row level security;
alter table public.app_reports enable row level security;

-- Profiles: role is never writable from the browser client.
drop policy if exists profile_select_own on public.profiles;
create policy profile_select_own on public.profiles for select to authenticated
using (id = (select auth.uid()));
revoke update on public.profiles from authenticated;
grant update(full_name,avatar_url) on public.profiles to authenticated;
drop policy if exists profile_update_own on public.profiles;
create policy profile_update_own on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Categories: public read, admin write.
drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories for select to anon,authenticated
using (is_active = true or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists categories_admin_manage on public.categories;
create policy categories_admin_manage on public.categories for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

-- Developer applications.
drop policy if exists developers_read_own_or_admin on public.developers;
create policy developers_read_own_or_admin on public.developers for select to authenticated
using (user_id=(select auth.uid()) or status='approved' or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists developers_public_approved_read on public.developers;
create policy developers_public_approved_read on public.developers for select to anon
using (status='approved');
drop policy if exists developers_apply_own on public.developers;
create policy developers_apply_own on public.developers for insert to authenticated
with check (user_id=(select auth.uid()) and status='pending');
drop policy if exists developers_update_own_pending on public.developers;
create policy developers_update_own_pending on public.developers for update to authenticated
using (user_id=(select auth.uid()) and status='pending')
with check (user_id=(select auth.uid()) and status='pending');
drop policy if exists developers_admin_manage on public.developers;
create policy developers_admin_manage on public.developers for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

-- Public catalog only exposes approved apps. Submitters see their own requests.
drop policy if exists apps_public_or_owner_read on public.apps;
create policy apps_public_or_owner_read on public.apps for select to anon,authenticated
using (status='published' or submitted_by=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists apps_submitter_insert on public.apps;
create policy apps_submitter_insert on public.apps for insert to authenticated
with check (submitted_by=(select auth.uid()) and status='pending' and exists(
  select 1 from public.developers d where d.id=developer_id and d.user_id=(select auth.uid()) and d.status='approved'
));
drop policy if exists apps_admin_insert on public.apps;
create policy apps_admin_insert on public.apps for insert to authenticated
with check (submitted_by=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists apps_submitter_update_pending on public.apps;
create policy apps_submitter_update_pending on public.apps for update to authenticated
using (submitted_by=(select auth.uid()) and status in ('pending','rejected'))
with check (submitted_by=(select auth.uid()) and status in ('pending','rejected'));
drop policy if exists apps_admin_manage on public.apps;
create policy apps_admin_manage on public.apps for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

-- Versions: published versions of published apps are public.
drop policy if exists versions_public_or_owner_read on public.app_versions;
create policy versions_public_or_owner_read on public.app_versions for select to anon,authenticated
using (
  (status='published' and exists(select 1 from public.apps a where a.id=app_id and a.status='published'))
  or exists(select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()))
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin')
);
drop policy if exists versions_owner_insert on public.app_versions;
create policy versions_owner_insert on public.app_versions for insert to authenticated
with check (created_by=(select auth.uid()) and exists(
  select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()) and a.status='pending'
));
drop policy if exists versions_admin_manage on public.app_versions;
create policy versions_admin_manage on public.app_versions for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

-- Screenshots: public read only for published apps.
drop policy if exists screenshots_public_or_owner_read on public.app_screenshots;
create policy screenshots_public_or_owner_read on public.app_screenshots for select to anon,authenticated
using (exists(select 1 from public.apps a where a.id=app_id and a.status='published')
  or exists(select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()))
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists screenshots_owner_insert on public.app_screenshots;
create policy screenshots_owner_insert on public.app_screenshots for insert to authenticated
with check (exists(select 1 from public.apps a where a.id=app_id and a.submitted_by=(select auth.uid()) and a.status='pending'));
drop policy if exists screenshots_admin_manage on public.app_screenshots;
create policy screenshots_admin_manage on public.app_screenshots for all to authenticated
using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

-- Favorites are private to their owner.
drop policy if exists favorites_read_own on public.favorites;
create policy favorites_read_own on public.favorites for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists favorites_insert_own on public.favorites;
create policy favorites_insert_own on public.favorites for insert to authenticated
with check(user_id=(select auth.uid()) and exists(select 1 from public.apps a where a.id=app_id and a.status='published'));
drop policy if exists favorites_delete_own on public.favorites;
create policy favorites_delete_own on public.favorites for delete to authenticated using(user_id=(select auth.uid()));

-- Signed-in users can report an approved listing; only admins can moderate reports.
drop policy if exists reports_insert_authenticated on public.app_reports;
create policy reports_insert_authenticated on public.app_reports for insert to authenticated
with check(reporter_id=(select auth.uid()) and exists(select 1 from public.apps a where a.id=app_id and a.status='published'));
drop policy if exists reports_read_own_or_admin on public.app_reports;
create policy reports_read_own_or_admin on public.app_reports for select to authenticated
using(reporter_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));
drop policy if exists reports_admin_update on public.app_reports;
create policy reports_admin_update on public.app_reports for update to authenticated
using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'))
with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='admin'));

grant select on public.categories,public.apps,public.app_versions,public.app_screenshots to anon,authenticated;
grant insert,update,delete on public.categories to authenticated;
grant select on public.developers to anon,authenticated;
grant select on public.profiles to authenticated;
grant select,insert,update,delete on public.favorites to authenticated;
grant select,insert,update on public.developers to authenticated;
grant select,insert,update on public.apps,public.app_versions,public.app_screenshots to authenticated;
grant select,insert,update on public.app_reports to authenticated;

insert into public.categories(name_ar,slug,icon,sort_order) values
('خدمات حكومية','government','🏛️',1),('مصارف ومحافظ','finance','💳',2),
('تسوق','shopping','🛍️',3),('توصيل ونقل','delivery','🚚',4),
('تعليم','education','🎓',5),('أخبار وإعلام','news','📰',6),
('اتصالات','communication','📱',7),('خدمات','services','🧰',8),
('أدوات','tools','⚙️',9),('ألعاب','games','🎮',10)
on conflict(slug) do nothing;



-- Recorded migration: 20261218205300 lock_down_profile_trigger_function
revoke all on function public.handle_new_user() from public, anon, authenticated;


-- Recorded migration: 20261218225036 add_multiple_app_categories

create table if not exists public.app_categories (
  app_id uuid not null references public.apps(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (app_id, category_id)
);

insert into public.app_categories (app_id, category_id)
select id, category_id
from public.apps
where category_id is not null
on conflict do nothing;

create index if not exists app_categories_category_id_idx
  on public.app_categories(category_id, app_id);

alter table public.app_categories enable row level security;

create policy "app_categories_public_read"
on public.app_categories
for select
to anon, authenticated
using (
  exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.status = 'published'
  )
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
  or exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
  )
);

create policy "app_categories_admin_manage"
on public.app_categories
for all
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
);



-- Recorded migration: 20261218225042 allow_developer_pending_app_categories

create policy "app_categories_owner_pending_insert"
on public.app_categories
for insert
to authenticated
with check (
  exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
      and a.status = 'pending'
  )
);

create policy "app_categories_owner_pending_update"
on public.app_categories
for update
to authenticated
using (
  exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
      and a.status = 'pending'
  )
)
with check (
  exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
      and a.status = 'pending'
  )
);

create policy "app_categories_owner_pending_delete"
on public.app_categories
for delete
to authenticated
using (
  exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
      and a.status = 'pending'
  )
);



-- Recorded migration: 20261218225837 consolidate_app_category_policies

drop policy if exists "app_categories_public_read" on public.app_categories;
drop policy if exists "app_categories_admin_manage" on public.app_categories;
drop policy if exists "app_categories_owner_pending_insert" on public.app_categories;
drop policy if exists "app_categories_owner_pending_update" on public.app_categories;
drop policy if exists "app_categories_owner_pending_delete" on public.app_categories;

create policy "app_categories_anon_read"
on public.app_categories
for select
to anon
using (
  exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.status = 'published'
  )
);

create policy "app_categories_authenticated_read"
on public.app_categories
for select
to authenticated
using (
  exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and (
        a.status = 'published'
        or a.submitted_by = (select auth.uid())
      )
  )
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
);

create policy "app_categories_authenticated_insert"
on public.app_categories
for insert
to authenticated
with check (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
  or exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
      and a.status = 'pending'
  )
);

create policy "app_categories_authenticated_update"
on public.app_categories
for update
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
  or exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
      and a.status = 'pending'
  )
)
with check (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
  or exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
      and a.status = 'pending'
  )
);

create policy "app_categories_authenticated_delete"
on public.app_categories
for delete
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
  or exists (
    select 1 from public.apps a
    where a.id = app_categories.app_id
      and a.submitted_by = (select auth.uid())
      and a.status = 'pending'
  )
);



-- Recorded migration: 20261218233744 add_admin_user_visibility_and_app_tags

create or replace function public.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

revoke all on function public.is_current_user_admin() from public;
grant execute on function public.is_current_user_admin() to authenticated;

drop policy if exists profiles_admin_read on public.profiles;
create policy profiles_admin_read
on public.profiles for select
to authenticated
using (public.is_current_user_admin());

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.app_tags (
  app_id uuid not null references public.apps(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (app_id, tag_id)
);

alter table public.tags enable row level security;
alter table public.app_tags enable row level security;

drop policy if exists tags_public_read on public.tags;
create policy tags_public_read on public.tags
for select to anon, authenticated
using (is_active = true or public.is_current_user_admin());

drop policy if exists tags_admin_manage on public.tags;
create policy tags_admin_manage on public.tags
for all to authenticated
using (public.is_current_user_admin())
with check (public.is_current_user_admin());

drop policy if exists app_tags_public_read on public.app_tags;
create policy app_tags_public_read on public.app_tags
for select to anon, authenticated
using (
  exists (select 1 from public.apps a where a.id = app_id and a.status = 'published')
  or public.is_current_user_admin()
);

drop policy if exists app_tags_admin_manage on public.app_tags;
create policy app_tags_admin_manage on public.app_tags
for all to authenticated
using (public.is_current_user_admin())
with check (public.is_current_user_admin());

grant select on public.tags, public.app_tags to anon, authenticated;
grant insert, update, delete on public.tags, public.app_tags to authenticated;



-- Recorded migration: 20261219013421 secure_admin_helper_and_tag_rls

create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
grant usage on schema private to authenticated;

create or replace function private.is_current_user_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function private.is_current_user_admin() from public, anon;
grant execute on function private.is_current_user_admin() to authenticated;

drop policy if exists profiles_admin_read on public.profiles;
create policy profiles_admin_read
on public.profiles for select
to authenticated
using (private.is_current_user_admin());

drop policy if exists tags_admin_manage on public.tags;
create policy tags_admin_manage
on public.tags for all
to authenticated
using (private.is_current_user_admin())
with check (private.is_current_user_admin());

drop policy if exists tags_public_read on public.tags;
create policy tags_anon_read
on public.tags for select
to anon
using (is_active = true);
create policy tags_authenticated_read
on public.tags for select
to authenticated
using (is_active = true or private.is_current_user_admin());

drop policy if exists app_tags_admin_manage on public.app_tags;
create policy app_tags_admin_manage
on public.app_tags for all
to authenticated
using (private.is_current_user_admin())
with check (private.is_current_user_admin());

drop policy if exists app_tags_public_read on public.app_tags;
create policy app_tags_anon_read
on public.app_tags for select
to anon
using (
  exists (
    select 1 from public.apps a
    where a.id = app_tags.app_id
      and a.status = 'published'
  )
);
create policy app_tags_authenticated_read
on public.app_tags for select
to authenticated
using (
  exists (
    select 1 from public.apps a
    where a.id = app_tags.app_id
      and a.status = 'published'
  )
  or private.is_current_user_admin()
);

drop function if exists public.is_current_user_admin();

create index if not exists app_tags_tag_id_idx
on public.app_tags(tag_id);



-- Recorded migration: 20261221085759 protect_app_review_and_uploaded_apk_integrity
-- Uploaded APK objects are append-only for client roles. A new version gets a new path.
drop policy if exists app_files_update_own_folder on storage.objects;
drop policy if exists app_files_delete_own_folder on storage.objects;
-- Legacy app version rows may never be self-published by a developer.
create policy versions_review_required on public.app_versions as restrictive
for insert to authenticated
with check (status = 'pending' or private.is_current_user_admin());
-- A developer cannot mark a submission as a store recommendation.
create policy apps_featured_admin_only on public.apps as restrictive
for insert to authenticated
with check (not is_featured or private.is_current_user_admin());
-- Hosted files submitted by a developer must belong to their own application folder.
create policy download_source_owned_file on public.app_download_sources as restrictive
for insert to authenticated
with check (
  private.is_current_user_admin()
  or (source_type = 'hosted_file' and storage_path is not null
      and split_part(storage_path, '/', 1) = (select auth.uid())::text
      and split_part(storage_path, '/', 2) = app_id::text)
  or (source_type <> 'hosted_file' and storage_path is null)
);

-- 20261222162806 admin_delete_archived_apks
-- Restrict deletion to admin and to files with no non-archived download source.
-- Never change the append-only upload or public read policies.
create policy app_files_admin_delete_archived on storage.objects
for delete to authenticated using (
  bucket_id='app-files'
  and private.is_current_user_admin()
  and not exists (
    select 1 from public.app_download_sources s
    where s.storage_path=objects.name and s.status<>'archived'
  )
);
