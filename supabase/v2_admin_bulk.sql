-- Preview migration: atomic bulk catalog operations, no storage mutations.
begin;
create function public.admin_bulk_apps(p_action text,p_selection jsonb,p_category_id uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  total integer;
  locked_count integer:=0;
  app_row record;
  requested_status text;
  requested_updated_at timestamptz;
begin
  if not coalesce(private.is_current_user_admin(),false) then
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
