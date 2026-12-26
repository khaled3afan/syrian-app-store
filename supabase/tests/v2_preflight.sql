-- Safe read-only preflight against current production or test database.
-- Re-run immediately before applying v2; zero conflicts required.
begin transaction read only;
select
  (select count(*) from (select app_id from public.app_download_sources
    where source_type='hosted_file' and status='published' group by app_id having count(*)>1) x)
    as duplicate_active_app_groups,
  (select count(*) from (select storage_path from public.app_download_sources
    where source_type='hosted_file' group by storage_path having count(*)>1) x)
    as duplicate_hosted_paths,
  (select count(*) from public.app_download_sources where source_type='hosted_file' and status='published') as active_hosted,
  (select count(*) from public.app_download_sources where source_type='hosted_file' and status='archived') as archived_hosted,
  (select count(*) from information_schema.columns where table_schema='public' and
    ((table_name='apps' and column_name in ('primary_download_key','icon_original_url'))
    or (table_name='app_download_sources' and column_name in ('storage_deleted_at','apk_size_bytes','apk_package_name','apk_version_name','apk_version_code','apk_min_sdk'))
    or (table_name='app_screenshots' and column_name='original_url'))) as v2_columns,
  (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='private' and p.proname='is_current_user_admin') as admin_helper,
  (select count(*) from public.app_screenshots) as screenshots;
rollback;
