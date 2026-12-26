-- Additive; all existing categories remain roots and keep their slugs.
begin;
alter table public.categories add column if not exists parent_id uuid references public.categories(id) on delete restrict;
create index if not exists categories_parent_idx on public.categories(parent_id);
create or replace function public.guard_category_tree()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare parent_row public.categories%rowtype;
begin
  -- Serialize hierarchy changes; existing RLS/admin policy remains unchanged.
  perform pg_catalog.pg_advisory_xact_lock(182002, 2);
  if new.parent_id is not null then
    if new.parent_id = new.id then raise exception 'لا يمكن أن يكون التصنيف أباً لنفسه'; end if;
    select * into parent_row from public.categories where id=new.parent_id;
    if not found or parent_row.parent_id is not null then raise exception 'اختر تصنيفاً رئيسياً؛ المستويات الإضافية غير مدعومة'; end if;
    if new.is_active and not parent_row.is_active then raise exception 'فعّل التصنيف الرئيسي أولاً'; end if;
    if exists(select 1 from public.categories where parent_id=new.id) then raise exception 'انقل التصنيفات الفرعية قبل نقل الرئيسي'; end if;
  end if;
  if not new.is_active and exists(select 1 from public.categories where parent_id=new.id and is_active) then
    raise exception 'أخفِ التصنيفات الفرعية أولاً';
  end if;
  return new;
end;
$$;
drop trigger if exists category_tree_guard on public.categories;
create trigger category_tree_guard before insert or update of parent_id,is_active on public.categories for each row execute function public.guard_category_tree();
commit;
