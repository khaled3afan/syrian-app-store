-- Guest intake only; never grant anonymous access to app_reports itself.
begin;
revoke all on public.app_reports from anon;
create table if not exists public.guest_report_receipts (
  app_id uuid not null references public.apps(id) on delete cascade,
  fingerprint text not null,
  created_at timestamptz not null default now()
);
alter table public.guest_report_receipts enable row level security;
revoke all on public.guest_report_receipts from public, anon, authenticated;
create index if not exists guest_report_receipts_created_idx on public.guest_report_receipts(created_at);
create or replace function public.submit_guest_report(p_app_id uuid,p_reason text,p_details text default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  body text := pg_catalog.btrim(coalesce(p_details,''));
  fingerprint_value text;
begin
  if p_reason is null or p_reason not in ('fake','malware','broken_link','copyright','other')
     or pg_catalog.char_length(body)>2000 or (p_reason='other' and body='') then
    raise exception 'invalid_report' using errcode='22023';
  end if;
  if not exists(select 1 from public.apps where id=p_app_id and status='published') then
    raise exception 'invalid_app' using errcode='22023';
  end if;
  -- Serialize anonymous quota checks; no IP address or browser identifier retained.
  perform pg_catalog.pg_advisory_xact_lock(208530021);
  delete from public.guest_report_receipts where created_at < now()-interval '24 hours';
  fingerprint_value := pg_catalog.md5(p_reason||':'||body);
  if exists(select 1 from public.guest_report_receipts where app_id=p_app_id and fingerprint=fingerprint_value) then
    return;
  end if;
  if (select count(*) from public.guest_report_receipts)>=40 or
     (select count(*) from public.guest_report_receipts where app_id=p_app_id)>=5 then
    raise exception 'guest_report_limit' using errcode='P0001';
  end if;
  insert into public.app_reports(app_id,reporter_id,reason,details,status)
    values(p_app_id,null,p_reason,nullif(body,''),'open');
  insert into public.guest_report_receipts(app_id,fingerprint) values(p_app_id,fingerprint_value);
end;
$$;
revoke all on function public.submit_guest_report(uuid,text,text) from public, authenticated;
grant execute on function public.submit_guest_report(uuid,text,text) to anon;
commit;
