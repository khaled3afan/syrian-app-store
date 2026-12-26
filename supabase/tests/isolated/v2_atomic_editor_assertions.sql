begin;
insert into public.categories(id,name_ar,slug) values('50000000-0000-4000-8000-000000000041','Atomic category','atomic-category');
insert into public.app_categories(app_id,category_id) values('30000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000041');
do $$
declare
 app uuid:='30000000-0000-4000-8000-000000000001';
 draft uuid:='30000000-0000-4000-8000-000000000002';
 cat uuid:='50000000-0000-4000-8000-000000000041';
 admin uuid:='10000000-0000-4000-8000-000000000001';
 ordinary uuid:='10000000-0000-4000-8000-000000000003';
 baseline timestamptz;
 fields jsonb:='{"name":"Atomic saved","description":"New description"}';
 links jsonb:='[{"platform":"android","store_url":"https://example.invalid/new"}]';
 gallery jsonb:='[{"image_url":"https://example.invalid/new.png","original_url":"https://example.invalid/original.png"}]';
 denied boolean; old_platform_id uuid;
begin
 select updated_at into baseline from public.apps where id=app;
 select id into old_platform_id from public.app_platforms where app_id=app and platform='android';
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',ordinary::text,true);
 begin perform public.admin_save_catalog_app(app,baseline,fields,array[cat],'{}',links,gallery); raise exception 'unauthorized edit accepted'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',admin::text,true);
 begin perform public.admin_save_catalog_app(app,baseline,fields,array[cat],array['50000000-0000-4000-8000-000000000099'::uuid],links,gallery); raise exception 'invalid tag accepted'; exception when foreign_key_violation then null; end;
 if not exists(select 1 from public.apps where id=app and name='Synthetic fixture')
   or not exists(select 1 from public.app_categories where app_id=app and category_id=cat)
   or not exists(select 1 from public.app_platforms where id=old_platform_id and store_url='https://play.google.com/store/apps/details?id=example.synthetic')
   or not exists(select 1 from public.app_screenshots where app_id=app and image_url='https://example.invalid/shot.png') then raise exception 'atomic rollback lost data'; end if;
 begin perform public.admin_save_catalog_app(app,baseline-interval '1 second',fields,array[cat],'{}',links,gallery); raise exception 'stale accepted'; exception when raise_exception then if sqlerrm<>'catalog_stale' then raise; end if; end;
 if public.admin_save_catalog_app(app,baseline,fields,array[cat],'{}',links,gallery)<>app then raise exception 'missing confirmation'; end if;
 if not exists(select 1 from public.apps where id=app and name='Atomic saved' and status='published' and category_id=cat)
   or not exists(select 1 from public.app_platforms where id=old_platform_id and store_url='https://example.invalid/new')
   or not exists(select 1 from public.app_screenshots where app_id=app and original_url='https://example.invalid/original.png')
   then raise exception 'atomic save missing data'; end if;
 begin perform public.admin_publish_catalog_app(draft,'draft'); raise exception 'invalid draft published'; exception when raise_exception then if sqlerrm<>'catalog_missing_download' then raise;end if;end;
 begin update public.apps set status='published' where id=draft; raise exception 'direct incomplete publication accepted';exception when raise_exception then if sqlerrm<>'catalog_missing_download' then raise;end if;end;
 insert into public.app_platforms(app_id,platform,store_url) values(draft,'android',null);
 insert into public.app_download_sources(app_id,platform,source_type,storage_path,created_by,status) values(draft,'android','hosted_file','synthetic/atomic-pending.apk',admin,'pending');
 begin perform public.admin_publish_catalog_app(draft,'draft'); raise exception 'unpublished hosted accepted';exception when raise_exception then if sqlerrm<>'catalog_missing_download' then raise;end if;end;
 update public.app_platforms set store_url='https://example.invalid/draft' where app_id=draft;
 if public.admin_publish_catalog_app(draft,'draft')<>draft then raise exception 'valid draft not published';end if;
 if not exists(select 1 from public.apps where id=draft and status='published') or not exists(select 1 from public.app_download_sources where app_id=draft and status='pending') then raise exception 'publication altered pending APK';end if;
end $$;
rollback;
