-- Synthetic fixtures only; everything is rolled back.
begin;
do $$
declare admin_user uuid := gen_random_uuid(); first_app uuid := gen_random_uuid(); label text := 'Fixture ' || gen_random_uuid();
begin
  insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data)
  values(admin_user,'authenticated','authenticated',admin_user::text||'@example.invalid','{}','{}');
  update public.profiles set role='admin' where id=admin_user;
  perform set_config('request.jwt.claim.sub',admin_user::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_user::text,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  insert into public.apps(id,name,slug,description,submitted_by,status)
  values(first_app,label,'duplicate-fixture-'||first_app,'Fixture',admin_user,'published');
  begin
    insert into public.apps(name,slug,description,submitted_by,status)
    values('  '||upper(label)||'  ','duplicate-fixture-'||gen_random_uuid(),'Fixture',admin_user,'pending');
    raise exception 'Duplicate unexpectedly accepted';
  exception when unique_violation then
    if sqlerrm <> 'app_name_conflict' then raise; end if;
  end;
  update public.apps set name=name where id=first_app;
  update public.apps set status='archived' where id=first_app;
  insert into public.apps(name,slug,description,submitted_by,status)
  values(label,'duplicate-fixture-'||gen_random_uuid(),'Fixture',admin_user,'published');
  begin
    update public.apps set status='published' where id=first_app;
    raise exception 'Duplicate restore unexpectedly accepted';
  exception when unique_violation then
    if sqlerrm <> 'app_name_conflict' then raise; end if;
  end;
  execute 'reset role';
end
$$;
rollback;
