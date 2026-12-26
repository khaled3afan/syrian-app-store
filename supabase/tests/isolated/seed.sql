-- Fake data only, deliberately persists for dump/restore and v2 migration tests.
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','authenticated','authenticated','admin@example.invalid','{}','{}'),
 ('10000000-0000-4000-8000-000000000002','authenticated','authenticated','developer@example.invalid','{}','{}'),
 ('10000000-0000-4000-8000-000000000003','authenticated','authenticated','user@example.invalid','{}','{}');
update public.profiles set role='admin' where id='10000000-0000-4000-8000-000000000001';
insert into public.developers(id,user_id,full_name,status) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','Synthetic developer','approved');
insert into public.apps(id,name,slug,description,submitted_by,developer_id,listing_source,status,icon_url) values
 ('30000000-0000-4000-8000-000000000001','Synthetic fixture','synthetic-fixture','Synthetic description','10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','developer','published','https://example.invalid/icon.png'),
 ('30000000-0000-4000-8000-000000000002','Synthetic draft','synthetic-draft','Synthetic draft description','10000000-0000-4000-8000-000000000001',null,'admin','draft',null);
insert into public.app_platforms(app_id,platform,store_url) values
 ('30000000-0000-4000-8000-000000000001','android','https://play.google.com/store/apps/details?id=example.synthetic');
insert into public.app_screenshots(app_id,image_url,sort_order) values
 ('30000000-0000-4000-8000-000000000001','https://example.invalid/shot.png',0);
insert into public.app_download_sources(id,app_id,platform,source_type,storage_path,created_by,status,published_at) values
 ('40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','android','hosted_file','synthetic/old.apk','10000000-0000-4000-8000-000000000001','published',now()),
 ('40000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','android','hosted_file','synthetic/new.apk','10000000-0000-4000-8000-000000000001','pending',null),
 ('40000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001','android','hosted_file','synthetic/next.apk','10000000-0000-4000-8000-000000000001','pending',null);
