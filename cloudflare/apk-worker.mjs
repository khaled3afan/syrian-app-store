import { DurableObject } from 'cloudflare:workers'

const LIMIT=8_000_000_000
const MAX_FILE=90_000_000
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const validId=v=>typeof v==='string'&&new RegExp('^'+UUID+'$','i').test(v)
const validPath=v=>typeof v==='string'&&new RegExp('^'+UUID+'/'+UUID+'/r2/'+UUID+'\\.apk$','i').test(v)
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
function fail(status,message){throw new HttpError(status,message)}

// One coordination atom: the dedicated bucket's aggregate quota. Persist reservations
// before starting uploads; an interrupted upload can overcount but cannot exceed the cap.
export class ApkQuota extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS reservations (path TEXT PRIMARY KEY, bytes INTEGER NOT NULL)')
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS counters (period TEXT PRIMARY KEY, count INTEGER NOT NULL)')
  }
  usage(){const x=this.ctx.storage.sql.exec('SELECT COALESCE(SUM(bytes),0) AS bytes, COUNT(*) AS files FROM reservations').one();return {...x,limit:LIMIT,maxFile:MAX_FILE}}
  reserve(path,bytes){
    if(!validPath(path)||!Number.isSafeInteger(bytes)||bytes<5||bytes>MAX_FILE)return false
    return this.ctx.storage.transactionSync(()=>{
      const used=this.usage()
      if(used.bytes+bytes>LIMIT||used.files>=10000)return false
      this.ctx.storage.sql.exec('INSERT INTO reservations(path,bytes) VALUES (?,?)',path,bytes)
      return true
    })
  }
  release(path){this.ctx.storage.sql.exec('DELETE FROM reservations WHERE path=?',path)}
  permitRead(){
    const now=new Date().toISOString()
    const keys=['month:'+now.slice(0,7),'day:'+now.slice(0,10)]
    return this.ctx.storage.transactionSync(()=>{
      for(const [i,key] of keys.entries()){
        const r=this.ctx.storage.sql.exec('SELECT count FROM counters WHERE period=?',key).toArray()[0]
        if((r?.count||0)>=(i===0?500000:20000))return false
      }
      for(const key of keys)this.ctx.storage.sql.exec('INSERT INTO counters(period,count) VALUES (?,1) ON CONFLICT(period) DO UPDATE SET count=count+1',key)
      return true
    })
  }
}
const quota=env=>env.QUOTA.getByName('apk-bucket-v1')
async function sb(env,route,token,params={}){
  const url=new URL(route,env.SUPABASE_URL)
  for(const [k,v] of Object.entries(params))url.searchParams.set(k,v)
  const r=await fetch(url,{headers:{apikey:env.SUPABASE_KEY,Authorization:'Bearer '+(token||env.SUPABASE_KEY),Accept:'application/json'},cache:'no-store'})
  if(!r.ok)fail(token&&r.status===401?401:503,'تعذر التحقق من الصلاحيات')
  return r.json()
}
async function identity(req,env){
  const auth=req.headers.get('Authorization')
  if(!auth?.startsWith('Bearer '))fail(401,'سجّل الدخول أولاً')
  const token=auth.slice(7)
  const user=await sb(env,'/auth/v1/user',token)
  if(!validId(user.id))fail(401,'جلسة غير صالحة')
  const [p]=await sb(env,'/rest/v1/profiles',token,{id:'eq.'+user.id,select:'role',limit:'1'})
  return {token,id:user.id,admin:p?.role==='admin'}
}
async function canUpload(env,who,appId){
  if(!validId(appId))fail(400,'تطبيق غير صالح')
  const [app]=await sb(env,'/rest/v1/apps',who.token,{id:'eq.'+appId,select:'id,developer_id,submitted_by,status',limit:'1'})
  if(!app)fail(404,'التطبيق غير موجود')
  if(who.admin)return
  if(app.submitted_by!==who.id&&app.status!=='published')fail(403,'غير مصرح')
  const [dev]=await sb(env,'/rest/v1/developers',who.token,{id:'eq.'+app.developer_id,user_id:'eq.'+who.id,status:'eq.approved',select:'id',limit:'1'})
  if(!dev)fail(403,'غير مصرح')
}
async function publishedSource(env,id){
  if(!validId(id))fail(404,'الملف غير متاح')
  const [s]=await sb(env,'/rest/v1/app_download_sources',null,{id:'eq.'+id,status:'eq.published',source_type:'eq.hosted_file',platform:'eq.android',select:'id,app_id,storage_path,apps!inner(status)','apps.status':'eq.published',limit:'1'})
  if(!s||!validPath(s.storage_path)||s.storage_path.split('/')[1]!==s.app_id)fail(404,'الملف غير متاح')
  return s
}
async function handle(req,env){
  const u=new URL(req.url)
  if(req.method==='GET'&&u.pathname==='/health')return json({ok:true})
  if(req.method==='GET'&&u.pathname==='/download'){
    const s=await publishedSource(env,u.searchParams.get('id'))
    if(!await quota(env).permitRead())fail(429,'بلغ التنزيل حد الاستخدام الاحترازي')
    const object=await env.APKS.get(s.storage_path)
    if(!object)fail(404,'الملف غير متاح')
    return new Response(object.body,{headers:{'Content-Type':'application/vnd.android.package-archive','Content-Disposition':'attachment; filename="app.apk"','Content-Length':String(object.size),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
  }
  const who=await identity(req,env)
  if(req.method==='GET'&&u.pathname==='/usage'&&who.admin)return json(await quota(env).usage())
  if(req.method==='GET'&&u.pathname==='/check'&&who.admin){
    const path=u.searchParams.get('path')
    if(!validPath(path))fail(400,'مسار غير صالح')
    return json({exists:!!await env.APKS.head(path)})
  }
  if(req.method==='POST'&&u.pathname==='/upload'){
    const appId=u.searchParams.get('app')
    await canUpload(env,who,appId)
    const size=Number(req.headers.get('Content-Length'))
    if(!Number.isSafeInteger(size)||size<5||size>MAX_FILE||!req.body)fail(413,'حجم الملف غير صالح (الحد 90 MB)')
    if(req.headers.get('Content-Type')!=='application/vnd.android.package-archive')fail(415,'نوع الملف غير صالح')
    const path=who.id+'/'+appId+'/r2/'+crypto.randomUUID()+'.apk'
    const ledger=quota(env)
    if(!await ledger.reserve(path,size))fail(413,'بلغ التخزين الحد الاحترازي 8 GB')
    try{
      const object=await env.APKS.put(path,req.body,{httpMetadata:{contentType:'application/vnd.android.package-archive'}})
      if(!object||object.size!==size){await env.APKS.delete(path);await ledger.release(path);fail(400,'تعذر حفظ الملف بالكامل')}
      return json({path,size},201)
    }catch(e){
      // If the write outcome is uncertain, keep the reservation until verified cleanup.
      throw e
    }
  }
  if(req.method==='DELETE'&&u.pathname==='/delete'&&who.admin){
    const path=u.searchParams.get('path')
    if(!validPath(path))fail(400,'مسار غير صالح')
    const rows=await sb(env,'/rest/v1/app_download_sources',who.token,{storage_path:'eq.'+path,select:'id,status',status:'neq.archived',limit:'1'})
    // All references must first be archived; never erase a live or pending source.
    if(rows.length)fail(409,'أرشف كل مصادر الملف قبل حذفه')
    await env.APKS.delete(path)
    await quota(env).release(path)
    return json({ok:true})
  }
  fail(404,'المسار غير متاح')
}
export default {async fetch(req,env){
  const origin=req.headers.get('Origin')
  const allow=origin===env.STORE_ORIGIN
  const cors={'Vary':'Origin',...(allow?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type'}:{})}
  if(req.method==='OPTIONS')return new Response(null,{status:allow?204:403,headers:cors})
  let res
  try{res=await handle(req,env)}catch(e){res=json({error:e instanceof HttpError?e.message:'تعذر إكمال عملية التخزين'},e instanceof HttpError?e.status:503)}
  const headers=new Headers(res.headers)
  for(const [k,v] of Object.entries(cors))headers.set(k,v)
  return new Response(res.body,{status:res.status,headers})
}}
