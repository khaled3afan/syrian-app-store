-- Restrict deletion to admin and to files with no non-archived download source.
-- Never change the append-only upload or public read policies.
create policy app_files_admin_delete_archived on storage.objects
for delete to authenticated using (
  bucket_id='app-files'
  and private.is_current_user_admin()
  and not exists (
    select 1 from public.app_download_sources s
    where s.storage_path=objects.name and s.status<>'archived'
  )
);
