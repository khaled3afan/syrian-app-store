import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {mediaKey} from '../cloudflare/media.mjs'
import {MAX_APK_BYTES,PART_BYTES,SINGLE_APK_BYTES,expectedPartBytes,completedParts,readExactPart,ownedMultipartPath} from '../cloudflare/multipart.mjs'

// Exercise the checked-in DO with SQLite and a size-only R2 fake, without production resources.
const script=(await readFile(new URL('../cloudflare/apk-worker.mjs',import.meta.url),'utf8'))
  .replace("import { DurableObject } from 'cloudflare:workers'","class DurableObject {constructor(ctx,env){this.ctx=ctx;this.env=env}}")
  .replace("'./multipart.mjs'",JSON.stringify(new URL('../cloudflare/multipart.mjs',import.meta.url).href))
  .replace("'./media.mjs'",JSON.stringify(new URL('../cloudflare/media.mjs',import.meta.url).href))
  .replace("'./link-check.mjs'",JSON.stringify(new URL('../cloudflare/link-check.mjs',import.meta.url).href))
  .replace("'./trusted-apk.mjs'",JSON.stringify(new URL('../cloudflare/trusted-apk.mjs',import.meta.url).href))
const {ApkQuota,default:worker}=await import('data:text/javascript;base64,'+Buffer.from(script).toString('base64'))
const id='00000000-0000-4000-8000-000000000001'
const other='00000000-0000-4000-8000-000000000002'
const path=id+'/'+id+'/r2/'+other+'.apk'
function fake(){
  const db=new DatabaseSync(':memory:')
  let alarm=null
  const ctx={storage:{
    sql:{exec(query,...args){const st=db.prepare(query);const rows=st.columns().length?st.all(...args):(st.run(...args),[]);return {toArray:()=>rows,one:()=>rows[0]}}},
    transactionSync(fn){db.exec('BEGIN');try{const val=fn();db.exec('COMMIT');return val}catch(e){db.exec('ROLLBACK');throw e}},
    getAlarm:async()=>alarm,setAlarm:async(value)=>{alarm=value}
  }}
  const objects=new Map(),uploads=new Map()
  let putCount=0
  const bucket={
    createMultipartUpload:async(key)=>{uploads.set(key,new Map());return {uploadId:'upload-'+key}},
    resumeMultipartUpload:(key,uploadId)=>{
      assert.equal(uploadId,'upload-'+key)
      return {
        uploadPart:async(number,value)=>{const parts=uploads.get(key);if(!parts)throw Error('missing');const etag='etag-'+(++putCount);parts.set(number,{bytes:value.byteLength,etag});return {partNumber:number,etag}},
        complete:async(parts)=>{const stored=uploads.get(key);if(!stored)throw Error('missing');let size=0;for(const p of parts){const v=stored.get(p.partNumber);assert.equal(v.etag,p.etag);size+=v.bytes}const result={size};objects.set(key,result);uploads.delete(key);return result},
        abort:async()=>{uploads.delete(key)}
      }
    },
    head:async(key)=>objects.get(key)||null,
    put:async(key,bytes)=>{const result={size:bytes.byteLength,body:new Blob([bytes]).stream()};objects.set(key,result);return result},
    get:async(key)=>objects.get(key)||null
  }
  return {ledger:new ApkQuota(ctx,{APKS:bucket}),db,objects,uploads,bucket}
}
test('strict part geometry and exact bounded body length',async()=>{
  assert.equal(expectedPartBytes(MAX_APK_BYTES,1),PART_BYTES)
  assert.equal(expectedPartBytes(MAX_APK_BYTES,Math.ceil(MAX_APK_BYTES/PART_BYTES)+1),0)
  assert.equal(expectedPartBytes(MAX_APK_BYTES,Math.ceil(MAX_APK_BYTES/PART_BYTES)),MAX_APK_BYTES%PART_BYTES)
  assert.equal(completedParts(5,[{partNumber:1,etag:'a',bytes:4}]),null)
  assert.equal(ownedMultipartPath(path,other,id),false)
  assert.equal((await readExactPart(new Blob(['abc']).stream(),3)).byteLength,3)
  await assert.rejects(readExactPart(new Blob(['abc']).stream(),2))
  await assert.rejects(readExactPart(new Blob(['ab']).stream(),3))
})
test('DO multipart reservation crosses 9 GB, validates parts, and recovers repeat completion',async()=>{
  const {ledger,db,objects}=fake()
  db.prepare('INSERT INTO reservations VALUES (?,?)').run('historical-test',9e9)
  const size=SINGLE_APK_BYTES+1
  assert.equal((await ledger.beginMultipart(path,size)).ok,true)
  assert.equal(ledger.usage().warning,true)
  assert.equal(ledger.usage().bytes,9e9+size)
  assert.equal(ledger.canDelete(path),false)
  assert.equal((await ledger.finishMultipart(path)).ok,false)
  assert.equal((await ledger.putMultipartPart(path,1,new ArrayBuffer(1))).ok,false)
  for(let n=1;n<=Math.ceil(size/PART_BYTES);n++){
    const value=new ArrayBuffer(expectedPartBytes(size,n))
    assert.equal((await ledger.putMultipartPart(path,n,value)).ok,true)
    if(n===1)assert.equal((await ledger.putMultipartPart(path,n,value)).ok,true)
  }
  assert.deepEqual(await ledger.finishMultipart(path),{ok:true,path,size})
  assert.deepEqual(await ledger.finishMultipart(path),{ok:true,path,size})
  assert.equal((await ledger.abortMultipart(path)).completed,true)
  assert.equal(objects.get(path).size,size)
  assert.equal(ledger.canDelete(path),true)
  assert.equal(ledger.usage().bytes,9e9+size)
  db.close()
})
test('abort and expired multipart reservations free bytes only after cancellation',async()=>{
  const {ledger,db,uploads}=fake()
  const size=SINGLE_APK_BYTES+1
  assert.equal((await ledger.beginMultipart(path,size)).ok,true)
  assert.equal((await ledger.abortMultipart(path)).ok,true)
  assert.equal(ledger.usage().bytes,0)
  assert.equal(uploads.has(path),false)
  assert.equal((await ledger.beginMultipart(path,size)).ok,true)
  db.prepare('UPDATE multipart SET touched=? WHERE path=?').run(0,path)
  await ledger.alarm()
  assert.equal(ledger.usage().bytes,0)
  assert.equal(uploads.has(path),false)
  db.close()
})
test('Worker refuses unauthenticated and cross-owner multipart requests before touching R2',async()=>{
  const {ledger,db}=fake()
  const env={SUPABASE_URL:'https://db.test',SUPABASE_KEY:'test-key',STORE_ORIGIN:'https://store.test',QUOTA:{getByName:()=>ledger}}
  const originalFetch=globalThis.fetch
  globalThis.fetch=async(url)=>{
    const u=new URL(url)
    if(u.pathname==='/auth/v1/user')return Response.json({id:other})
    if(u.pathname==='/rest/v1/profiles')return Response.json([{role:'admin'}])
    if(u.pathname==='/rest/v1/apps')return Response.json([{id,developer_id:id,submitted_by:id,status:'published'}])
    throw Error('unexpected request '+u.pathname)
  }
  try{
    const route='https://worker.test/multipart/complete?app='+id+'&path='+encodeURIComponent(path)
    assert.equal((await worker.fetch(new Request(route,{method:'POST'}),env)).status,401)
    assert.equal((await worker.fetch(new Request(route,{method:'POST',headers:{Authorization:'Bearer test'}}),env)).status,403)
    const invalid='https://worker.test/multipart/start?app='+id+'&size='+(MAX_APK_BYTES+1)
    assert.equal((await worker.fetch(new Request(invalid,{method:'POST',headers:{Authorization:'Bearer test'}}),env)).status,413)
    assert.equal(ledger.usage().bytes,0)
  }finally{globalThis.fetch=originalFetch;db.close()}
})
test('media stores shared ledger bytes once per app and crosses 9 GB without refusing upload',async()=>{
  const {ledger,db,objects}=fake()
  db.prepare('INSERT INTO reservations VALUES (?,?)').run('historical',9e9)
  const bytes=new Uint8Array([137,80,78,71,13,10,26,10,...new Array(16).fill(0)]).buffer
  const key=await mediaKey(id,bytes,'image/png')
  assert.equal((await ledger.storeMedia(key,bytes,'image/png')).ok,true)
  assert.equal((await ledger.storeMedia(key,bytes,'image/png')).ok,true)
  assert.equal(objects.size,1)
  assert.equal(ledger.usage().bytes,9e9+bytes.byteLength)
  assert.equal(ledger.usage().warning,true)
  assert.equal((await ledger.storeMedia(key,bytes,'image/webp')).ok,false)
  db.close()
})
test('media upload requires admin; public read requires a published app and an exact reference',async()=>{
  const {ledger,db,bucket}=fake()
  const env={SUPABASE_URL:'https://db.test',SUPABASE_KEY:'test-key',STORE_ORIGIN:'https://store.test',QUOTA:{getByName:()=>ledger},APKS:bucket}
  const originalFetch=globalThis.fetch
  const bytes=new Uint8Array([137,80,78,71,13,10,26,10,...new Array(16).fill(0)]).buffer
  const path=await mediaKey(id,bytes,'image/png')
  const url='https://worker.test/media/'+path
  let admin=false,published=false,referenced=false
  globalThis.fetch=async(input,opts)=>{
    const u=new URL(input)
    if(u.pathname==='/auth/v1/user')return Response.json({id:other})
    if(u.pathname==='/rest/v1/profiles')return Response.json([{role:admin?'admin':'developer'}])
    if(u.pathname==='/rest/v1/apps'){
      if(u.searchParams.get('status')==='eq.published')return Response.json(published?[{id,icon_url:referenced?url:'https://other.test/icon.png'}]:[])
      return Response.json([{id,status:'draft'}])
    }
    if(u.pathname==='/rest/v1/app_screenshots')return Response.json([])
    throw Error('unexpected '+u.href)
  }
  try{
    const request=()=>new Request('https://worker.test/media-upload?app='+id+'&kind=icon&variant=original',{method:'POST',headers:{Authorization:'Bearer test','Content-Type':'image/png'},body:bytes})
    assert.equal((await worker.fetch(request(),env)).status,404)
    admin=true
    const response=await worker.fetch(request(),env)
    assert.equal(response.status,201)
    assert.equal((await response.json()).url,url)
    assert.equal((await worker.fetch(new Request(url),env)).status,404)
    published=true
    assert.equal((await worker.fetch(new Request(url),env)).status,404)
    referenced=true
    const shown=await worker.fetch(new Request(url),env)
    assert.equal(shown.status,200)
    assert.equal(shown.headers.get('Content-Type'),'image/png')
    assert.equal(shown.headers.get('X-Content-Type-Options'),'nosniff')
    assert.equal((await worker.fetch(new Request(url+'?draft=1'),env)).status,404)
  }finally{globalThis.fetch=originalFetch;db.close()}
})
test('store image relay is admin-only, bounded, and refuses redirects or arbitrary destinations',async()=>{
  const {ledger,db}=fake()
  const env={SUPABASE_URL:'https://db.test',SUPABASE_KEY:'test-key',STORE_ORIGIN:'https://store.test',QUOTA:{getByName:()=>ledger}}
  const originalFetch=globalThis.fetch
  let admin=false,requests=0,redirected=false
  globalThis.fetch=async(input,opts)=>{
    const u=new URL(input)
    if(u.pathname==='/auth/v1/user')return Response.json({id:other})
    if(u.pathname==='/rest/v1/profiles')return Response.json([{role:admin?'admin':'developer'}])
    assert.equal(u.hostname,'play-lh.googleusercontent.com')
    assert.equal(opts.redirect,'error')
    requests++
    if(redirected)throw Error('redirect blocked')
    return new Response(new Uint8Array([137,80,78,71,13,10,26,10,...new Array(16).fill(0)]),{headers:{'Content-Type':'image/png'}})
  }
  const req=url=>new Request('https://worker.test/media-import?url='+encodeURIComponent(url),{headers:{Authorization:'Bearer test'}})
  try{
    const safe='https://play-lh.googleusercontent.com/photo=w1200'
    assert.equal((await worker.fetch(req(safe),env)).status,404)
    admin=true
    assert.equal((await worker.fetch(req('https://127.0.0.1/image'),env)).status,400)
    assert.equal(requests,0)
    const result=await worker.fetch(req(safe),env)
    assert.equal(result.status,200)
    assert.equal((await result.arrayBuffer()).byteLength,24)
    redirected=true
    assert.equal((await worker.fetch(req(safe),env)).status,503)
  }finally{globalThis.fetch=originalFetch;db.close()}
})
test('link check route is admin-only, bounded and cannot request arbitrary destinations',async()=>{
  const env={SUPABASE_URL:'https://db.test',SUPABASE_KEY:'test-key',STORE_ORIGIN:'https://store.test'}
  const originalFetch=globalThis.fetch
  let admin=false,external=0
  globalThis.fetch=async(input,opts)=>{
    const u=new URL(input)
    if(u.pathname==='/auth/v1/user')return Response.json({id:other})
    if(u.pathname==='/rest/v1/profiles')return Response.json([{role:admin?'admin':'developer'}])
    assert.equal(u.hostname,'t.me')
    assert.equal(opts.method,'HEAD')
    assert.equal(opts.redirect,'manual')
    external++
    return new Response(null,{status:200})
  }
  const request=(url,auth=true)=>new Request('https://worker.test/check-link',{method:'POST',headers:auth?{Authorization:'Bearer test'}:{},body:JSON.stringify({url})})
  try{
    assert.equal((await worker.fetch(request('https://t.me/test',false),env)).status,401)
    assert.equal((await worker.fetch(request('https://t.me/test'),env)).status,403)
    admin=true
    assert.equal((await worker.fetch(request('x'.repeat(5000)),env)).status,400)
    assert.deepEqual(await (await worker.fetch(request('https://127.0.0.1/private'),env)).json(),{state:'manual'})
    assert.equal(external,0)
    assert.deepEqual(await (await worker.fetch(request('https://t.me/test'),env)).json(),{state:'responsive',status:200})
    assert.equal(external,1)
  }finally{globalThis.fetch=originalFetch}
})
test('trusted publication checks R2 and reservation, never deletes until confirmed RPC response',async()=>{
  const {ledger,db,objects,bucket}=fake()
  const old=id+'/'+id+'/r2/'+id+'.apk'
  const secret='ab'.repeat(32),calls=[]
  bucket.delete=async key=>{calls.push('delete:'+key);objects.delete(key)}
  const env={SUPABASE_URL:'https://db.test',SUPABASE_KEY:'test-key',STORE_ORIGIN:'https://store.test',TRUSTED_APK_HMAC_KEY:secret,QUOTA:{getByName:()=>ledger},APKS:bucket}
  const original=globalThis.fetch
  let trusted=true,confirm=false
  globalThis.fetch=async(input,opts)=>{
    const u=new URL(input)
    if(u.pathname==='/auth/v1/user')return Response.json({id})
    if(u.pathname==='/rest/v1/profiles')return Response.json([{role:'user'}])
    if(u.pathname==='/rest/v1/app_download_sources')return Response.json([{id:other,app_id:id,storage_path:path,created_by:id,platform:'android'}])
    if(u.pathname==='/rest/v1/apps')return Response.json([{id,developer_id:other,submitted_by:id,status:'published',listing_source:'developer'}])
    if(u.pathname==='/rest/v1/developers')return Response.json(trusted?[{id:other}]:[])
    if(u.pathname==='/rest/v1/rpc/trusted_publish_hosted_apk'){
      const args=JSON.parse(opts.body)
      assert.equal(args.p_path,path);assert.equal(args.p_size,12345);assert.match(args.p_mac,/^[0-9a-f]{64}$/);calls.push('publish')
      return confirm?Response.json({published_id:other,retired:[{id,storage_path:old,status:'archived'}]}):Response.json({error:'conflict'},{status:409})
    }
    if(u.pathname==='/rest/v1/rpc/trusted_mark_apk_deleted'){assert.equal(JSON.parse(opts.body).p_path,old);calls.push('mark');return Response.json(id)}
    throw Error('unexpected '+u.pathname)
  }
  const req=()=>new Request('https://worker.test/trusted-publish-apk?source='+other,{method:'POST',headers:{Authorization:'Bearer test'}})
  try{
    assert.equal((await worker.fetch(req(),env)).status,409)
    objects.set(path,{size:12345});objects.set(old,{size:4567});ledger.reserve(path,12345);ledger.reserve(old,4567)
    trusted=false;assert.equal((await worker.fetch(req(),env)).status,403);trusted=true
    assert.equal((await worker.fetch(req(),env)).status,409)
    assert.deepEqual(calls,['publish']);assert.ok(objects.has(old))
    confirm=true
    const response=await worker.fetch(req(),env)
    assert.equal(response.status,200);assert.deepEqual(await response.json(),{publishedId:other,cleanupPending:0})
    assert.deepEqual(calls,['publish','publish','delete:'+old,'mark']);assert.equal(objects.has(old),false);assert.ok(objects.has(path))
  }finally{globalThis.fetch=original;db.close()}
})
