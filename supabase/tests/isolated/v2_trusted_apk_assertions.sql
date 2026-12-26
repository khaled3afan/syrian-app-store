-- Synthetic key only, rolled back with all fixtures.
begin;
insert into private.apk_worker_key(secret) values(decode(repeat('ab',32),'hex'));
insert into public.apps(id,name,slug,description,submitted_by,developer_id,listing_source,status) values
('30000000-0000-4000-8000-000000000021','Hosted trust new','hosted-trust-new','Synthetic','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','developer','pending');
insert into public.app_platforms(app_id,platform,store_url) values('30000000-0000-4000-8000-000000000021','android',null);
insert into public.app_download_sources(id,app_id,platform,source_type,storage_path,created_by,status) values
('40000000-0000-4000-8000-000000000021','30000000-0000-4000-8000-000000000021','android','hosted_file','10000000-0000-4000-8000-000000000002/30000000-0000-4000-8000-000000000021/r2/40000000-0000-4000-8000-000000000021.apk','10000000-0000-4000-8000-000000000002','pending'),
('40000000-0000-4000-8000-000000000022','30000000-0000-4000-8000-000000000021','android','hosted_file','10000000-0000-4000-8000-000000000002/30000000-0000-4000-8000-000000000021/r2/40000000-0000-4000-8000-000000000022.apk','10000000-0000-4000-8000-000000000002','pending');
do $$
declare admin uuid:='10000000-0000-4000-8000-000000000001';dev uuid:='10000000-0000-4000-8000-000000000002';other uuid:='10000000-0000-4000-8000-000000000003';
 dev_id uuid:='20000000-0000-4000-8000-000000000001'; app uuid:='30000000-0000-4000-8000-000000000021';
 first uuid:='40000000-0000-4000-8000-000000000021';second uuid:='40000000-0000-4000-8000-000000000022';
 path1 text;path2 text;expiry bigint:=floor(extract(epoch from clock_timestamp()))::bigint+60;
 nonce1 uuid:=gen_random_uuid();nonce2 uuid:=gen_random_uuid();nonce3 uuid:=gen_random_uuid();expired_nonce uuid:=gen_random_uuid();
 mac1 text;mac2 text;mac3 text;expired_mac text;denied boolean;result jsonb;
begin
  select storage_path into path1 from public.app_download_sources where id=first;
  select storage_path into path2 from public.app_download_sources where id=second;
  mac1:=encode(public.hmac(convert_to(concat_ws('|','publish',dev,app,first,path1,12345,expiry,nonce1),'UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex');
  mac2:=encode(public.hmac(convert_to(concat_ws('|','publish',dev,app,second,path2,23456,expiry,nonce2),'UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex');
  mac3:=encode(public.hmac(convert_to(concat_ws('|','cleanup',dev,app,first,path1,0,expiry,nonce3),'UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex');
  expired_mac:=encode(public.hmac(convert_to(concat_ws('|','publish',dev,app,first,path1,12345,expiry-120,expired_nonce),'UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',dev::text,true);
  denied:=false;begin perform public.trusted_publish_hosted_apk(app,first,path1,12345,expiry,nonce1,mac1);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'untrusted hosted published';end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  perform public.set_developer_trust(dev_id,true,true);
  perform set_config('request.jwt.claim.sub',dev::text,true);
  denied:=false;begin perform public.trusted_publish_hosted_apk(app,first,path1,12345,expiry,nonce1,repeat('0',64));exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'forged worker proof allowed';end if;
  denied:=false;begin perform public.trusted_publish_hosted_apk(app,first,path1,12346,expiry,nonce1,mac1);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'wrong size proof accepted';end if;
  denied:=false;begin perform public.trusted_publish_hosted_apk(app,first,path1,12345,expiry-120,expired_nonce,expired_mac);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'expired proof accepted';end if;
  perform set_config('request.jwt.claim.sub',other::text,true);
  denied:=false;begin perform public.trusted_publish_hosted_apk(app,first,path1,12345,expiry,nonce1,mac1);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'cross-owner proof accepted';end if;
  perform set_config('request.jwt.claim.sub',dev::text,true);
  result:=public.trusted_publish_hosted_apk(app,first,path1,12345,expiry,nonce1,mac1);
  if result->>'published_id'<>first::text or not exists(select 1 from public.apps where id=app and status='published') then raise exception 'new app not published';end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  update public.apps set primary_download_key='source:'||first where id=app;
  perform set_config('request.jwt.claim.sub',dev::text,true);
  denied:=false;begin perform public.trusted_publish_hosted_apk(app,second,path2,23456,expiry,nonce2,repeat('0',64));exception when insufficient_privilege then denied:=true;end;
  if not denied or not exists(select 1 from public.app_download_sources where id=first and status='published') then raise exception 'failed replacement lost old';end if;
  result:=public.trusted_publish_hosted_apk(app,second,path2,23456,expiry,nonce2,mac2);
  if result->>'published_id'<>second::text or jsonb_array_length(result->'retired')<>1 or not exists(select 1 from public.apps where id=app and primary_download_key='source:'||second) then raise exception 'replacement or preference failed';end if;
  denied:=false;begin perform public.trusted_mark_apk_deleted(app,first,path1,expiry,nonce3,repeat('0',64));exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'fake deletion marked';end if;
  perform public.trusted_mark_apk_deleted(app,first,path1,expiry,nonce3,mac3);
  denied:=false;begin perform public.trusted_mark_apk_deleted(app,first,path1,expiry,nonce3,mac3);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'replayed receipt accepted';end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  if not exists(select 1 from public.app_download_sources where id=first and status='archived' and storage_deleted_at is not null)
    or not exists(select 1 from public.app_download_sources where id=second and status='published' and apk_size_bytes=23456 and reviewed_at is null)
    then raise exception 'history, size or review state invalid';end if;
  delete from public.app_download_sources where id=first;
  denied:=false;begin insert into public.app_download_sources(app_id,platform,source_type,storage_path,created_by,status) values(app,'android','hosted_file',path1,admin,'pending');exception when raise_exception then if sqlerrm<>'retired_r2_path' then raise;end if;denied:=true;end;
  if not denied then raise exception 'retired path reused after record delete';end if;
  perform public.set_developer_trust(dev_id,true,false);
  perform set_config('request.jwt.claim.sub',dev::text,true);
  denied:=false;begin perform public.trusted_publish_hosted_apk(app,second,path2,23456,expiry,nonce2,mac2);exception when insufficient_privilege then denied:=true;end;
  if not denied then raise exception 'revoked trust accepted';end if;
  execute 'reset role';
  raise notice 'trusted APK proof, replacement, cleanup and tombstone assertions passed';
end $$;
rollback;
