-- Optional client-extracted metadata, not review evidence or proof of file safety.
begin;
alter table public.app_download_sources
  add column apk_size_bytes bigint check (apk_size_bytes between 1 and 200000000),
  add column apk_package_name text check (char_length(apk_package_name)<=255),
  add column apk_version_name text check (char_length(apk_version_name)<=120),
  add column apk_version_code text check (apk_version_code ~ '^[0-9]{1,20}$'),
  add column apk_min_sdk text check (char_length(apk_min_sdk)<=30);
alter table public.app_download_sources add constraint apk_metadata_hosted_only
check (source_type='hosted_file' or (apk_size_bytes is null and apk_package_name is null and apk_version_name is null and apk_version_code is null and apk_min_sdk is null));
commit;
