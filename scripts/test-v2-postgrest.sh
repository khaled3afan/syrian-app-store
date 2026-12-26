#!/usr/bin/env bash
# Isolated PostgREST transport tests. Never receives a production URL or credential.
set -euo pipefail
: "${PG_CONTAINER:?PG_CONTAINER must identify the ephemeral postgres test container}"
[[ "$(docker exec "$PG_CONTAINER" printenv STORE_V2_TEST_ONLY)" == 1 ]] || { echo 'Refusing non-test PostgreSQL'; exit 1; }
network=$(docker inspect --format '{{range $name,$value := .NetworkSettings.Networks}}{{$name}}{{end}}' "$PG_CONTAINER")
pg_host=$(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$PG_CONTAINER")
[[ -n "$network" && -n "$pg_host" ]]
db_password=$(openssl rand -hex 24)
export TEST_JWT_SECRET=$(openssl rand -hex 32)
docker exec -i "$PG_CONTAINER" psql -X -U postgres -d store_v2_restored -v ON_ERROR_STOP=1 <<SQL
create role ci_rest_authenticator login noinherit password '$db_password';
grant anon, authenticated to ci_rest_authenticator;
insert into public.app_download_sources(id,app_id,platform,source_type,storage_path,created_by,status)
values ('40000000-0000-4000-8000-000000000099','30000000-0000-4000-8000-000000000001','android','hosted_file','synthetic/rest.apk','10000000-0000-4000-8000-000000000001','pending');
SQL
rest=$(docker run --rm -d --network "$network" -p 127.0.0.1::3000 \
  -e PGRST_DB_URI="postgres://ci_rest_authenticator:$db_password@$pg_host:5432/store_v2_restored" \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET="$TEST_JWT_SECRET" postgrest/postgrest:v12.2.3)
trap 'docker rm -f "$rest" >/dev/null 2>&1 || true' EXIT
export TEST_REST_URL="http://$(docker port "$rest" 3000/tcp)"
for i in {1..40}; do
  if curl -fsS "$TEST_REST_URL/apps?select=id&limit=1" >/dev/null 2>&1; then break; fi
  if ! docker inspect "$rest" >/dev/null 2>&1; then echo 'PostgREST stopped'; exit 1; fi
  sleep 1
done
curl -fsS "$TEST_REST_URL/apps?select=id&limit=1" >/dev/null
python3 - <<'PY'
import os,json,base64,hmac,hashlib,time,urllib.request,urllib.error
base=os.environ['TEST_REST_URL']
secret=os.environ['TEST_JWT_SECRET'].encode()
app='30000000-0000-4000-8000-000000000001'
draft='30000000-0000-4000-8000-000000000002'
source='40000000-0000-4000-8000-000000000099'
admin='10000000-0000-4000-8000-000000000001'
ordinary='10000000-0000-4000-8000-000000000003'
def b64(x): return base64.urlsafe_b64encode(x).rstrip(b'=')
def token(sub,key=secret):
    payload=b'.'.join([b64(b'{"alg":"HS256","typ":"JWT"}'),b64(json.dumps({'role':'authenticated','sub':sub,'exp':int(time.time())+600}).encode())])
    return (payload+b'.'+b64(hmac.new(key,payload,hashlib.sha256).digest())).decode()
def call(path,expected,auth=None,body=None):
    headers={'Content-Type':'application/json'}
    if auth: headers['Authorization']='Bearer '+auth
    req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),headers=headers)
    try:
        with urllib.request.urlopen(req,timeout=10) as r: status,raw=r.status,r.read()
    except urllib.error.HTTPError as exc: status,raw=exc.code,exc.read()
    assert status in expected,(path,status,raw[:1000],expected)
    return json.loads(raw) if raw else None
assert call('/apps?id=eq.'+draft+'&select=id',[200])==[]
assert call('/apps?id=eq.'+draft+'&select=id',[200],token(ordinary))==[]
assert call('/apps?id=eq.'+draft+'&select=id',[200],token(admin))==[{'id':draft}]
call('/apps?select=id',[401],token(admin,b'wrong-synthetic-signing-key-0000'))
call('/app_reports?select=id',[401,403])
report={'p_app_id':app,'p_reason':'broken_link','p_details':'Synthetic REST report'}
call('/rpc/submit_guest_report',[200,204],body=report)
call('/rpc/submit_guest_report',[200,204],body=report)
assert len(call('/app_reports?details=eq.Synthetic%20REST%20report&select=id',[200],token(admin)))==1
call('/rpc/submit_guest_report',[400],body={**report,'p_app_id':draft})
publication={'p_app_id':app,'p_source_id':source,'p_expected_status':'pending'}
call('/rpc/publish_hosted_apk',[401,403,404],body=publication)
call('/rpc/publish_hosted_apk',[400,403],token(ordinary),publication)
result=call('/rpc/publish_hosted_apk',[200],token(admin),publication)
assert result['published_id']==source and len(result['retired'])==1,result
rows=call('/app_download_sources?app_id=eq.'+app+'&select=id,status',[200])
assert rows==[{'id':source,'status':'published'}],rows
rows=call('/app_download_sources?app_id=eq.'+app+'&select=id,status',[200],token(admin))
assert len(rows)==4 and sum(r['status']=='published' for r in rows)==1,rows
print('Actual PostgREST HTTP: JWT roles, forged JWT rejection, draft visibility, guest report deduplication, admin publication and private archives passed')
PY
