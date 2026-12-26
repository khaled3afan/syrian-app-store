-- Preview migration. Run after backup and checking existing duplicate groups/paths.
-- A conflict aborts the migration rather than choosing/deleting a live file.
begin;
alter table public.apps add column primary_download_key text;
alter table public.app_download_sources add column storage_deleted_at timestamptz;
create unique index one_published_hosted_apk_per_app
  on public.app_download_sources(app_id)
  where source_type='hosted_file' and status='published';
create unique index hosted_apk_storage_path_unique
  on public.app_download_sources(storage_path) where source_type='hosted_file';
alter table public.app_download_sources add constraint archived_deleted_apk
  check (storage_deleted_at is null or (source_type='hosted_file' and status='archived'));

-- Prevent revival or reassignment of a retired hosted file while cleanup is in progress.
create function public.guard_retired_hosted_apk() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if old.source_type='hosted_file' and (
    new.storage_path is distinct from old.storage_path or
    new.app_id is distinct from old.app_id or new.source_type is distinct from old.source_type
    or (old.status='archived' and new.status<>'archived')
    or (old.storage_deleted_at is not null and new.storage_deleted_at is distinct from old.storage_deleted_at)
  ) then raise exception 'Hosted APK identity or retirement cannot change'; end if;
  return new;
end $$;
create trigger guard_retired_hosted_apk before update on public.app_download_sources
for each row execute function public.guard_retired_hosted_apk();

create function public.guard_primary_download_key() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.primary_download_key is not null and not private.is_current_user_admin() then
      raise exception 'Administrator required';
    end if;
  elsif new.primary_download_key is distinct from old.primary_download_key and not private.is_current_user_admin() then
    raise exception 'Administrator required';
  end if;
  return new;
end $$;
create trigger guard_primary_download_key before insert or update on public.apps
for each row execute function public.guard_primary_download_key();

-- Keep historical hosted records private even to ordinary owners.
create policy archived_hosted_apk_admin_read on public.app_download_sources
as restrictive for select to authenticated using (
  source_type<>'hosted_file' or status<>'archived' or private.is_current_user_admin()
);

create policy archived_hosted_apk_anon_read on public.app_download_sources
as restrictive for select to anon using (source_type<>'hosted_file' or status<>'archived');

-- All DB publication changes are in one transaction. Blob deletion occurs AFTER commit.
create function public.publish_hosted_apk(p_app_id uuid, p_source_id uuid, p_expected_status text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  target public.app_download_sources%rowtype;
  app_row public.apps%rowtype;
  retired jsonb;
begin
  if not private.is_current_user_admin() then raise exception 'Administrator required'; end if;
  select * into app_row from public.apps where id=p_app_id for update;
  if not found or app_row.status not in ('draft','published') then raise exception 'Application not available'; end if;
  select * into target from public.app_download_sources where id=p_source_id and app_id=p_app_id for update;
  if not found or target.source_type<>'hosted_file' or target.platform<>'android'
     or target.status not in ('pending','rejected') or target.status is distinct from p_expected_status
     or target.storage_path is null or target.storage_deleted_at is not null
  then raise exception 'APK source not available for publication'; end if;
  with retired_rows as (
    update public.app_download_sources set status='archived'
    where app_id=p_app_id and source_type='hosted_file' and status='published' and id<>p_source_id
    returning id,storage_path,status,storage_deleted_at
  ) select coalesce(jsonb_agg(to_jsonb(retired_rows)),'[]'::jsonb) into retired from retired_rows;
  update public.app_download_sources set status='published',published_at=now(),
    reviewed_sha256=null,reviewed_signature_sha256=null,review_note=null,reviewed_at=null
    where id=p_source_id;
  if exists(select 1 from jsonb_array_elements(retired) as r where app_row.primary_download_key='source:'||(r->>'id')) then
    update public.apps set primary_download_key='source:'||p_source_id::text where id=p_app_id;
  end if;
  return jsonb_build_object('published_id',p_source_id,'retired',retired);
end $$;
revoke all on function public.publish_hosted_apk(uuid,uuid,text) from public,anon;
grant execute on function public.publish_hosted_apk(uuid,uuid,text) to authenticated;
commit;
