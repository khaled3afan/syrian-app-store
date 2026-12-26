-- Supabase's existing table grants verified read-only in production on 2026-12-26.
-- Apply in the isolated fixture only; RLS still governs row visibility.
grant select on public.profiles to anon;
grant select on public.app_categories to anon, authenticated;
grant insert,delete on public.app_categories to authenticated;
grant delete on public.app_screenshots to authenticated;
