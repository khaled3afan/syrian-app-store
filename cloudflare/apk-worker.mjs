import {apkProof} from './trusted-apk.mjs'
import {checkTrustedLink} from './link-check.mjs'
import { DurableObject } from 'cloudflare:workers'

import {MAX_APK_BYTES, SINGLE_APK_BYTES, PART_BYTES, STORAGE_WARNING_BYTES, EXPIRY_MS, validApkSize, expectedPartBytes, completedParts, ownedMultipartPath, readExactPart} from './multipart.mjs'
import {MEDIA_MAX_BYTES,MEDIA_PREVIEW_LIMITS,validMediaPath,mediaMime,validRaster,readMediaBody,mediaKey,storeImageUrl} from './media.mjs'
const APK_MIME='application/vnd.android.package-archive'
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const validId=v=>typeof v==='string'&&new RegExp('^'+UUID+'$','i').test(v)
const validPath=v=>typeof v==='string'&&new RegExp('^'+UUID+'/'+UUID+'/r2/'+UUID+'\\.apk$','i').test(v)
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
function fail(status,message){throw new HttpError(status,message)}

// One coordination atom: the dedicated bucket's aggregate quota. Persist reservations
// before starting uploads; an interrupted upload can overcount. 9 GB is a warning, not a cap.
export class ApkQuota extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS reservations (path TEXT PRIMARY KEY, bytes INTEGER NOT NULL)')
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS counters (period TEXT PRIMARY KEY, count INTEGER NOT NULL)')
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS multipart (path TEXT PRIMARY KEY, bytes INTEGER NOT NULL, upload_id TEXT, parts TEXT NOT NULL, state TEXT NOT NULL, touched INTEGER NOT NULL)')
    this.active=new Set()
  }
  usage(){const x=this.ctx.storage.sql.exec('SELECT COALESCE(SUM(bytes),0) AS bytes, COUNT(*) AS files FROM reservations').one();return {...x,limit:STORAGE_WARNING_BYTES,warningAt:STORAGE_WARNING_BYTES,maxFile:MAX_APK_BYTES,warning:x.bytes>=STORAGE_WARNING_BYTES}}
  reserve(path,bytes){
    if(!validPath(path)||!validApkSize(bytes))return false
    return this.ctx.storage.transactionSync(()=>{
      const used=this.usage()
      if(used.files>=10000)return false
      this.ctx.storage.sql.exec('INSERT INTO reservations(path,bytes) VALUES (?,?)',path,bytes)
      return true
    })
  }
  async storeMedia(path,bytes,mime){
    return this.exclusive(path,async()=>{
      if(!validMediaPath(path)||mediaMime(path)!==mime||bytes.byteLength>MEDIA_MAX_BYTES||!validRaster(bytes,mime))return {ok:false,status:400,error:'صورة غير صالحة'}
      if(await mediaKey(path.split('/')[0],bytes,mime)!==path)return {ok:false,status:400,error:'مسار الصورة غير مطابق'}
      const reserved=this.ctx.storage.transactionSync(()=>{
        const row=this.ctx.storage.sql.exec('SELECT bytes FROM reservations WHERE path=?',path).toArray()[0]
        if(row)return row.bytes===bytes.byteLength
        if(this.usage().files>=10000)return false
        this.ctx.storage.sql.exec('INSERT INTO reservations(path,bytes) VALUES (?,?)',path,bytes.byteLength)
        return true
      })
      if(!reserved)return {ok:false,status:429,error:'تعذر حجز مساحة الصورة'}
      // App-scoped content addressing: repeat uploads reuse the same bytes, not another reservation.
      let object=await this.env.APKS.head(path)
      if(!object)object=await this.env.APKS.put(path,bytes,{httpMetadata:{contentType:mime}})
      if(!object||object.size!==bytes.byteLength)return {ok:false,status:503,error:'تعذر تأكيد حفظ الصورة'}
      return {ok:true,path,size:bytes.byteLength}
    })
  }
  release(path){
    this.ctx.storage.transactionSync(()=>{
      this.ctx.storage.sql.exec('DELETE FROM multipart WHERE path=?',path)
      this.ctx.storage.sql.exec('DELETE FROM reservations WHERE path=?',path)
    })
  }
  session(path){return this.ctx.storage.sql.exec('SELECT * FROM multipart WHERE path=?',path).toArray()[0]}
  verifiedUpload(path,size){
    const reservation=this.ctx.storage.sql.exec('SELECT bytes FROM reservations WHERE path=?',path).toArray()[0]
    return reservation?.bytes===size&&this.canDelete(path)
  }
  canDelete(path){
    const row=this.session(path)
    return !this.active.has(path)&&(!row||row.state==='complete')
  }
  async exclusive(path,work){
    if(this.active.has(path))return {ok:false,error:'عملية رفع أخرى جارية لهذا الملف',status:409}
    this.active.add(path)
    try{return await work()}finally{this.active.delete(path)}
  }
  async scheduleCleanup(){
    const next=await this.ctx.storage.getAlarm()
    if(next===null)await this.ctx.storage.setAlarm(Date.now()+60*60*1000)
  }
  async beginMultipart(path,bytes){
    return this.exclusive(path,async()=>{
      if(!validPath(path)||bytes<=SINGLE_APK_BYTES||!validApkSize(bytes)||this.session(path))return {ok:false,status:400,error:'حجم أو مسار غير صالح'}
      const reserved=this.ctx.storage.transactionSync(()=>{
        const used=this.usage()
        if(used.files>=10000)return false
        this.ctx.storage.sql.exec('INSERT INTO reservations(path,bytes) VALUES (?,?)',path,bytes)
        this.ctx.storage.sql.exec("INSERT INTO multipart(path,bytes,parts,state,touched) VALUES (?,?,'[]','starting',?)",path,bytes,Date.now())
        return true
      })
      if(!reserved)return {ok:false,status:429,error:'بلغ عدد حجوزات الرفع الحد الاحترازي'}
      try{
        await this.scheduleCleanup()
        const upload=await this.env.APKS.createMultipartUpload(path,{httpMetadata:{contentType:APK_MIME}})
        this.ctx.storage.sql.exec("UPDATE multipart SET upload_id=?,state='open',touched=? WHERE path=?",upload.uploadId,Date.now(),path)
        return {ok:true,path,partBytes:PART_BYTES}
      }catch{
        // No part can have been accepted before the session becomes open. Keep uncertain
        // reservations for reconciliation rather than undercounting storage.
        return {ok:false,status:503,error:'تعذر بدء الرفع المجزأ'}
      }
    })
  }
  async putMultipartPart(path,number,bytes){
    return this.exclusive(path,async()=>{
      const row=this.session(path)
      if(!row||row.state!=='open'||!row.upload_id)return {ok:false,status:404,error:'جلسة الرفع غير متاحة'}
      const expected=expectedPartBytes(row.bytes,number)
      if(!expected||bytes.byteLength!==expected)return {ok:false,status:400,error:'حجم الجزء غير مطابق'}
      // Retrying a part replaces the same numbered part, not a second reservation.
      await this.scheduleCleanup()
      this.ctx.storage.sql.exec('UPDATE multipart SET touched=? WHERE path=?',Date.now(),path)
      const upload=this.env.APKS.resumeMultipartUpload(path,row.upload_id)
      const part=await upload.uploadPart(number,bytes)
      const parts=JSON.parse(row.parts).filter(p=>p.partNumber!==number)
      parts.push({partNumber:number,etag:part.etag,bytes:expected})
      this.ctx.storage.sql.exec('UPDATE multipart SET parts=?,touched=? WHERE path=?',JSON.stringify(parts),Date.now(),path)
      return {ok:true,partNumber:number}
    })
  }
  async finishMultipart(path){
    return this.exclusive(path,async()=>{
      const row=this.session(path)
      if(!row||!row.upload_id)return {ok:false,status:404,error:'جلسة الرفع غير متاحة'}
      const parts=completedParts(row.bytes,JSON.parse(row.parts))
      if(!parts)return {ok:false,status:409,error:'بعض أجزاء الملف غير مكتملة'}
      // Recover a completion whose response was lost, without writing a second object.
      let object=await this.env.APKS.head(path)
      if(!object&&row.state==='open'){
        this.ctx.storage.sql.exec('UPDATE multipart SET touched=? WHERE path=?',Date.now(),path)
        object=await this.env.APKS.resumeMultipartUpload(path,row.upload_id).complete(parts)
      }
      if(!object||object.size!==row.bytes)return {ok:false,status:409,error:'تعذر تأكيد حجم الملف المكتمل'}
      this.ctx.storage.sql.exec("UPDATE multipart SET state='complete',touched=? WHERE path=?",Date.now(),path)
      return {ok:true,path,size:object.size}
    })
  }
  async abortMultipart(path,staleBefore=null){
    return this.exclusive(path,async()=>{
      const row=this.session(path)
      if(!row)return {ok:true}
      if(staleBefore!==null&&row.touched>staleBefore)return {ok:true,skipped:true}
      // Never delete an object that may just have completed or already been published.
      const object=await this.env.APKS.head(path)
      if(object){
        if(object.size!==row.bytes)return {ok:false,status:409,error:'حجم الملف غير مطابق؛ يلزم مراجعة التخزين'}
        this.ctx.storage.sql.exec("UPDATE multipart SET state='complete',touched=? WHERE path=?",Date.now(),path)
        return {ok:true,completed:true,path,size:object.size}
      }
      if(row.state==='complete')return {ok:false,status:409,error:'حالة الملف المكتمل غير مؤكدة'}
      if(row.upload_id)await this.env.APKS.resumeMultipartUpload(path,row.upload_id).abort()
      // A starting session with no upload ID could not have accepted any parts.
      this.release(path)
      return {ok:true}
    })
  }
  async alarm(){
    const cutoff=Date.now()-EXPIRY_MS
    const rows=this.ctx.storage.sql.exec("SELECT path FROM multipart WHERE state!='complete' AND touched<=? LIMIT 10",cutoff).toArray()
    for(const row of rows){
      try{await this.abortMultipart(row.path,cutoff)}catch{/* keep reservation on uncertain outcome */}
    }
    const remaining=this.ctx.storage.sql.exec("SELECT path FROM multipart WHERE state!='complete' LIMIT 1").toArray()
    if(remaining.length)await this.ctx.storage.setAlarm(Date.now()+60*60*1000)
  }
  permitRead(kind='apk'){
    const image=kind==='media'
    const prefix=image?'media:':''
    const now=new Date().toISOString()
    const keys=[prefix+'month:'+now.slice(0,7),prefix+'day:'+now.slice(0,10)]
    return this.ctx.storage.transactionSync(()=>{
      for(const [i,key] of keys.entries()){
        const r=this.ctx.storage.sql.exec('SELECT count FROM counters WHERE period=?',key).toArray()[0]
        if((r?.count||0)>=(i===0?(image?1000000:500000):(image?50000:20000)))return false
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
async function sbRpc(env,who,name,args){
  const r=await fetch(new URL('/rest/v1/rpc/'+name,env.SUPABASE_URL),{method:'POST',headers:{apikey:env.SUPABASE_KEY,Authorization:'Bearer '+who.token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(args),cache:'no-store',signal:AbortSignal.timeout(12000)})
  if(!r.ok)fail(r.status===401||r.status===403?403:409,'تعذر تأكيد عملية النشر؛ راجع حالة المصدر')
  return r.json()
}
async function trustedApkPublication(env,who,sourceId){
  if(!validId(sourceId))fail(400,'المصدر غير صالح')
  if(!/^[0-9a-f]{64}$/i.test(env.TRUSTED_APK_HMAC_KEY||''))fail(503,'النشر المباشر للملفات غير مهيأ')
  const [source]=await sb(env,'/rest/v1/app_download_sources',who.token,{id:'eq.'+sourceId,status:'eq.pending',source_type:'eq.hosted_file',select:'id,app_id,storage_path,created_by,platform',limit:'1'})
  if(!source||source.created_by!==who.id||source.platform!=='android'||!validId(source.app_id)||!validPath(source.storage_path)||!ownedMultipartPath(source.storage_path,who.id,source.app_id))fail(403,'المصدر غير متاح')
  const [app]=await sb(env,'/rest/v1/apps',who.token,{id:'eq.'+source.app_id,select:'id,developer_id,submitted_by,listing_source,status',limit:'1'})
  if(!app||app.listing_source!=='developer'||!['pending','published'].includes(app.status)||!validId(app.developer_id)||(app.status==='pending'&&app.submitted_by!==who.id))fail(403,'التطبيق غير متاح')
  const [dev]=await sb(env,'/rest/v1/developers',who.token,{id:'eq.'+app.developer_id,user_id:'eq.'+who.id,status:'eq.approved',is_trusted:'eq.true',is_verified:'eq.true',select:'id',limit:'1'})
  if(!dev)fail(403,'النشر المباشر للناشر الموثوق فقط')
  const path=source.storage_path,object=await env.APKS.head(path),ledger=quota(env)
  if(!object||!validApkSize(object.size)||!await ledger.verifiedUpload(path,object.size))fail(409,'تعذر التحقق من اكتمال الملف في التخزين')
  const args={p_app_id:app.id,p_source_id:sourceId,p_path:path,p_size:object.size,...await apkProof(env.TRUSTED_APK_HMAC_KEY,'publish',who.id,app.id,sourceId,path,object.size)}
  const result=await sbRpc(env,who,'trusted_publish_hosted_apk',args)
  if(result?.published_id!==sourceId||!Array.isArray(result.retired))fail(503,'تعذر تأكيد النشر')
  let cleanupPending=0
  for(const old of result.retired){
    if(old.storage_deleted_at)continue
    try{
      // No client-supplied archive path; database-issued immutable retired rows only.
      if(!validId(old.id)||old.status!=='archived'||!validPath(old.storage_path)||old.storage_path===path||old.storage_path.split('/')[1]!==app.id||!await ledger.canDelete(old.storage_path))throw Error('manual cleanup')
      await env.APKS.delete(old.storage_path)
      if(await env.APKS.head(old.storage_path))throw Error('delete not confirmed')
      await ledger.release(old.storage_path)
      const marked=await sbRpc(env,who,'trusted_mark_apk_deleted',{p_app_id:app.id,p_source_id:old.id,p_path:old.storage_path,...await apkProof(env.TRUSTED_APK_HMAC_KEY,'cleanup',who.id,app.id,old.id,old.storage_path,0)})
      if(marked!==old.id)throw Error('cleanup not confirmed')
    }catch{cleanupPending++}
  }
  return {publishedId:sourceId,cleanupPending}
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
function mediaPublicUrl(u,path){return u.origin+'/media/'+path}
async function publishedMedia(env,u,path){
  const appId=path.split('/')[0],url=mediaPublicUrl(u,path)
  const [app]=await sb(env,'/rest/v1/apps',null,{id:'eq.'+appId,status:'eq.published',select:'id,icon_url,icon_original_url',limit:'1'})
  if(!app)return false
  if(app.icon_url===url||app.icon_original_url===url)return true
  // Exact URL match and same published application; no public bucket listing or draft access.
  for(const field of ['image_url','original_url']){
    const [shot]=await sb(env,'/rest/v1/app_screenshots',null,{app_id:'eq.'+appId,[field]:'eq.'+url,select:'id',limit:'1'})
    if(shot)return true
  }
  return false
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
  if(req.method==='GET'&&u.pathname.startsWith('/media/')){
    const path=u.pathname.slice(7)
    if(!validMediaPath(path)||u.search||!await publishedMedia(env,u,path))fail(404,'الصورة غير متاحة')
    if(!await quota(env).permitRead('media'))fail(429,'بلغ عرض الصور حد الاستخدام الاحترازي')
    const object=await env.APKS.get(path)
    if(!object)fail(404,'الصورة غير متاحة')
    return new Response(object.body,{headers:{'Content-Type':mediaMime(path),'Content-Length':String(object.size),'Cache-Control':'public, max-age=60','X-Content-Type-Options':'nosniff'}})
  }
  const who=await identity(req,env)
  if(req.method==='POST'&&u.pathname==='/trusted-publish-apk')return json(await trustedApkPublication(env,who,u.searchParams.get('source')))
  if(req.method==='POST'&&u.pathname==='/check-link'){
    if(!who.admin)fail(403,'غير مصرح')
    let body
    try{body=JSON.parse(new TextDecoder().decode(await readMediaBody(req.body,4096)))}catch{fail(400,'طلب غير صالح')}
    return json(await checkTrustedLink(body?.url))
  }
  if(req.method==='GET'&&u.pathname==='/media-preview'&&who.admin){
    const path=u.searchParams.get('path')
    if(!validMediaPath(path))fail(400,'مسار الصورة غير صالح')
    await canUpload(env,who,path.split('/')[0])
    const object=await env.APKS.get(path)
    if(!object)fail(404,'الصورة غير متاحة')
    return new Response(object.body,{headers:{'Content-Type':mediaMime(path),'Content-Length':String(object.size),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
  }
  if(req.method==='GET'&&u.pathname==='/media-import'&&who.admin){
    const url=storeImageUrl(u.searchParams.get('url'))
    if(!url)fail(400,'رابط صورة المتجر غير مدعوم')
    const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'image/webp,image/png,image/jpeg'}})
    const mime=(response.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase()
    if(!response.ok||Number(response.headers.get('Content-Length'))>MEDIA_MAX_BYTES)fail(413,'صورة المتجر غير متاحة أو أكبر من 10 MB')
    let bytes
    try{bytes=await readMediaBody(response.body,MEDIA_MAX_BYTES)}catch{fail(413,'حجم الصورة غير صالح')}
    if(!validRaster(bytes,mime))fail(415,'نوع صورة المتجر غير صالح')
    return new Response(bytes,{headers:{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
  }
  if(req.method==='POST'&&u.pathname==='/media-upload'&&who.admin){
    const appId=u.searchParams.get('app'),kind=u.searchParams.get('kind'),variant=u.searchParams.get('variant')
    await canUpload(env,who,appId)
    if(!Object.hasOwn(MEDIA_PREVIEW_LIMITS,kind)||!['preview','original'].includes(variant))fail(400,'نوع الصورة غير صالح')
    const max=variant==='preview'?MEDIA_PREVIEW_LIMITS[kind]:MEDIA_MAX_BYTES
    const mime=req.headers.get('Content-Type')
    if(variant==='preview'&&mime!=='image/webp')fail(415,'نسخة العرض يجب أن تكون WebP')
    if(!['image/png','image/jpeg','image/webp'].includes(mime))fail(415,'نوع الصورة غير صالح')
    if(Number(req.headers.get('Content-Length'))>max)fail(413,'الصورة أكبر من الحد المسموح')
    let bytes
    try{bytes=await readMediaBody(req.body,max)}catch{fail(413,'حجم الصورة غير صالح')}
    if(!validRaster(bytes,mime))fail(415,'محتوى الصورة غير صالح')
    const path=await mediaKey(appId,bytes,mime)
    const result=await quota(env).storeMedia(path,bytes,mime)
    return json(result.ok?{...result,url:mediaPublicUrl(u,path)}:result,result.ok?201:result.status||503)
  }
  if(req.method==='GET'&&u.pathname==='/usage'&&who.admin)return json(await quota(env).usage())
  if(req.method==='GET'&&u.pathname==='/check'&&who.admin){
    const path=u.searchParams.get('path')
    if(!validPath(path))fail(400,'مسار غير صالح')
    return json({exists:!!await env.APKS.head(path)})
  }
  if(req.method==='POST'&&u.pathname==='/multipart/start'){
    const appId=u.searchParams.get('app')
    await canUpload(env,who,appId)
    const size=Number(u.searchParams.get('size'))
    if(!validApkSize(size)||size<=SINGLE_APK_BYTES)fail(413,'حجم الملف المجزأ غير صالح (الحد 200 MB)')
    const path=who.id+'/'+appId+'/r2/'+crypto.randomUUID()+'.apk'
    const result=await quota(env).beginMultipart(path,size)
    return json(result,result.ok?201:result.status||503)
  }
  if(req.method==='POST'&&['/multipart/part','/multipart/complete','/multipart/abort'].includes(u.pathname)){
    const appId=u.searchParams.get('app'),path=u.searchParams.get('path')
    if(!validPath(path)||!validId(appId)||!ownedMultipartPath(path,who.id,appId))fail(403,'جلسة رفع غير مصرح بها')
    await canUpload(env,who,appId)
    const ledger=quota(env)
    let result
    if(u.pathname==='/multipart/part'){
      const number=Number(u.searchParams.get('number')),length=Number(req.headers.get('Content-Length'))
      if(!Number.isInteger(number)||number<1||number>Math.ceil(MAX_APK_BYTES/PART_BYTES)||length<1||length>PART_BYTES||!Number.isSafeInteger(length))fail(413,'الجزء غير صالح')
      if(req.headers.get('Content-Type')!==APK_MIME)fail(415,'نوع الملف غير صالح')
      let bytes
      try{bytes=await readExactPart(req.body,length)}catch{fail(400,'طول الجزء غير مطابق')}
      result=await ledger.putMultipartPart(path,number,bytes)
    }else if(u.pathname==='/multipart/complete')result=await ledger.finishMultipart(path)
    else result=await ledger.abortMultipart(path)
    return json(result,result.ok?200:result.status||503)
  }
  if(req.method==='POST'&&u.pathname==='/upload'){
    const appId=u.searchParams.get('app')
    await canUpload(env,who,appId)
    const size=Number(req.headers.get('Content-Length'))
    if(!Number.isSafeInteger(size)||size<5||size>SINGLE_APK_BYTES||!req.body)fail(413,'حجم الملف غير صالح (الحد 90 MB)')
    if(req.headers.get('Content-Type')!=='application/vnd.android.package-archive')fail(415,'نوع الملف غير صالح')
    const path=who.id+'/'+appId+'/r2/'+crypto.randomUUID()+'.apk'
    const ledger=quota(env)
    if(!await ledger.reserve(path,size))fail(413,'بلغ عدد حجوزات الرفع الحد الاحترازي')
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
    const archived=await sb(env,'/rest/v1/app_download_sources',who.token,{storage_path:'eq.'+path,status:'eq.archived',select:'id',limit:'1'})
    if(!archived.length)fail(409,'لا يوجد مصدر مؤرشف لهذا الملف؛ تنظيف الملفات اليتيمة يحتاج مساراً منفصلاً')
    if(!await quota(env).canDelete(path))fail(409,'الرفع المجزأ لم يكتمل بعد')
    await env.APKS.delete(path)
    await quota(env).release(path)
    return json({ok:true})
  }
  fail(404,'المسار غير متاح')
}
export default {async fetch(req,env){
  const origin=req.headers.get('Origin')
  const allow=origin!==null&&(origin===env.STORE_ORIGIN||origin===env.STORE_PAGES_ORIGIN)
  const cors={'Vary':'Origin',...(allow?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type'}:{})}
  if(req.method==='OPTIONS')return new Response(null,{status:allow?204:403,headers:cors})
  let res
  try{res=await handle(req,env)}catch(e){res=json({error:e instanceof HttpError?e.message:'تعذر إكمال عملية التخزين'},e instanceof HttpError?e.status:503)}
  const headers=new Headers(res.headers)
  for(const [k,v] of Object.entries(cors))headers.set(k,v)
  return new Response(res.body,{status:res.status,headers})
}}
