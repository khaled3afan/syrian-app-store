-- Applied migration 20261222152607 direct_apk_publication. Do not replay blindly.
-- Allow direct admin approval; leave RLS, private storage and duplicate-name protection unchanged.
-- Old review evidence remains optional; it must be complete when present for published hosted APKs.
alter table public.app_download_sources
  drop constraint hosted_apk_review_required,
  add constraint hosted_apk_optional_review check (
    source_type <> 'hosted_file' or status <> 'published' or (
      platform = 'android' and (
        (reviewed_sha256 is null and reviewed_signature_sha256 is null
          and review_note is null and reviewed_at is null)
        or (reviewed_sha256 is not null and reviewed_sha256 ~ '^[0-9a-f]{64}$'
          and reviewed_signature_sha256 is not null and reviewed_signature_sha256 ~ '^[0-9a-f]{64}$'
          and review_note is not null and char_length(btrim(review_note)) between 10 and 2000
          and reviewed_at is not null)
      )
    )
  );
-- Rollback: restore hosted_apk_review_required from developer_privacy_and_apk_review.sql
-- after explicitly unpublishing any newly published hosted sources without complete review evidence.
