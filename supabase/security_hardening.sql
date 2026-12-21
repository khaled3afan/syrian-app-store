-- Already applied to production as 20261221085759 protect_app_review_and_uploaded_apk_integrity.
-- Do not replay blindly; these statements record the approved policy changes.
-- Uploaded APK objects are append-only for client roles. A new version gets a new path.
drop policy if exists app_files_update_own_folder on storage.objects;
drop policy if exists app_files_delete_own_folder on storage.objects;
-- Legacy app version rows may never be self-published by a developer.
create policy versions_review_required on public.app_versions as restrictive
for insert to authenticated
with check (status = 'pending' or private.is_current_user_admin());
-- A developer cannot mark a submission as a store recommendation.
create policy apps_featured_admin_only on public.apps as restrictive
for insert to authenticated
with check (not is_featured or private.is_current_user_admin());
-- Hosted files submitted by a developer must belong to their own application folder.
create policy download_source_owned_file on public.app_download_sources as restrictive
for insert to authenticated
with check (
  private.is_current_user_admin()
  or (source_type = 'hosted_file' and storage_path is not null
      and split_part(storage_path, '/', 1) = (select auth.uid())::text
      and split_part(storage_path, '/', 2) = app_id::text)
  or (source_type <> 'hosted_file' and storage_path is null)
);
