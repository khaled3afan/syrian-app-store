#!/usr/bin/env bash
# GitHub Actions / local Docker only. Never accepts a remote DB URL.
set -euo pipefail
: "${PG_CONTAINER:?PG_CONTAINER must identify the ephemeral postgres test container}"
pg(){ docker exec -i "$PG_CONTAINER" "$@"; }
[[ "$(pg printenv STORE_V2_TEST_ONLY)" == "1" ]] || { echo "Refusing a non-test container"; exit 1; }
sql(){ pg psql -X -U postgres -v ON_ERROR_STOP=1 -d "$1"; }
db=store_v2_fixture
restored=store_v2_restored
pg createdb -U postgres "$db"
sql "$db" < supabase/tests/isolated/compat.sql
sql "$db" < supabase/schema.sql
sql "$db" < supabase/marketplace_extension.sql
# Schema-only baseline snapshots: no historical production records.
sql "$db" < supabase/tests/isolated/baseline_additions.sql
sql "$db" < supabase/security_hardening.sql
sql "$db" < supabase/tests/isolated/baseline_privacy.sql
for path in direct_apk_publication prevent_duplicate_app_names home_settings admin_delete_archived_apks; do
  sql "$db" < "supabase/$path.sql"
done
sql "$db" < supabase/tests/isolated/baseline_grants.sql
sql "$db" < supabase/tests/duplicate_app_names.sql
sql "$db" < supabase/tests/security_roles.sql
sql "$db" < supabase/tests/isolated/seed.sql
# Compare complete data from synthetic catalog before and after a real pg_dump/pg_restore.
catalog_digest(){ pg psql -X -U postgres -d "$1" -At -v ON_ERROR_STOP=1 -c "
select md5(jsonb_build_array(
(select jsonb_agg(to_jsonb(a) order by id) from public.apps a),
(select jsonb_agg(to_jsonb(s) order by id) from public.app_download_sources s),
(select jsonb_agg(to_jsonb(s) order by id) from public.app_screenshots s),
(select jsonb_agg(to_jsonb(p) order by id) from public.app_platforms p))::text)"; }
digest=$(catalog_digest "$db")
dump=$(mktemp)
trap 'rm -f "$dump"' EXIT
pg pg_dump -U postgres -Fc "$db" > "$dump"
pg createdb -U postgres "$restored"
pg pg_restore -U postgres -d "$restored" --exit-on-error < "$dump"
test "$(catalog_digest "$restored")" = "$digest"
echo 'Synthetic pre-v2 backup restored and matched'
for path in v2_download_sources v2_image_media v2_apk_metadata v2_admin_bulk v2_staff_trust_audit v2_trusted_apk v2_category_tree v2_admin_notifications_catalog v2_related_apps v2_guest_reports v2_atomic_editor; do
  sql "$restored" < "supabase/$path.sql"
done
sql "$restored" < supabase/tests/isolated/v2_assertions.sql
sql "$restored" < supabase/tests/isolated/v2_admin_bulk_assertions.sql
sql "$restored" < supabase/tests/isolated/v2_staff_assertions.sql
sql "$restored" < supabase/tests/isolated/v2_trusted_apk_assertions.sql
sql "$restored" < supabase/tests/isolated/v2_category_tree_assertions.sql
sql "$restored" < supabase/tests/isolated/v2_admin_notifications_catalog_assertions.sql
sql "$restored" < supabase/tests/isolated/v2_related_apps_assertions.sql
sql "$restored" < supabase/tests/isolated/v2_guest_reports_assertions.sql
sql "$restored" < supabase/tests/isolated/v2_atomic_editor_assertions.sql
# Race two distinct valid pending sources. Both transactions may commit but
# the app row lock and partial unique index must leave exactly one active source.
race_publish(){
  local source="$1"
  sql "$restored" <<SQL
begin;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.publish_hosted_apk('30000000-0000-4000-8000-000000000001','$source','pending');
select pg_sleep(1);
commit;
SQL
}
race_publish 40000000-0000-4000-8000-000000000002 &
first=$!
race_publish 40000000-0000-4000-8000-000000000003 &
second=$!
wait "$first"
wait "$second"
sql "$restored" <<'SQL'
do $$ begin
  if (select count(*) from public.app_download_sources where app_id='30000000-0000-4000-8000-000000000001' and status='published')<>1
    or (select count(*) from public.app_download_sources where app_id='30000000-0000-4000-8000-000000000001' and status='archived')<>2
    then raise exception 'concurrent publication invariant failed'; end if;
end $$;
SQL
echo 'Isolated migration, restore and concurrent publication tests passed' 
