-- Existing duplicate listings remain unchanged for manual review.
create or replace function private.app_name_key(value text)
returns text language sql immutable strict set search_path = ''
as $$
  select btrim(regexp_replace(regexp_replace(translate(lower(normalize(value, NFKC)), 'أإآ', 'ااا'), '[ً-ْـ]', '', 'g'), '[[:space:]]+', ' ', 'g'))
$$;
revoke all on function private.app_name_key(text) from public, anon, authenticated;
grant execute on function private.app_name_key(text) to authenticated;
create index if not exists apps_name_guard_lookup on public.apps (private.app_name_key(name)) where status <> 'archived';
create or replace function private.prevent_duplicate_app_names()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare key text;
begin
  if new.status = 'archived' then return new; end if;
  key := private.app_name_key(new.name);
  if key = '' then raise exception using errcode='23514', message='app_name_empty'; end if;
  -- Allow metadata edits and status changes of historical duplicates without renaming them.
  if tg_op = 'UPDATE' then
    if old.status <> 'archived' and private.app_name_key(old.name) = key then return new; end if;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('store-app-name:' || key, 0));
  if exists (select 1 from public.apps a where a.id <> new.id and a.status <> 'archived' and private.app_name_key(a.name) = key) then
    raise exception using errcode='23505', message='app_name_conflict';
  end if;
  return new;
end;
$$;
revoke all on function private.prevent_duplicate_app_names() from public, anon, authenticated;
create trigger prevent_duplicate_app_names before insert or update of name,status on public.apps
for each row execute function private.prevent_duplicate_app_names();
