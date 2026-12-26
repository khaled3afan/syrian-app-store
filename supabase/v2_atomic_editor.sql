-- Preview-only migration: run after all previous v2 migrations.
begin;
-- Pure URL validator already exists; grant only this non-sensitive helper.
grant execute on function private.public_link(text) to authenticated;
create function private.catalog_ready(p_app_id uuid) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.app_platforms p where p.app_id=p_app_id)
    and not exists(select 1 from public.app_platforms p where p.app_id=p_app_id and not
      (case p.platform
        when 'web' then private.public_link(p.website_url)
        when 'ios' then private.public_link(p.store_url)
        when 'android' then private.public_link(p.store_url) or exists(
          select 1 from public.app_download_sources s where s.app_id=p_app_id and s.platform='android' and s.status='published' and
          ((s.source_type='external_file' and private.public_link(s.external_url)) or
           (s.source_type='hosted_file' and nullif(s.storage_path,'') is not null and s.storage_deleted_at is null)))
        else false end))
$$;
revoke all on function private.catalog_ready(uuid) from public,anon;
grant execute on function private.catalog_ready(uuid) to authenticated;
-- This also covers bulk and trusted publication; existing published rows are not retroactively modified.
create function private.guard_catalog_publication() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.status='published' and current_user='authenticated' then raise exception 'catalog_create_draft_first'; end if;
  return new;
 end if;
 if new.status='published' and old.status<>'published' and not private.catalog_ready(new.id) then
   raise exception 'catalog_missing_download';
 end if;
 return new;
end $$;
revoke all on function private.guard_catalog_publication() from public,anon,authenticated;
create trigger guard_catalog_publication before insert or update of status on public.apps
for each row execute function private.guard_catalog_publication();

create function public.admin_publish_catalog_app(p_app_id uuid,p_expected_status text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare current_app public.apps%rowtype;
begin
 if not coalesce(private.is_current_user_admin(),false) then raise exception using errcode='42501',message='admin_required'; end if;
 select * into current_app from public.apps where id=p_app_id for update;
 if not found or current_app.status::text is distinct from p_expected_status or current_app.status not in ('draft','pending','archived') then raise exception 'catalog_stale'; end if;
 if current_app.status='pending' then
   update public.app_download_sources set status='published',published_at=now()
     where app_id=p_app_id and status='pending' and source_type='external_file' and private.public_link(external_url)
       and exists(select 1 from public.app_platforms p where p.app_id=p_app_id and p.platform=app_download_sources.platform);
   update public.app_versions set status='published',published_at=now()
     where app_id=p_app_id and status='pending' and source_type in ('official_url','external_apk') and private.public_link(external_url);
 end if;
 if not private.catalog_ready(p_app_id) then raise exception 'catalog_missing_download'; end if;
 update public.apps set status='published',reviewed_at=now(),rejection_reason=null where id=p_app_id;
 return p_app_id;
end $$;
revoke all on function public.admin_publish_catalog_app(uuid,text) from public,anon;
grant execute on function public.admin_publish_catalog_app(uuid,text) to authenticated;

create function public.admin_save_catalog_app(p_app_id uuid,p_expected_updated_at timestamptz,p_fields jsonb,p_categories uuid[],p_tags uuid[],p_platforms jsonb,p_screenshots jsonb) returns uuid
language plpgsql security invoker set search_path='' as $$
declare current_app public.apps%rowtype; fields public.apps%rowtype; platform_count integer; primary_platform text;
begin
 if not coalesce(private.is_current_user_admin(),false) then raise exception using errcode='42501',message='admin_required'; end if;
 select * into current_app from public.apps where id=p_app_id for update;
 if not found or p_expected_updated_at is null or current_app.updated_at is distinct from p_expected_updated_at then raise exception 'catalog_stale'; end if;
 if jsonb_typeof(p_fields) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_fields) k where k not in ('name','tagline','description','icon_url','icon_original_url','website_url','privacy_policy_url','original_developer_name','related_app_ids')) then raise exception 'catalog_invalid_fields'; end if;
 fields:=jsonb_populate_record(null::public.apps,p_fields);
 if nullif(btrim(fields.name),'') is null or fields.description is null or p_categories is null or p_tags is null
    or cardinality(p_categories)<>(select count(distinct x) from unnest(p_categories) x)
    or cardinality(p_tags)<>(select count(distinct x) from unnest(p_tags) x) then raise exception 'catalog_invalid_fields'; end if;
 if jsonb_typeof(p_platforms) is distinct from 'array' then raise exception 'catalog_invalid_platforms'; end if;
 platform_count:=jsonb_array_length(p_platforms);
 if platform_count not between 1 and 3 or (select count(distinct p.platform) from jsonb_to_recordset(p_platforms) p(platform text))<>platform_count
   or exists(select 1 from jsonb_to_recordset(p_platforms) p(platform text,store_url text,website_url text)
      where p.platform not in ('android','ios','web') or (p.platform='web' and not private.public_link(p.website_url)) or (p.platform='ios' and not private.public_link(p.store_url))
         or (p.platform='android' and p.store_url is not null and not private.public_link(p.store_url)))
 then raise exception 'catalog_invalid_platforms'; end if;
 if p_screenshots is not null then
   if jsonb_typeof(p_screenshots) is distinct from 'array' or jsonb_array_length(p_screenshots)>20
     or exists(select 1 from jsonb_to_recordset(p_screenshots) s(image_url text,original_url text) where not private.public_link(s.image_url) or (s.original_url is not null and not private.public_link(s.original_url)))
   then raise exception 'catalog_invalid_gallery'; end if;
 end if;
 select p.platform into primary_platform from jsonb_to_recordset(p_platforms) p(platform text) limit 1;
 update public.apps set name=fields.name,tagline=fields.tagline,description=fields.description,icon_url=fields.icon_url,
   icon_original_url=case when p_fields?'icon_original_url' then fields.icon_original_url else current_app.icon_original_url end,
   website_url=fields.website_url,privacy_policy_url=fields.privacy_policy_url,original_developer_name=fields.original_developer_name,
   related_app_ids=case when p_fields?'related_app_ids' then fields.related_app_ids else current_app.related_app_ids end,
   category_id=p_categories[1],platform=case when platform_count>1 then 'multi' else primary_platform end
   where id=p_app_id;
 delete from public.app_categories where app_id=p_app_id;
 insert into public.app_categories(app_id,category_id) select p_app_id,x from unnest(p_categories) x;
 delete from public.app_tags where app_id=p_app_id;
 insert into public.app_tags(app_id,tag_id) select p_app_id,x from unnest(p_tags) x;
 -- Preserve IDs for existing platform records.
 insert into public.app_platforms(app_id,platform,store_url,website_url)
   select p_app_id,p.platform,p.store_url,p.website_url from jsonb_to_recordset(p_platforms) p(platform text,store_url text,website_url text)
   on conflict(app_id,platform) do update set store_url=excluded.store_url,website_url=excluded.website_url;
 delete from public.app_platforms where app_id=p_app_id and platform not in(select p.platform from jsonb_to_recordset(p_platforms) p(platform text));
 if p_screenshots is not null then
   delete from public.app_screenshots where app_id=p_app_id;
   insert into public.app_screenshots(app_id,image_url,original_url,alt_text,sort_order)
     select p_app_id,s.value->>'image_url',s.value->>'original_url',fields.name,(s.ordinality-1)::integer
     from jsonb_array_elements(p_screenshots) with ordinality s(value,ordinality);
 end if;
 if current_app.status='published' and not private.catalog_ready(p_app_id) then raise exception 'catalog_missing_download'; end if;
 return p_app_id;
end $$;
revoke all on function public.admin_save_catalog_app(uuid,timestamptz,jsonb,uuid[],uuid[],jsonb,jsonb) from public,anon;
grant execute on function public.admin_save_catalog_app(uuid,timestamptz,jsonb,uuid[],uuid[],jsonb,jsonb) to authenticated;
commit;
