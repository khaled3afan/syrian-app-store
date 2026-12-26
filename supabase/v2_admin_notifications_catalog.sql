-- Manager-only actionable inbox and portable catalog export/import.
begin;
create table private.admin_notice_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  notice_key text not null,
  read_at timestamptz not null default now(),
  primary key(user_id,notice_key)
);
alter table private.admin_notice_reads enable row level security;
revoke all on private.admin_notice_reads from public,anon,authenticated;

create function private.admin_notice_items()
returns table(notice_key text,kind text,title text,tab text,created_at timestamptz)
language sql stable set search_path='' as $$
  select 'app:'||a.id,'app',a.name,'requests',a.created_at from public.apps a where a.status='pending'
  union all select 'developer:'||d.id,'developer','طلب اعتماد مطور','developers',d.created_at from public.developers d where d.status='pending'
  union all select 'source:'||s.id,'source',a.name,'requests',s.created_at from public.app_download_sources s join public.apps a on a.id=s.app_id where s.status='pending'
  union all select 'version:'||v.id,'version',a.name,'requests',v.created_at from public.app_versions v join public.apps a on a.id=v.app_id where v.status='pending'
  union all select 'change:'||c.id,'change',a.name,'requests',c.created_at from public.app_change_requests c join public.apps a on a.id=c.app_id where c.status='pending'
  union all select 'transfer:'||t.id,'transfer',a.name,'requests',t.created_at from public.app_transfer_requests t join public.apps a on a.id=t.app_id where t.status='pending'
  union all select 'report:'||r.id,'report',a.name,'reports',r.created_at from public.app_reports r join public.apps a on a.id=r.app_id where r.status in ('open','reviewing')
$$;
revoke all on function private.admin_notice_items() from public,anon,authenticated;

create function public.admin_notice_feed(p_seen text[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; actor uuid:=auth.uid();
begin
  if not coalesce(private.is_current_user_admin(),false) then raise exception using errcode='42501',message='admin_required'; end if;
  if p_seen is null or cardinality(p_seen)>100 then raise exception 'invalid_notice_selection'; end if;
  insert into private.admin_notice_reads(user_id,notice_key)
    select actor,n.notice_key from private.admin_notice_items() n where n.notice_key=any(p_seen) on conflict do nothing;
  with feed as materialized (
    select n.*, (r.notice_key is not null) as is_read from private.admin_notice_items() n
    left join private.admin_notice_reads r on r.user_id=actor and r.notice_key=n.notice_key
  ), recent as (
    select * from feed order by is_read,created_at desc,notice_key limit 100
  )
  select jsonb_build_object('unread',(select count(*) from feed where not is_read),
    'total',(select count(*) from feed),'as_of',now(),'items',coalesce((select jsonb_agg(to_jsonb(recent) order by is_read,created_at desc,notice_key) from recent),'[]'::jsonb))
    into result;
  return result;
end $$;
revoke all on function public.admin_notice_feed(text[]) from public,anon;
grant execute on function public.admin_notice_feed(text[]) to authenticated;

-- Single snapshot: explicit allowlist, no accounts, contact data, receipts, keys,
-- review evidence or auth data. Includes file references, NOT object contents.
create function public.admin_catalog_export()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not coalesce(private.is_current_user_admin(),false) then raise exception using errcode='42501',message='admin_required'; end if;
  select jsonb_build_object(
    'format','syrian-app-store/catalog','version',1,'exported_at',now(),
    'categories',coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order,c.slug) from (select id,name_ar,slug,icon,sort_order,is_active,parent_id from public.categories) c),'[]'::jsonb),
    'tags',coalesce((select jsonb_agg(to_jsonb(t) order by t.slug) from (select id,name,slug,is_active from public.tags) t),'[]'::jsonb),
    'home_settings',(select config from public.store_home_settings where id=1),
    'promotions',coalesce((select jsonb_agg(to_jsonb(p) order by p.id) from (select id,app_id,placement,sort_order,starts_at,ends_at,is_active from public.promoted_apps) p),'[]'::jsonb),
    'apps',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'name',a.name,'slug',a.slug,'tagline',a.tagline,'description',a.description,'platform',a.platform,
      'original_developer_name',a.original_developer_name,'status',a.status,'listing_source',a.listing_source,
      'icon_url',a.icon_url,'icon_original_url',a.icon_original_url,'website_url',a.website_url,'privacy_policy_url',a.privacy_policy_url,
      'is_featured',a.is_featured,'primary_download_key',a.primary_download_key,'related_app_ids',to_jsonb(a)->'related_app_ids',
      'category_slugs',coalesce((select jsonb_agg(c.slug order by (c.id=a.category_id) desc nulls last,c.slug) from public.categories c where c.id=a.category_id or exists(select 1 from public.app_categories l where l.app_id=a.id and l.category_id=c.id)),'[]'::jsonb),
      'tag_ids',coalesce((select jsonb_agg(t.tag_id order by t.tag_id) from public.app_tags t where t.app_id=a.id),'[]'::jsonb),
      'platforms',coalesce((select jsonb_agg(to_jsonb(p) order by p.platform) from (select platform,store_url,website_url from public.app_platforms where app_id=a.id) p),'[]'::jsonb),
      'screenshots',coalesce((select jsonb_agg(to_jsonb(s) order by s.sort_order,s.id) from (select id,image_url,original_url,alt_text,sort_order from public.app_screenshots where app_id=a.id) s),'[]'::jsonb),
      'sources',coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from (select id,platform,source_type,label,external_url,storage_path,version_name,release_notes,status,storage_deleted_at,apk_size_bytes,apk_package_name,apk_version_name,apk_version_code,apk_min_sdk from public.app_download_sources where app_id=a.id) s),'[]'::jsonb),
      'versions',coalesce((select jsonb_agg(to_jsonb(v) order by v.id) from (select id,version_name,release_notes,min_android,source_type,external_url,storage_path,file_size_bytes,status from public.app_versions where app_id=a.id) v),'[]'::jsonb)
    ) order by a.slug) from public.apps a),'[]'::jsonb)
  ) into result;
  if octet_length(result::text)>10000000 then raise exception 'catalog_export_too_large'; end if;
  return result;
end $$;
revoke all on function public.admin_catalog_export() from public,anon;
grant execute on function public.admin_catalog_export() to authenticated;

-- A portable import creates NEW admin drafts only. It never restores permissions,
-- object paths, media, sources, version history, IDs, status or store settings.
create function public.admin_catalog_import(p_apps jsonb,p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; platform_row jsonb; ref jsonb; n text; s text; reason text; missing jsonb;
  output jsonb:='[]'::jsonb; seen_names text[]:='{}'; seen_slugs text[]:='{}'; app_id uuid; cat_id uuid;
  primary_cat uuid; applied integer:=0; blocked integer:=0; platform_names text[]; platform_value text;
begin
  if not coalesce(private.is_current_user_admin(),false) then raise exception using errcode='42501',message='admin_required'; end if;
  if p_apply is null or jsonb_typeof(p_apps) is distinct from 'array' or octet_length(p_apps::text)>1500000 then raise exception 'invalid_catalog_batch'; end if;
  if jsonb_array_length(p_apps) not between 1 and 50 then raise exception 'invalid_catalog_batch'; end if;
  if p_apply then
    -- Brief table lock guarantees preview revalidation within an atomic insert-only batch.
    lock table public.apps in share row exclusive mode;
    lock table public.categories in share mode;
  end if;
  for item in select value from jsonb_array_elements(p_apps) loop
    n:=btrim(item->>'name'); s:=item->>'slug'; reason:=null; missing:='[]'::jsonb;
    if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'name') is distinct from 'string'
      or jsonb_typeof(item->'slug') is distinct from 'string' or jsonb_typeof(item->'description') is distinct from 'string'
      or n is null or char_length(n) not between 1 and 200 or private.app_name_key(n)='' or char_length(s) not between 1 and 160
      or s !~ '^[a-z0-9ء-ي][a-z0-9_ء-ي]*([.-][a-z0-9ء-ي][a-z0-9_ء-ي]*)*$'
      or coalesce(char_length(item->>'description'),0)>20000
      or (item ? 'tagline' and jsonb_typeof(item->'tagline') not in ('string','null'))
      or (item ? 'original_developer_name' and jsonb_typeof(item->'original_developer_name') not in ('string','null'))
      or coalesce(char_length(item->>'tagline'),0)>500
      or coalesce(char_length(item->>'original_developer_name'),0)>200
      or jsonb_typeof(item->'platforms') is distinct from 'array' or jsonb_typeof(item->'category_slugs') is distinct from 'array'
      or coalesce(item->>'platform','') not in ('android','ios','web','multi')
    then reason:='invalid'; 
    elsif jsonb_array_length(item->'platforms')>3 or jsonb_array_length(item->'category_slugs')>30 then reason:='invalid';
    elsif lower(s)=any(seen_slugs) or private.app_name_key(n)=any(seen_names) then reason:='duplicate_batch';
    elsif exists(select 1 from public.apps a where lower(a.slug)=lower(s) or private.app_name_key(a.name)=private.app_name_key(n)) then reason:='existing';
    end if;
    if reason is null then
      platform_names:='{}';
      for platform_row in select value from jsonb_array_elements(item->'platforms') loop
        platform_value:=platform_row->>'platform';
        if jsonb_typeof(platform_row) is distinct from 'object' or platform_value is null or platform_value not in ('android','ios','web') or platform_value=any(platform_names)
          or exists(select 1 from jsonb_each(case when jsonb_typeof(platform_row)='object' then platform_row else '{}'::jsonb end) e where e.key in ('store_url','website_url') and e.value<>'null'::jsonb and (jsonb_typeof(e.value)<>'string' or char_length(e.value#>>'{}')>2048 or not private.public_link(e.value#>>'{}') or (e.value#>>'{}') ~ '[[:cntrl:]]' or strpos(e.value#>>'{}',chr(92))>0))
        then reason:='invalid'; exit; end if;
        platform_names:=array_append(platform_names,platform_value);
      end loop;
      if exists(select 1 from jsonb_array_elements(item->'category_slugs') x where jsonb_typeof(x)<>'string' or char_length(x#>>'{}')>160) then reason:='invalid'; end if;
      if reason is null then
        select coalesce(jsonb_agg(x), '[]'::jsonb) into missing from jsonb_array_elements_text(item->'category_slugs') x where not exists(select 1 from public.categories c where c.slug=x and c.is_active);
      end if;
    end if;
    if n is not null then seen_names:=array_append(seen_names,private.app_name_key(n)); end if;
    if s is not null then seen_slugs:=array_append(seen_slugs,lower(s)); end if;
    if reason is not null then blocked:=blocked+1; end if;
    output:=output||jsonb_build_array(jsonb_build_object('slug',s,'name',n,'reason',reason,'missing_categories',missing));
  end loop;
  if p_apply then
    if blocked<>0 then raise exception 'catalog_import_conflict'; end if;
    for item in select value from jsonb_array_elements(p_apps) loop
      app_id:=gen_random_uuid(); primary_cat:=null;
      select c.id into primary_cat from jsonb_array_elements_text(item->'category_slugs') with ordinality x(slug,ord) join public.categories c on c.slug=x.slug and c.is_active order by x.ord limit 1;
      insert into public.apps(id,name,slug,tagline,description,platform,status,listing_source,submitted_by,original_developer_name,category_id)
      values(app_id,btrim(item->>'name'),item->>'slug',nullif(item->>'tagline',''),item->>'description',item->>'platform','draft','admin',auth.uid(),nullif(item->>'original_developer_name',''),primary_cat);
      insert into public.app_categories(app_id,category_id)
      select app_id,c.id from public.categories c where c.is_active and c.slug in (select value from jsonb_array_elements_text(item->'category_slugs'));
      insert into public.app_platforms(app_id,platform,store_url,website_url)
      select app_id,p->>'platform',p->>'store_url',p->>'website_url' from jsonb_array_elements(item->'platforms') p;
      applied:=applied+1;
    end loop;
  end if;
  return jsonb_build_object('items',output,'blocked',blocked,'applied',applied);
end $$;
revoke all on function public.admin_catalog_import(jsonb,boolean) from public,anon;
grant execute on function public.admin_catalog_import(jsonb,boolean) to authenticated;
commit;
