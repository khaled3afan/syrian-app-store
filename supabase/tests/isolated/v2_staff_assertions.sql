begin;
insert into public.categories(id,name_ar,slug) values('50000000-0000-4000-8000-000000000001','Staff fixture','staff-fixture');
insert into public.apps(id,name,slug,description,submitted_by,developer_id,listing_source,status) values
('30000000-0000-4000-8000-000000000011','Trust test','trust-test','Synthetic','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','developer','pending'),
('30000000-0000-4000-8000-000000000012','Trust hosted','trust-hosted','Synthetic','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','developer','pending');
insert into public.app_platforms(app_id,platform,store_url) values
('30000000-0000-4000-8000-000000000011','android','https://example.invalid/app'),
('30000000-0000-4000-8000-000000000012','android','https://example.invalid/hosted');
insert into public.app_download_sources(id,app_id,platform,source_type,external_url,created_by,status) values
('40000000-0000-4000-8000-000000000011','30000000-0000-4000-8000-000000000011','android','external_file','https://example.invalid/download','10000000-0000-4000-8000-000000000002','pending'),
('40000000-0000-4000-8000-000000000012','30000000-0000-4000-8000-000000000001','android','external_file','https://example.invalid/version','10000000-0000-4000-8000-000000000002','pending');
insert into public.app_download_sources(id,app_id,platform,source_type,storage_path,created_by,status) values
('40000000-0000-4000-8000-000000000013','30000000-0000-4000-8000-000000000012','android','hosted_file','synthetic/trust.apk','10000000-0000-4000-8000-000000000002','pending');
insert into public.app_reports(id,app_id,reporter_id,reason,details) values
('60000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','broken_link','Sensitive report test');

do $$
declare admin uuid:='10000000-0000-4000-8000-000000000001';dev uuid:='10000000-0000-4000-8000-000000000002';worker uuid:='10000000-0000-4000-8000-000000000003';dev_id uuid:='20000000-0000-4000-8000-000000000001';
 app uuid:='30000000-0000-4000-8000-000000000001'; pending uuid:='30000000-0000-4000-8000-000000000011'; hosted uuid:='30000000-0000-4000-8000-000000000012';
 source uuid:='40000000-0000-4000-8000-000000000012'; cat uuid:='50000000-0000-4000-8000-000000000001'; report uuid:='60000000-0000-4000-8000-000000000001';
 selection jsonb; denied boolean;
begin
  select jsonb_build_array(jsonb_build_object('id',id,'status',status,'updated_at',updated_at)) into selection from public.apps where id=app;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',worker::text,true);
  denied:=false;begin perform public.set_store_staff(worker,array['reports']);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'self grant allowed';end if;
  denied:=false;begin perform public.staff_reports();exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'unassigned report read';end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  perform public.set_store_staff(worker,array['reports','categories']);
  perform set_config('request.jwt.claim.sub',worker::text,true);
  if jsonb_array_length(public.staff_reports())<>1 or public.staff_reports()::text like '%reporter_id%' then raise exception 'report scope incorrect';end if;
  perform public.staff_report_status(report,'open','resolved');
  perform public.admin_bulk_apps('category_add',selection,cat);
  if (public.staff_catalog()->'apps')::text like '%submitted_by%' then raise exception 'staff catalog leaked private fields';end if;
  denied:=false;begin perform public.admin_bulk_apps('archive',selection,null);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'category employee archived app';end if;
  if exists(select 1 from public.admin_activity) then raise exception 'staff audit visibility';end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  if not exists(select 1 from public.app_reports where id=report and status='resolved')
    or not exists(select 1 from public.apps where id=app and category_id=cat and status='published')
    or not exists(select 1 from public.admin_activity where actor_id=worker and entity='app_reports' and next_status='resolved')
    then raise exception 'staff operations or audit not recorded';end if;
  perform public.set_store_staff(worker,array[]::text[]);
  perform set_config('request.jwt.claim.sub',worker::text,true);
  denied:=false;begin perform public.staff_catalog();exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'revoked staff allowed';end if;
  perform set_config('request.jwt.claim.sub',dev::text,true);
  denied:=false;begin perform public.trusted_publish_app(pending);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'untrusted developer published';end if;
  denied:=false;begin perform public.set_developer_trust(dev_id,true,true);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'developer self trusted';end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  perform public.set_developer_trust(dev_id,true,true);
  perform set_config('request.jwt.claim.sub',dev::text,true);
  perform public.trusted_publish_app(pending);
  perform public.trusted_publish_source(source);
  denied:=false;begin perform public.trusted_publish_app(hosted);exception when raise_exception then if sqlerrm<>'hosted_requires_review' then raise;end if;denied:=true;end;
  if not denied then raise exception 'hosted direct published';end if;
  denied:=false;begin perform public.trusted_publish_source('40000000-0000-4000-8000-000000000013');exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'pending hosted source published';end if;
  perform set_config('request.jwt.claim.sub',worker::text,true);
  denied:=false;begin perform public.trusted_publish_source(source);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'cross-owner source allowed';end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  if not exists(select 1 from public.apps where id=pending and status='published')
     or not exists(select 1 from public.app_download_sources where id=source and status='published')
     or not exists(select 1 from public.admin_activity where actor_id=dev and entity='apps' and next_status='published')
     or not exists(select 1 from public.developer_directory where id=dev_id and is_verified)
     then raise exception 'trusted publication or audit failed';end if;
  denied:=false;begin delete from public.admin_activity;exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'admin audit delete allowed';end if;
  update public.developers set status='suspended' where id=dev_id;
  if exists(select 1 from public.developers where id=dev_id and (is_trusted or is_verified)) or exists(select 1 from public.developer_directory where id=dev_id) then raise exception 'suspension did not revoke trust';end if;
  perform set_config('request.jwt.claim.sub','',true);
  execute 'reset role';execute 'set local role anon';
  denied:=false;begin perform public.staff_catalog();exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'anonymous staff RPC allowed';end if;
  execute 'reset role';
  raise notice 'staff, trust, audit assertions passed';
end $$;
rollback;
