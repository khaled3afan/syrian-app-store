-- Run only after seed and both v2 migrations. Assertions use real PostgreSQL RLS.
begin;
do $$
declare
  admin uuid:='10000000-0000-4000-8000-000000000001';
  dev uuid:='10000000-0000-4000-8000-000000000002';
  regular uuid:='10000000-0000-4000-8000-000000000003';
  app uuid:='30000000-0000-4000-8000-000000000001';
  old_source uuid:='40000000-0000-4000-8000-000000000001';
  next_source uuid:='40000000-0000-4000-8000-000000000002';
  third_source uuid:='40000000-0000-4000-8000-000000000003';
  denied boolean;
  result jsonb;
begin
  if not exists(select 1 from public.apps where id=app and slug='synthetic-fixture' and icon_original_url is null)
    or not exists(select 1 from public.app_screenshots where app_id=app and original_url is null)
    then raise exception 'migration lost legacy media or route'; end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  execute 'set local role authenticated';
  update public.apps set primary_download_key='source:'||old_source,icon_original_url='https://example.invalid/original.png' where id=app;
  denied:=false;
  begin update public.app_download_sources set status='published' where id=next_source;
  exception when unique_violation then denied:=true; end;
  if not denied then raise exception 'duplicate published source allowed'; end if;
  denied:=false;
  begin perform public.publish_hosted_apk(app,next_source,'rejected');
  exception when raise_exception then denied:=true; end;
  if not denied or not exists(select 1 from public.app_download_sources where id=old_source and status='published')
    then raise exception 'stale publication changed old source'; end if;
  result:=public.publish_hosted_apk(app,next_source,'pending');
  if result->>'published_id'<>next_source::text or jsonb_array_length(result->'retired')<>1
    or not exists(select 1 from public.app_download_sources where id=old_source and status='archived' and published_at is not null)
    or not exists(select 1 from public.apps where id=app and primary_download_key='source:'||next_source)
    then raise exception 'replacement did not preserve history and main source'; end if;
  denied:=false;
  begin update public.app_download_sources set status='pending' where id=old_source;
  exception when raise_exception then denied:=true; end;
  if not denied then raise exception 'archived source was revived'; end if;
  update public.app_download_sources set storage_deleted_at=now() where id=old_source;
  -- Non-admins cannot publish or see archived hosted history, even the actual owner.
  foreach dev in array array[dev,regular] loop
    perform set_config('request.jwt.claim.sub',dev::text,true);
    denied:=false;
    begin perform public.publish_hosted_apk(app,third_source,'pending');
    exception when raise_exception or insufficient_privilege then denied:=true; end;
    if not denied or exists(select 1 from public.app_download_sources where id=old_source)
      then raise exception 'non-admin publication or archived source leak'; end if;
  end loop;
  perform set_config('request.jwt.claim.sub','',true);
  execute 'reset role';
  execute 'set local role anon';
  if exists(select 1 from public.app_download_sources where id in (old_source,third_source))
    or not exists(select 1 from public.app_download_sources where id=next_source and status='published')
    or exists(select 1 from public.apps where slug='synthetic-draft')
    then raise exception 'visitor visibility regression'; end if;
  denied:=false;
  begin perform public.publish_hosted_apk(app,third_source,'pending');
  exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'anonymous RPC allowed'; end if;
  execute 'reset role';
  raise notice 'v2 migration and role assertions passed';
end $$;
rollback;
