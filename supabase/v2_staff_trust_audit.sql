-- Preview only. No changes to existing roles, storage policies or default approval.
begin;
create table public.store_staff (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  permissions text[] not null check (cardinality(permissions) between 1 and 3 and permissions <@ array['reports','categories','moderate_apps']::text[]),
  updated_at timestamptz not null default now()
);
alter table public.store_staff enable row level security;
revoke all on public.store_staff from public,anon,authenticated;
grant select on public.store_staff to authenticated;
create policy staff_own_or_admin_read on public.store_staff for select to authenticated using(user_id=auth.uid() or private.is_current_user_admin());

create function private.staff_can(p_permission text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.is_current_user_admin() or exists(select 1 from public.store_staff s where s.user_id=auth.uid() and p_permission=any(s.permissions))
$$;
revoke all on function private.staff_can(text) from public,anon,authenticated;

create function public.set_store_staff(p_user_id uuid,p_permissions text[]) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.is_current_user_admin() then raise exception using errcode='42501',message='admin_required'; end if;
  perform 1 from public.profiles where id=p_user_id and role='user' for update;
  if not found then raise exception 'staff_target_invalid'; end if;
  if p_permissions is null or array_position(p_permissions,null) is not null or cardinality(p_permissions)>3
    or not(p_permissions <@ array['reports','categories','moderate_apps']::text[])
    or (select count(distinct p) from unnest(p_permissions) p)<>cardinality(p_permissions) then raise exception 'staff_permissions_invalid'; end if;
  if cardinality(p_permissions)=0 then delete from public.store_staff where user_id=p_user_id;
  else insert into public.store_staff(user_id,permissions) values(p_user_id,p_permissions)
  on conflict(user_id) do update set permissions=excluded.permissions,updated_at=now(); end if;
end $$;
revoke all on function public.set_store_staff(uuid,text[]) from public,anon;
grant execute on function public.set_store_staff(uuid,text[]) to authenticated;

-- Staff receives only data needed for the assigned tasks, never the full admin dashboard.
create function public.staff_catalog() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not (private.staff_can('categories') or private.staff_can('moderate_apps')) then raise exception using errcode='42501',message='staff_permission_required'; end if;
  return jsonb_build_object('apps',coalesce((select jsonb_agg(to_jsonb(a)) from (
    select id,name,slug,status,created_at,updated_at,category_id,icon_url,
      (select coalesce(jsonb_agg(jsonb_build_object('category_id',c.category_id)),'[]'::jsonb) from public.app_categories c where c.app_id=x.id) app_categories
    from public.apps x order by created_at desc,id limit 500) a),'[]'::jsonb),
    'categories',coalesce((select jsonb_agg(to_jsonb(c)) from (select id,name_ar,is_active from public.categories order by sort_order,id) c),'[]'::jsonb));
end $$;
revoke all on function public.staff_catalog() from public,anon;
grant execute on function public.staff_catalog() to authenticated;
create function public.staff_reports() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not private.staff_can('reports') then raise exception using errcode='42501',message='staff_permission_required'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r)) from (
    select r.id,r.app_id,a.name app_name,r.reason,r.details,r.status,r.created_at
    from public.app_reports r join public.apps a on a.id=r.app_id
    where r.status in ('open','reviewing') order by r.created_at,r.id limit 200) r),'[]'::jsonb);
end $$;
revoke all on function public.staff_reports() from public,anon;
grant execute on function public.staff_reports() to authenticated;
create function public.staff_report_status(p_id uuid,p_expected text,p_status text) returns uuid
language plpgsql security definer set search_path='' as $$
declare changed uuid;
begin
  if not private.staff_can('reports') then raise exception using errcode='42501',message='staff_permission_required'; end if;
  if p_expected is null or p_expected not in ('open','reviewing') or p_status is null or p_status not in ('reviewing','resolved','dismissed') then raise exception 'report_status_invalid'; end if;
  update public.app_reports set status=p_status,resolved_at=case when p_status='reviewing' then null else now() end where id=p_id and status=p_expected returning id into changed;
  if changed is null then raise exception 'report_changed'; end if;
  return changed;
end $$;
revoke all on function public.staff_report_status(uuid,text,text) from public,anon;
grant execute on function public.staff_report_status(uuid,text,text) to authenticated;

-- Verification is public; trust is separate, private and always revocable.
alter table public.developers add column is_verified boolean not null default false,add column is_trusted boolean not null default false;
alter table public.developer_directory add column is_verified boolean not null default false;
alter table public.developers add constraint trusted_developer_verified check (not is_trusted or (is_verified and status='approved'));
create function private.guard_developer_trust() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    if (new.is_verified or new.is_trusted) and not private.is_current_user_admin() then raise exception using errcode='42501',message='admin_required'; end if;
  elsif (new.is_verified is distinct from old.is_verified or new.is_trusted is distinct from old.is_trusted) and not private.is_current_user_admin() then
    raise exception using errcode='42501',message='admin_required';
  end if;
  if new.status<>'approved' then new.is_verified=false;new.is_trusted=false; end if;
  if not new.is_verified then new.is_trusted=false; end if;
  return new;
end $$;
revoke all on function private.guard_developer_trust() from public,anon,authenticated;
create trigger guard_developer_trust before insert or update on public.developers for each row execute function private.guard_developer_trust();
create or replace function private.sync_developer_directory() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='approved' then
    insert into public.developer_directory(id,full_name,organization_name,website_url,description,is_verified)
    values(new.id,new.full_name,new.organization_name,new.website_url,new.description,new.is_verified)
    on conflict(id) do update set full_name=excluded.full_name,organization_name=excluded.organization_name,website_url=excluded.website_url,description=excluded.description,is_verified=excluded.is_verified;
  else delete from public.developer_directory where id=new.id; end if;
  return new;
end $$;
-- Trust changes must go through the administrator RPC; no new direct grants.
create function public.set_developer_trust(p_id uuid,p_verified boolean,p_trusted boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare changed uuid;
begin
  if not private.is_current_user_admin() then raise exception using errcode='42501',message='admin_required'; end if;
  if p_verified is null or p_trusted is null or (p_trusted and not p_verified) then raise exception 'invalid_trust'; end if;
  update public.developers set is_verified=p_verified,is_trusted=p_trusted where id=p_id and status='approved' returning id into changed;
  if changed is null then raise exception 'developer_not_approved'; end if;
  return changed;
end $$;
revoke all on function public.set_developer_trust(uuid,boolean,boolean) from public,anon;
grant execute on function public.set_developer_trust(uuid,boolean,boolean) to authenticated;

-- Never accept arbitrary stored paths from clients as proof of an uploaded file.
-- Trusted direct publishing initially covers external URLs only; hosted APK stays pending.
create function private.trusted_owner(p_app_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.developers d join public.apps a on a.developer_id=d.id
    where a.id=p_app_id and a.listing_source='developer' and d.user_id=auth.uid() and d.status='approved' and d.is_verified and d.is_trusted
    for share of d;
  return found;
end $$;
revoke all on function private.trusted_owner(uuid) from public,anon,authenticated;
create function private.public_link(p_url text) returns boolean language sql immutable set search_path='' as $$
 select coalesce(p_url ~* '^https?://[^[:space:]/@?#]+([/?#][^[:space:]]*)?$',false)
$$;
revoke all on function private.public_link(text) from public,anon,authenticated;
create function public.trusted_publish_app(p_app_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare app_row public.apps%rowtype;
begin
  select * into app_row from public.apps where id=p_app_id for update;
  if not found or app_row.status<>'pending' or app_row.submitted_by is distinct from auth.uid() or not private.trusted_owner(p_app_id) then
    raise exception using errcode='42501',message='trusted_owner_required';
  end if;
  if exists(select 1 from public.app_download_sources s where s.app_id=p_app_id and s.source_type='hosted_file') then raise exception 'hosted_requires_review'; end if;
  if not exists(select 1 from public.app_platforms where app_id=p_app_id) or exists(
    select 1 from public.app_platforms p where p.app_id=p_app_id and not (
      case when p.platform='web' then private.public_link(p.website_url)
      when p.platform='ios' then private.public_link(p.store_url)
      when p.platform='android' then private.public_link(p.store_url) or exists(select 1 from public.app_download_sources s where s.app_id=p_app_id and s.platform='android' and s.source_type='external_file' and s.status='pending' and s.created_by=auth.uid() and private.public_link(s.external_url))
      else false end
    )
  ) then raise exception 'missing_download'; end if;
  update public.app_download_sources set status='published',published_at=now() where app_id=p_app_id and status='pending' and source_type='external_file' and created_by=auth.uid() and private.public_link(external_url);
  update public.apps set status='published',reviewed_at=now(),rejection_reason=null,is_featured=false where id=p_app_id;
  return p_app_id;
end $$;
revoke all on function public.trusted_publish_app(uuid) from public,anon;
grant execute on function public.trusted_publish_app(uuid) to authenticated;
create function public.trusted_publish_source(p_source_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare target public.app_download_sources%rowtype; app_status public.app_status;
begin
  select * into target from public.app_download_sources where id=p_source_id;
  if not found then raise exception using errcode='42501',message='trusted_owner_required'; end if;
  select status into app_status from public.apps where id=target.app_id for update;
  if app_status is distinct from 'published'::public.app_status or not private.trusted_owner(target.app_id) then raise exception using errcode='42501',message='trusted_owner_required'; end if;
  update public.app_download_sources set status='published',published_at=now() where id=p_source_id and app_id=target.app_id and created_by=auth.uid() and status='pending' and source_type='external_file' and private.public_link(external_url) and exists(select 1 from public.app_platforms p where p.app_id=target.app_id and p.platform=target.platform);
  if not found then raise exception 'source_requires_review'; end if;
  return p_source_id;
end $$;
revoke all on function public.trusted_publish_source(uuid) from public,anon;
grant execute on function public.trusted_publish_source(uuid) to authenticated;

-- Append-only event metadata: no raw descriptions, contact info, URLs or credentials.
create table public.admin_activity (
  id bigint generated always as identity primary key,
  actor_id uuid,
  entity text not null,
  entity_id text,
  app_id uuid,
  action text not null check (action in ('INSERT','UPDATE','DELETE')),
  changed_fields text[] not null default '{}',
  previous_status text,
  next_status text,
  created_at timestamptz not null default now()
);
alter table public.admin_activity enable row level security;
revoke all on public.admin_activity from public,anon,authenticated;
grant select on public.admin_activity to authenticated;
create policy activity_admin_read on public.admin_activity for select to authenticated using(private.is_current_user_admin());
create index admin_activity_recent on public.admin_activity(created_at desc,id desc);
create function private.log_store_activity() returns trigger language plpgsql security definer set search_path='' as $$
declare old_data jsonb;new_data jsonb;row_data jsonb; fields text[]; related_app uuid;
begin
  old_data=case when tg_op='INSERT' then '{}'::jsonb else to_jsonb(old) end;
  new_data=case when tg_op='DELETE' then '{}'::jsonb else to_jsonb(new) end;
  row_data=case when tg_op='DELETE' then old_data else new_data end;
  select coalesce(array_agg(k order by k),'{}') into fields from jsonb_object_keys(old_data||new_data) k where k<>'updated_at' and old_data->k is distinct from new_data->k;
  if cardinality(fields)=0 then return null; end if;
  related_app=case when tg_table_name='apps' then (row_data->>'id')::uuid else (row_data->>'app_id')::uuid end;
  insert into public.admin_activity(actor_id,entity,entity_id,app_id,action,changed_fields,previous_status,next_status)
    values(auth.uid(),tg_table_name,coalesce(row_data->>'id',row_data->>'user_id',row_data->>'app_id'),related_app,tg_op,fields,old_data->>'status',new_data->>'status');
  return null;
end $$;
revoke all on function private.log_store_activity() from public,anon,authenticated;
do $$ declare t text;begin
  foreach t in array array['apps','app_download_sources','app_versions','app_platforms','app_screenshots','app_categories','app_tags','categories','tags','developers','store_staff','app_reports','app_change_requests','app_transfer_requests','store_home_settings','promoted_apps'] loop
    execute format('create trigger audit_store_change after insert or update or delete on public.%I for each row execute function private.log_store_activity()',t);
  end loop;
end $$;

-- Reuse the atomic bulk implementation with narrowly scoped capabilities.
create or replace function public.admin_bulk_apps(p_action text,p_selection jsonb,p_category_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  total integer;
  locked_count integer:=0;
  app_row record;
  requested_status text;
  requested_updated_at timestamptz;
begin
  if not (case when p_action in ('publish','archive') then private.staff_can('moderate_apps') when p_action in ('category_add','category_replace') then private.staff_can('categories') else false end) then
    raise exception using errcode='42501',message='bulk_admin_required';
  end if;
  if p_action is null or p_action not in ('publish','archive','category_add','category_replace')
    or jsonb_typeof(p_selection) is distinct from 'array' then
    raise exception 'bulk_invalid_request';
  end if;
  total:=jsonb_array_length(p_selection);
  if total<1 or total>50 then raise exception 'bulk_invalid_selection'; end if;
  if (select count(distinct x.id) from jsonb_to_recordset(p_selection) as x(id uuid,status text,updated_at timestamptz))<>total
    or exists(select 1 from jsonb_to_recordset(p_selection) as x(id uuid,status text,updated_at timestamptz)
      where x.status is null or x.updated_at is null) then raise exception 'bulk_invalid_selection'; end if;
  if p_action in ('category_add','category_replace') then
    perform 1 from public.categories where id=p_category_id and is_active for share;
    if not found then raise exception 'bulk_category_unavailable'; end if;
  elsif p_category_id is not null then raise exception 'bulk_invalid_request';
  end if;
  -- Lock all selected rows deterministically and reject stale or invisible rows.
  for app_row in
    select a.* from public.apps a
    join jsonb_to_recordset(p_selection) as x(id uuid,status text,updated_at timestamptz) on a.id=x.id
    order by a.id for update of a
  loop
    locked_count:=locked_count+1;
    select x.status,x.updated_at into requested_status,requested_updated_at
      from jsonb_to_recordset(p_selection) as x(id uuid,status text,updated_at timestamptz) where x.id=app_row.id;
    if app_row.status::text is distinct from requested_status or app_row.updated_at is distinct from requested_updated_at then
      raise exception 'bulk_stale_selection';
    end if;
    if p_action='archive' and app_row.status<>'published' then raise exception 'bulk_invalid_status'; end if;
    if p_action='publish' then
      -- Drafts must use the individual workflow with actual file availability checks.
      if app_row.status not in ('pending','archived') then raise exception 'bulk_invalid_status'; end if;
      if not (
        exists(select 1 from public.app_platforms p where p.app_id=app_row.id and
          (p.store_url ~* '^https?://[^[:space:]/]+' or p.website_url ~* '^https?://[^[:space:]/]+'))
        or exists(select 1 from public.app_download_sources s where s.app_id=app_row.id and (
          (s.source_type='external_file' and s.external_url ~* '^https?://[^[:space:]/]+'
            and (s.status='published' or (s.status='pending' and app_row.status='pending')))
          or (s.source_type='hosted_file' and s.status='published' and s.storage_path is not null and s.storage_deleted_at is null)
        ))
      ) then raise exception 'bulk_missing_download'; end if;
    end if;
  end loop;
  if locked_count<>total then raise exception 'bulk_stale_selection'; end if;

  if p_action='archive' then
    update public.apps set status='archived'
      where id in (select x.id from jsonb_to_recordset(p_selection) as x(id uuid));
  elsif p_action='publish' then
    -- Follow existing pending-app moderation. Never promote pending or retired APK files.
    update public.app_versions set status='published',published_at=now()
      where app_id in (select x.id from jsonb_to_recordset(p_selection) as x(id uuid,status text) where x.status='pending')
      and status='pending' and source_type<>'hosted_apk';
    update public.app_download_sources set status='published',published_at=now()
      where app_id in (select x.id from jsonb_to_recordset(p_selection) as x(id uuid,status text) where x.status='pending')
      and status='pending' and source_type='external_file';
    update public.apps set status='published',reviewed_at=now(),rejection_reason=null
      where id in (select x.id from jsonb_to_recordset(p_selection) as x(id uuid));
  else
    if p_action='category_replace' then
      delete from public.app_categories where app_id in (select x.id from jsonb_to_recordset(p_selection) as x(id uuid));
    else
      -- Preserve even old single-category rows missing a junction entry.
      insert into public.app_categories(app_id,category_id)
      select a.id,a.category_id from public.apps a
        join jsonb_to_recordset(p_selection) as x(id uuid) on a.id=x.id
        where a.category_id is not null
      on conflict do nothing;
    end if;
    insert into public.app_categories(app_id,category_id)
      select x.id,p_category_id from jsonb_to_recordset(p_selection) as x(id uuid)
      on conflict do nothing;
    update public.apps set category_id=p_category_id
      where id in (select x.id from jsonb_to_recordset(p_selection) as x(id uuid));
  end if;
  return jsonb_build_object('affected',total,'action',p_action);
end $$;
revoke all on function public.admin_bulk_apps(text,jsonb,uuid) from public,anon;
grant execute on function public.admin_bulk_apps(text,jsonb,uuid) to authenticated;
commit;
