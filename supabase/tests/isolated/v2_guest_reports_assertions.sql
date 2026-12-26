begin;
set local role anon;
do $$
declare a uuid := '30000000-0000-4000-8000-000000000001';
begin
  if has_table_privilege('anon','public.app_reports','INSERT') or has_table_privilege('anon','public.app_reports','SELECT')
     or has_table_privilege('anon','public.guest_report_receipts','SELECT') then raise exception 'guest table access'; end if;
  perform public.submit_guest_report(a,'fake','fixture duplicate');
  perform public.submit_guest_report(a,'fake','fixture duplicate');
  begin
    perform public.submit_guest_report('30000000-0000-4000-8000-000000000002','fake','draft');
    raise exception 'draft accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.submit_guest_report(a,'other',' ');
    raise exception 'invalid body accepted';
  exception when invalid_parameter_value then null; end;
  for i in 1..4 loop perform public.submit_guest_report(a,'fake','fixture '||i); end loop;
  begin
    perform public.submit_guest_report(a,'fake','over cap');
    raise exception 'cap not enforced' using errcode='22000';
  exception when raise_exception then
    if sqlerrm<>'guest_report_limit' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.guest_report_receipts)<>5 or
     (select count(*) from public.app_reports where reporter_id is null and details like 'fixture%')<>5
    or exists(select 1 from public.app_reports where reporter_id is null and details like 'fixture%' and status<>'open')
    or has_function_privilege('authenticated','public.submit_guest_report(uuid,text,text)','EXECUTE')
    then raise exception 'guest report invariant failed'; end if;
end $$;
rollback;
