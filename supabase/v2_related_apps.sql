-- Optional administrator choices; automatic matching stays in the public client.
begin;
alter table public.apps add column related_app_ids uuid[] not null default '{}';
alter table public.apps add constraint related_app_ids_max check (cardinality(related_app_ids)<=8);
create function private.guard_related_apps() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if new.related_app_ids is not distinct from old.related_app_ids then return new; end if;
  elsif new.related_app_ids='{}'::uuid[] then return new;
  end if;
  if not coalesce(private.is_current_user_admin(),false) then raise exception using errcode='42501',message='admin_required'; end if;
  if new.related_app_ids is null or coalesce(array_ndims(new.related_app_ids),1)<>1 or cardinality(new.related_app_ids)>8
    or cardinality(new.related_app_ids)<>(select count(distinct x) from unnest(new.related_app_ids) x)
    or new.id=any(new.related_app_ids)
    or exists(select 1 from unnest(new.related_app_ids) x where not exists(select 1 from public.apps a where a.id=x and a.status='published'))
  then raise exception 'invalid_related_apps'; end if;
  return new;
end $$;
revoke all on function private.guard_related_apps() from public,anon,authenticated;
create trigger guard_related_apps before insert or update of related_app_ids on public.apps for each row execute function private.guard_related_apps();
commit;
