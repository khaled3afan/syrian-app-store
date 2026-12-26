-- Preview migration only. Existing external media remains valid; no image migration or bulk removal.
begin;
alter table public.apps add column icon_original_url text;
alter table public.app_screenshots add column original_url text;
-- Existing app/screenshot RLS governs visibility and admin changes. The worker
-- additionally verifies that the app is published and the requested URL is referenced.
commit;
