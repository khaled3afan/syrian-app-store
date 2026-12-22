-- Integration test for an isolated Supabase environment. It creates synthetic fixtures in a subtransaction and rolls them back. No actual APK is uploaded/scanned.
do $test$
declare
  dev_user uuid := gen_random_uuid();
  regular_user uuid := gen_random_uuid();
  admin_user uuid := gen_random_uuid();
  dev_id uuid := gen_random_uuid();
  app_id_test uuid := gen_random_uuid();
  source_id_test uuid := gen_random_uuid();
  seen integer;
begin
  begin
    insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
    select u,'authenticated','authenticated',u::text||'@example.invalid','{}'::jsonb,'{}'::jsonb
    from unnest(array[dev_user,regular_user,admin_user]) u;
    update public.profiles set role='admin' where id=admin_user;
    perform set_config('request.jwt.claim.sub',dev_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',dev_user::text,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    insert into public.developers(id,user_id,full_name,phone,status) values(dev_id,dev_user,'Test developer','private-test-value','pending');
    if not exists(select 1 from public.developers where id=dev_id and phone='private-test-value') then raise exception 'owner cannot read own details'; end if;
    if exists(select 1 from public.developer_directory where id=dev_id) then raise exception 'pending developer exposed'; end if;
    update public.developers set status='approved' where id=dev_id; -- check must reject or raise
    raise exception 'self approval unexpectedly succeeded';
  exception when insufficient_privilege then
    -- The deliberately unauthorized update must cause rollback of this inner block. Test valid flows below with fresh fixtures.
    null;
  end;
  begin
    insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
    select u,'authenticated','authenticated',u::text||'@example.invalid','{}'::jsonb,'{}'::jsonb
    from unnest(array[dev_user,regular_user,admin_user]) u;
    update public.profiles set role='admin' where id=admin_user;
    perform set_config('request.jwt.claim.sub',dev_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',dev_user::text,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    insert into public.developers(id,user_id,full_name,phone,status) values(dev_id,dev_user,'Test developer','private-test-value','pending');
    if not exists(select 1 from public.developers where id=dev_id and phone='private-test-value') then raise exception 'owner read failed'; end if;
    if exists(select 1 from public.developer_directory where id=dev_id) then raise exception 'pending developer exposed'; end if;
    perform set_config('request.jwt.claim.sub',admin_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_user::text,'role','authenticated')::text,true);
    update public.developers set status='approved' where id=dev_id;
    if not exists(select 1 from public.developers where id=dev_id and phone='private-test-value') then raise exception 'admin read failed'; end if;
    if not exists(select 1 from public.developer_directory where id=dev_id) then raise exception 'admin approval not reflected in directory'; end if;
    perform set_config('request.jwt.claim.sub',regular_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',regular_user::text,'role','authenticated')::text,true);
    if exists(select 1 from public.developers where id=dev_id) then raise exception 'private developer row exposed'; end if;
    if not exists(select 1 from public.developer_directory where id=dev_id) then raise exception 'public directory unavailable'; end if;
    perform set_config('request.jwt.claim.sub','',true);
    perform set_config('request.jwt.claims','{"role":"anon"}',true);
    execute 'set local role anon';
    if exists(select 1 from public.developers where id=dev_id) then raise exception 'anonymous private read'; end if;
    if not exists(select 1 from public.developer_directory where id=dev_id) then raise exception 'anonymous directory read fails'; end if;
    execute 'reset role';
    perform set_config('request.jwt.claim.sub',dev_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',dev_user::text,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    insert into public.apps(id,name,slug,description,developer_id,submitted_by,listing_source,status)
    values(app_id_test,'Test app','security-test-'||app_id_test,'test',dev_id,dev_user,'developer','pending');
    insert into public.app_download_sources(id,app_id,platform,source_type,storage_path,created_by,status)
    values(source_id_test,app_id_test,'android','hosted_file',dev_user::text||'/'||app_id_test::text||'/fixture.apk',dev_user,'pending');
    update public.apps set status='published' where id=app_id_test;
    get diagnostics seen=row_count;
    if seen<>0 then raise exception 'developer self publishing'; end if;
    perform set_config('request.jwt.claim.sub',admin_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_user::text,'role','authenticated')::text,true);
    update public.apps set status='published' where id=app_id_test;
    -- Admin may approve with all review metadata null.
    update public.app_download_sources set status='published',published_at=now() where id=source_id_test;
    get diagnostics seen=row_count;
    if seen<>1 or not exists(select 1 from public.app_download_sources where id=source_id_test
      and status='published' and reviewed_sha256 is null and reviewed_signature_sha256 is null
      and review_note is null and reviewed_at is null) then raise exception 'direct publication failed'; end if;
    -- Admin may publish a new uploaded source without a separate review step.
    insert into public.app_download_sources(app_id,platform,source_type,storage_path,created_by,status,published_at)
      values(app_id_test,'android','hosted_file',admin_user::text||'/'||app_id_test::text||'/direct.apk',admin_user,'published',now());
    -- Preserve hosted APK Android restriction.
    begin
      insert into public.app_download_sources(app_id,platform,source_type,storage_path,created_by,status)
        values(app_id_test,'ios','hosted_file','invalid.apk',admin_user,'published');
      raise exception 'non-Android hosted file accepted';
    exception when check_violation then null; end;
    perform set_config('request.jwt.claim.sub',dev_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',dev_user::text,'role','authenticated')::text,true);
    update public.app_download_sources set status='rejected' where id=source_id_test;
    get diagnostics seen=row_count;
    if seen<>0 then raise exception 'developer changed published source'; end if;
    begin
      insert into public.app_download_sources(app_id,platform,source_type,storage_path,created_by,status)
        values(app_id_test,'android','hosted_file',dev_user::text||'/'||app_id_test::text||'/bypass.apk',dev_user,'published');
      raise exception 'developer self-published source';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claim.sub','',true);
    perform set_config('request.jwt.claims','{"role":"anon"}',true);
    execute 'set local role anon';
    if not exists(select 1 from public.app_download_sources where id=source_id_test and status='published') then raise exception 'published source unavailable to visitor'; end if;
    execute 'reset role';
    perform set_config('request.jwt.claim.sub',regular_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',regular_user::text,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    update public.app_download_sources set status='rejected' where id=source_id_test;
    get diagnostics seen=row_count;
    if seen<>0 then raise exception 'regular user changed source'; end if;
    begin
      insert into public.app_reports(app_id,reporter_id,reason,status) values(app_id_test,regular_user,'fake','resolved');
      raise exception 'self resolved report accepted';
    exception when insufficient_privilege then null; end;
    insert into public.app_reports(app_id,reporter_id,reason,status) values(app_id_test,regular_user,'fake','open');
    perform set_config('request.jwt.claim.sub',admin_user::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_user::text,'role','authenticated')::text,true);
    update public.developers set status='suspended' where id=dev_id;
    if exists(select 1 from public.developer_directory where id=dev_id) then raise exception 'suspended developer remains public'; end if;
    raise sqlstate 'PT001' using message='rollback all synthetic fixtures after successful assertions';
  exception when sqlstate 'PT001' then null;
  end;
end;
$test$;
select 'role assertions passed; all test fixtures rolled back' as result,
(select count(*) from public.developers) as developer_count,
(select count(*) from public.apps) as application_count;
