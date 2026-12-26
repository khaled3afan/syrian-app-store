-- Preview-only. Provision one 32-byte random shared secret privately at deployment.
-- No Supabase service-role key is needed in Cloudflare or the browser.
begin;
create table private.apk_worker_key (
  id boolean primary key default true check(id),
  secret bytea not null check(octet_length(secret)=32)
);
create table private.apk_worker_receipts (
  nonce uuid primary key,
  consumed_at timestamptz not null default now()
);
revoke all on private.apk_worker_key,private.apk_worker_receipts from public,anon,authenticated;

-- Retired R2 paths can never be reused, even if someone deletes the source/app row.
create table private.retired_r2_paths (
  path text primary key,
  source_id uuid not null,
  retired_at timestamptz not null default now()
);
revoke all on private.retired_r2_paths from public,anon,authenticated;
insert into private.retired_r2_paths(path,source_id)
select storage_path,id from public.app_download_sources where source_type='hosted_file' and status='archived' and storage_path ~* '^[0-9a-f-]{36}/[0-9a-f-]{36}/r2/[0-9a-f-]{36}\.apk$'
on conflict do nothing;
create function private.guard_retired_r2_path() returns trigger language plpgsql security definer set search_path='' as $$
declare previous_source uuid;
begin
  if new.source_type<>'hosted_file' or new.storage_path is null or new.storage_path !~* '^[0-9a-f-]{36}/[0-9a-f-]{36}/r2/[0-9a-f-]{36}\.apk$' then return new; end if;
  select source_id into previous_source from private.retired_r2_paths where path=new.storage_path;
  if found and (tg_op='INSERT' or previous_source<>new.id or new.status<>'archived') then raise exception 'retired_r2_path'; end if;
  if new.status='archived' then insert into private.retired_r2_paths(path,source_id) values(new.storage_path,new.id) on conflict do nothing; end if;
  return new;
end $$;
revoke all on function private.guard_retired_r2_path() from public,anon,authenticated;
create trigger guard_retired_r2_path before insert or update on public.app_download_sources for each row execute function private.guard_retired_r2_path();

-- HMAC binds the short-lived proof to one actor, application, source, path, size and purpose.
-- Locate pgcrypto in its actual extension schema (Supabase and the local fixture differ).
create function private.consume_apk_proof(p_purpose text,p_app uuid,p_source uuid,p_path text,p_size bigint,p_expiry bigint,p_nonce uuid,p_mac text)
returns void language plpgsql security definer set search_path='' as $$
declare k bytea; expected bytea; ext_schema text; payload text; now_epoch bigint:=floor(extract(epoch from clock_timestamp()))::bigint;
begin
  if auth.uid() is null or p_app is null or p_source is null or p_path is null or p_size is null or p_nonce is null
     or p_expiry is null or p_expiry<now_epoch or p_expiry>now_epoch+120 or p_mac is null or p_mac !~ '^[0-9a-f]{64}$'
     or p_purpose not in ('publish','cleanup') then raise exception using errcode='42501',message='worker_proof_invalid'; end if;
  select secret into k from private.apk_worker_key where id;
  if not found then raise exception using errcode='42501',message='worker_proof_unconfigured'; end if;
  select n.nspname into ext_schema from pg_catalog.pg_extension e join pg_catalog.pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto';
  if ext_schema is null then raise exception 'worker_crypto_unavailable'; end if;
  payload=concat_ws('|',p_purpose,auth.uid()::text,p_app::text,p_source::text,p_path,p_size::text,p_expiry::text,p_nonce::text);
  execute format('select %I.hmac($1,$2,$3)',ext_schema) into expected using convert_to(payload,'UTF8'),k,'sha256';
  if expected is distinct from decode(p_mac,'hex') then raise exception using errcode='42501',message='worker_proof_invalid'; end if;
  insert into private.apk_worker_receipts(nonce) values(p_nonce) on conflict do nothing;
  if not found then raise exception using errcode='42501',message='worker_proof_replayed'; end if;
end $$;
revoke all on function private.consume_apk_proof(text,uuid,uuid,text,bigint,bigint,uuid,text) from public,anon,authenticated;

create function public.trusted_publish_hosted_apk(p_app_id uuid,p_source_id uuid,p_path text,p_size bigint,p_expiry bigint,p_nonce uuid,p_mac text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target public.app_download_sources%rowtype; app_row public.apps%rowtype; retired jsonb;
begin
  select * into app_row from public.apps where id=p_app_id for update;
  if not found or app_row.status not in ('pending','published') or not private.trusted_owner(p_app_id)
     or (app_row.status='pending' and app_row.submitted_by is distinct from auth.uid()) then raise exception using errcode='42501',message='trusted_owner_required'; end if;
  select * into target from public.app_download_sources where id=p_source_id and app_id=p_app_id for update;
  if not found or target.source_type<>'hosted_file' or target.platform<>'android' or target.status<>'pending'
    or target.created_by is distinct from auth.uid() or target.storage_deleted_at is not null
    or p_path is distinct from target.storage_path or p_size is null or p_size<5 or p_size>200000000
    or p_path !~ ('^'||auth.uid()::text||'/'||p_app_id::text||'/r2/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.apk$')
    or not exists(select 1 from public.app_platforms p where p.app_id=p_app_id and p.platform='android')
  then raise exception 'trusted_apk_unavailable'; end if;
  if app_row.status='pending' and exists(select 1 from public.app_platforms p where p.app_id=p_app_id and
      ((p.platform='ios' and not private.public_link(p.store_url)) or (p.platform='web' and not private.public_link(p.website_url))))
    then raise exception 'missing_download'; end if;
  perform private.consume_apk_proof('publish',p_app_id,p_source_id,p_path,p_size,p_expiry,p_nonce,p_mac);
  with retired_rows as (
    update public.app_download_sources set status='archived'
      where app_id=p_app_id and source_type='hosted_file' and status='published' and id<>p_source_id
    returning id,storage_path,status,storage_deleted_at
  ) select coalesce(jsonb_agg(to_jsonb(retired_rows)),'[]'::jsonb) into retired from retired_rows;
  update public.app_download_sources set status='published',published_at=now(),apk_size_bytes=p_size,
    reviewed_sha256=null,reviewed_signature_sha256=null,review_note=null,reviewed_at=null where id=p_source_id;
  if exists(select 1 from jsonb_array_elements(retired) r where app_row.primary_download_key='source:'||(r->>'id')) then
    update public.apps set primary_download_key='source:'||p_source_id::text where id=p_app_id;
  end if;
  if app_row.status='pending' then
    update public.app_download_sources set status='published',published_at=now()
    where app_id=p_app_id and source_type='external_file' and status='pending' and created_by=auth.uid() and private.public_link(external_url);
    update public.apps set status='published',reviewed_at=now(),rejection_reason=null,is_featured=false where id=p_app_id;
  end if;
  return jsonb_build_object('published_id',p_source_id,'retired',retired);
end $$;
revoke all on function public.trusted_publish_hosted_apk(uuid,uuid,text,bigint,bigint,uuid,text) from public,anon;
grant execute on function public.trusted_publish_hosted_apk(uuid,uuid,text,bigint,bigint,uuid,text) to authenticated;

-- A trusted publication may move an existing primary preference to its replacement.
-- Direct authenticated updates cannot use this exception.
create or replace function public.guard_primary_download_key() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.primary_download_key is not null and not private.is_current_user_admin() then raise exception 'Administrator required'; end if;
  elsif new.primary_download_key is distinct from old.primary_download_key and not private.is_current_user_admin() then
    if current_user::text is distinct from (
      select pg_get_userbyid(p.proowner) from pg_catalog.pg_proc p where p.oid=to_regprocedure('public.trusted_publish_hosted_apk(uuid,uuid,text,bigint,bigint,uuid,text)')
    ) then raise exception 'Administrator required'; end if;
    if not private.trusted_owner(new.id) or not exists(select 1 from public.app_download_sources s where s.app_id=new.id and s.status='archived' and s.source_type='hosted_file' and old.primary_download_key='source:'||s.id::text)
      or not exists(select 1 from public.app_download_sources s where s.app_id=new.id and s.status='published' and s.source_type='hosted_file' and new.primary_download_key='source:'||s.id::text)
    then raise exception 'Administrator required'; end if;
  end if;
  return new;
end $$;

-- Only the Worker can confirm physical deletion; archive cannot be revived or reassigned.
create function public.trusted_mark_apk_deleted(p_app_id uuid,p_source_id uuid,p_path text,p_expiry bigint,p_nonce uuid,p_mac text)
returns uuid language plpgsql security definer set search_path='' as $$
declare changed uuid;
begin
  perform 1 from public.apps where id=p_app_id for update;
  if not found or not private.trusted_owner(p_app_id) then raise exception using errcode='42501',message='trusted_owner_required'; end if;
  if not exists(select 1 from public.app_download_sources where id=p_source_id and app_id=p_app_id and storage_path=p_path and source_type='hosted_file' and status='archived') then raise exception 'archive_unavailable'; end if;
  perform private.consume_apk_proof('cleanup',p_app_id,p_source_id,p_path,0,p_expiry,p_nonce,p_mac);
  update public.app_download_sources set storage_deleted_at=coalesce(storage_deleted_at,now()) where id=p_source_id and app_id=p_app_id and status='archived' and storage_path=p_path returning id into changed;
  return changed;
end $$;
revoke all on function public.trusted_mark_apk_deleted(uuid,uuid,text,bigint,uuid,text) from public,anon;
grant execute on function public.trusted_mark_apk_deleted(uuid,uuid,text,bigint,uuid,text) to authenticated;
commit;
