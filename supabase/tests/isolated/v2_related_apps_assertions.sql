begin;
do $$
declare admin uuid:='10000000-0000-4000-8000-000000000001';dev uuid:='10000000-0000-4000-8000-000000000002';base uuid:='30000000-0000-4000-8000-000000000001';
 target uuid:=gen_random_uuid(); draft uuid:='30000000-0000-4000-8000-000000000002'; rejected boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',admin::text,true);
  insert into public.apps(id,name,slug,description,submitted_by,status) values(target,'Related target','related-target','Synthetic',admin,'draft');
  insert into public.app_platforms(app_id,platform,store_url) values(target,'android','https://example.invalid/related');
  perform public.admin_publish_catalog_app(target,'draft');
  update public.apps set related_app_ids=array[target] where id=base;
  if not exists(select 1 from public.apps where id=base and related_app_ids=array[target]) then raise exception 'related selection missing';end if;
  rejected:=false; begin update public.apps set related_app_ids=array[base] where id=base; exception when raise_exception then rejected:=true; end;
  if not rejected then raise exception 'self relation accepted';end if;
  rejected:=false; begin update public.apps set related_app_ids=array[target,target] where id=base; exception when raise_exception then rejected:=true; end;
  if not rejected then raise exception 'duplicate relation accepted';end if;
  rejected:=false; begin update public.apps set related_app_ids=array[draft] where id=base; exception when raise_exception then rejected:=true; end;
  if not rejected then raise exception 'draft relation accepted';end if;
  perform set_config('request.jwt.claim.sub',dev::text,true);
  rejected:=false;begin insert into public.apps(name,slug,description,submitted_by,developer_id,listing_source,status,related_app_ids) values('Unauthorized related','unauthorized-related','Synthetic',dev,'20000000-0000-4000-8000-000000000001','developer','pending',array[target]);exception when insufficient_privilege then rejected:=true;end;
  if not rejected then raise exception 'developer set relation';end if;
  perform set_config('request.jwt.claim.sub',admin::text,true);
  update public.apps set status='archived' where id=target;
  update public.apps set tagline='Metadata update' where id=base;
  update public.apps set related_app_ids='{}' where id=base;
  if not exists(select 1 from public.apps where id=base and cardinality(related_app_ids)=0) then raise exception 'auto reset failed';end if;
end $$;
rollback;
