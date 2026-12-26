-- Test baseline: schema-only historical additions; never run on production.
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



