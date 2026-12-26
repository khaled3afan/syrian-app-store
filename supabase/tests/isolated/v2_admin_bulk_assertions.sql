-- Synthetic only. Roll back all fixtures after verifying privileges and atomicity.
begin;
insert into public.categories(id,name_ar,slug,is_active) values
 ('50000000-0000-4000-8000-000000000001','Old category','bulk-old',true),
 ('50000000-0000-4000-8000-000000000002','New category','bulk-new',true),
 ('50000000-0000-4000-8000-000000000003','Hidden category','bulk-hidden',false);
insert into public.apps(id,name,slug,description,submitted_by,listing_source,status) values
 ('30000000-0000-4000-8000-000000000003','Bulk pending','bulk-pending','Synthetic','10000000-0000-4000-8000-000000000001','admin','pending'),
 ('30000000-0000-4000-8000-000000000004','Bulk missing','bulk-missing','Synthetic','10000000-0000-4000-8000-000000000001','admin','pending'),
 ('30000000-0000-4000-8000-000000000005','Synthetic fixture','bulk-duplicate','Synthetic','10000000-0000-4000-8000-000000000001','admin','archived');
insert into public.app_download_sources(app_id,platform,source_type,external_url,created_by,status) values
 ('30000000-0000-4000-8000-000000000003','android','external_file','https://example.invalid/test.apk','10000000-0000-4000-8000-000000000001','pending');
insert into public.app_platforms(app_id,platform,store_url) values
 ('30000000-0000-4000-8000-000000000005','android','https://example.invalid/duplicate'),
 ('30000000-0000-4000-8000-000000000003','android',null);
insert into public.app_download_sources(app_id,platform,source_type,storage_path,created_by,status) values
 ('30000000-0000-4000-8000-000000000003','android','hosted_file','synthetic/bulk-pending.apk','10000000-0000-4000-8000-000000000001','pending'),
 ('30000000-0000-4000-8000-000000000004','android','hosted_file','synthetic/bulk-missing.apk','10000000-0000-4000-8000-000000000001','pending');
update public.apps set category_id='50000000-0000-4000-8000-000000000001' where id='30000000-0000-4000-8000-000000000001';

do $$
declare
  admin uuid:='10000000-0000-4000-8000-000000000001';
  developer uuid:='10000000-0000-4000-8000-000000000002';
  regular uuid:='10000000-0000-4000-8000-000000000003';
  app uuid:='30000000-0000-4000-8000-000000000001';
  draft uuid:='30000000-0000-4000-8000-000000000002';
  pending_app uuid:='30000000-0000-4000-8000-000000000003';
  missing_app uuid:='30000000-0000-4000-8000-000000000004';
  duplicate_app uuid:='30000000-0000-4000-8000-000000000005';
  old_category uuid:='50000000-0000-4000-8000-000000000001';
  new_category uuid:='50000000-0000-4000-8000-000000000002';
  hidden_category uuid:='50000000-0000-4000-8000-000000000003';
  selection jsonb; pending_selection jsonb; missing_selection jsonb; draft_selection jsonb; duplicate_selection jsonb;
  denied boolean; result jsonb; actor uuid;
begin
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into selection from public.apps where id=app;
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into pending_selection from public.apps where id=pending_app;
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into missing_selection from public.apps where id=missing_app;
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into draft_selection from public.apps where id=draft;
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into duplicate_selection from public.apps where id=duplicate_app;

  execute 'set local role anon';
  denied:=false;
  begin perform public.admin_bulk_apps('archive',selection,null); exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'anonymous bulk allowed'; end if;
  execute 'reset role';
  execute 'set local role authenticated';
  foreach actor in array array[developer,regular] loop
    perform set_config('request.jwt.claim.sub',actor::text,true);
    denied:=false;
    begin perform public.admin_bulk_apps('archive',selection,null); exception when insufficient_privilege then denied:=true; end;
    if not denied then raise exception 'non-admin bulk allowed'; end if;
  end loop;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  denied:=false;
  begin perform public.admin_bulk_apps('publish',pending_selection||missing_selection,null); exception when raise_exception then
    if sqlerrm<>'bulk_missing_download' then raise; end if; denied:=true;
  end;
  if not denied or exists(select 1 from public.apps where id=pending_app and status='published')
    or exists(select 1 from public.app_download_sources where app_id=pending_app and status='published')
    then raise exception 'partial publish or pending hosted accepted'; end if;
  denied:=false;
  begin perform public.admin_bulk_apps('publish',pending_selection||draft_selection,null); exception when raise_exception then
    if sqlerrm<>'bulk_invalid_status' then raise; end if; denied:=true;
  end;
  if not denied then raise exception 'draft publication allowed'; end if;
  denied:=false;
  begin perform public.admin_bulk_apps('publish',pending_selection||duplicate_selection,null); exception when unique_violation then denied:=true; end;
  if not denied or exists(select 1 from public.apps where id=pending_app and status='published')
    or exists(select 1 from public.app_download_sources where app_id=pending_app and status='published') then raise exception 'duplicate rollback failed'; end if;
  result:=public.admin_bulk_apps('publish',pending_selection,null);
  if result->>'affected'<>'1' or not exists(select 1 from public.apps where id=pending_app and status='published')
    or not exists(select 1 from public.app_download_sources where app_id=pending_app and source_type='external_file' and status='published')
    or not exists(select 1 from public.app_download_sources where app_id=pending_app and source_type='hosted_file' and status='pending')
    then raise exception 'publish result invalid'; end if;
  denied:=false;
  begin perform public.admin_bulk_apps('archive',pending_selection,null); exception when raise_exception then
    if sqlerrm<>'bulk_stale_selection' then raise; end if; denied:=true;
  end;
  if not denied then raise exception 'stale selection accepted'; end if;
  denied:=false;
  begin perform public.admin_bulk_apps('category_replace',selection,hidden_category); exception when raise_exception then
    if sqlerrm<>'bulk_category_unavailable' then raise; end if; denied:=true;
  end;
  if not denied then raise exception 'inactive category accepted'; end if;
  perform public.admin_bulk_apps('category_add',selection,new_category);
  if (select count(*) from public.app_categories where app_id=app and category_id in(old_category,new_category))<>2 or
    not exists(select 1 from public.apps where id=app and category_id=new_category) then raise exception 'category preservation failed'; end if;
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into selection from public.apps where id=app;
  perform public.admin_bulk_apps('category_replace',selection,new_category);
  if (select count(*) from public.app_categories where app_id=app)<>1 or not exists(select 1 from public.app_categories where app_id=app and category_id=new_category)
    then raise exception 'category replacement failed'; end if;
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into selection from public.apps where id in(app);
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into pending_selection from public.apps where id=pending_app;
  result:=public.admin_bulk_apps('archive',selection||pending_selection,null);
  if result->>'affected'<>'2' or (select count(*) from public.apps where id in(app,pending_app) and status='archived')<>2
    or not exists(select 1 from public.app_download_sources where app_id=app and status='published' and storage_path is not null)
    or not exists(select 1 from public.apps where id=app and slug='synthetic-fixture')
    then raise exception 'archive destroyed data or not atomic'; end if;
  perform set_config('request.jwt.claim.sub','',true);
  execute 'reset role';
  execute 'set local role anon';
  if exists(select 1 from public.apps where id in(app,pending_app)) or exists(select 1 from public.app_download_sources where app_id in(app,pending_app)) then raise exception 'archived data visible to anon'; end if;
  execute 'reset role';
  raise notice 'bulk application permission, atomicity and preservation assertions passed';
end $$;
rollback;
