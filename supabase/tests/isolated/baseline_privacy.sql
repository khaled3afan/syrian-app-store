-- Applied migration 20261221092049 private_developer_directory_and_apk_review. Do not replay blindly.
-- Approved developers expose only an explicitly public profile.
create table public.developer_directory (
  id uuid primary key references public.developers(id) on delete cascade,
  full_name text,
  organization_name text,
  website_url text,
  description text
);
alter table public.developer_directory enable row level security;
revoke all on public.developer_directory from public, anon, authenticated;
grant select on public.developer_directory to anon, authenticated;
create policy developer_directory_public_read on public.developer_directory
for select to anon, authenticated using (true);

create function private.sync_developer_directory()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'approved' then
    insert into public.developer_directory(id, full_name, organization_name, website_url, description)
    values (new.id, new.full_name, new.organization_name, new.website_url, new.description)
    on conflict (id) do update set full_name=excluded.full_name,
      organization_name=excluded.organization_name, website_url=excluded.website_url,
      description=excluded.description;
  else
    delete from public.developer_directory where id=new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_developer_directory() from public, anon, authenticated;
create trigger sync_developer_directory_after_write after insert or update
on public.developers for each row execute function private.sync_developer_directory();
insert into public.developer_directory(id,full_name,organization_name,website_url,description)
select id,full_name,organization_name,website_url,description from public.developers where status='approved';

alter policy developers_public_approved_read on public.developers using (false);
alter policy developers_read_own_or_admin on public.developers
using (user_id=(select auth.uid()) or private.is_current_user_admin());

-- A report begins open and cannot be self-resolved when submitted.
create policy reports_open_on_submit on public.app_reports as restrictive
for insert to authenticated with check (
  status='open' and resolved_at is null and char_length(coalesce(details,''))<=2000
);

-- Only valid, published application sources can be recorded by the client.
create policy download_event_valid_source on public.app_download_events as restrictive
for insert to anon, authenticated with check (
  (source_id is not null and exists (
    select 1 from public.app_download_sources s
    where s.id=source_id and s.app_id=app_download_events.app_id
      and s.platform=app_download_events.platform and s.status='published'
  ))
  or (source_id is null and exists (
    select 1 from public.app_platforms p where p.app_id=app_download_events.app_id
    and p.platform=app_download_events.platform and (p.store_url is not null or p.website_url is not null)
  ))
);

-- APK publication requires documented manual review; no automatic malware claim.
alter table public.app_download_sources
  add column reviewed_sha256 text,
  add column reviewed_signature_sha256 text,
  add column review_note text,
  add column reviewed_at timestamptz;
alter table public.app_download_sources add constraint hosted_apk_review_required check (
  source_type <> 'hosted_file' or status <> 'published' or (
    platform='android' and reviewed_sha256 is not null and reviewed_sha256 ~ '^[0-9a-f]{64}$'
    and reviewed_signature_sha256 is not null and reviewed_signature_sha256 ~ '^[0-9a-f]{64}$'
    and review_note is not null and char_length(btrim(review_note)) between 10 and 2000
    and reviewed_at is not null
  )
);
create policy download_source_review_admin_only on public.app_download_sources as restrictive
for insert to authenticated with check (
  private.is_current_user_admin() or (
    reviewed_sha256 is null and reviewed_signature_sha256 is null and review_note is null and reviewed_at is null
  )
);
-- The old hosted-app-version workflow does not support review yet. Use app_download_sources instead.
alter table public.app_versions add constraint legacy_hosted_version_requires_new_workflow
check (source_type <> 'hosted_apk' or status <> 'published');
