import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {DatabaseSync} from 'node:sqlite'
import {MAX_APK_BYTES,PART_BYTES,SINGLE_APK_BYTES,expectedPartBytes,completedParts,readExactPart,ownedMultipartPath} from '../cloudflare/multipart.mjs'

// Exercise the checked-in DO with SQLite and a size-only R2 fake, without production resources.
const script=(await readFile(new URL('../cloudflare/apk-worker.mjs',import.meta.url),'utf8'))
  .replace("import { DurableObject } from 'cloudflare:workers'","class DurableObject {constructor(ctx,env){this.ctx=ctx;this.env=env}}")
  .replace("'./multipart.mjs'",JSON.stringify(new URL('../cloudflare/multipart.mjs',import.meta.url).href))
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
    head:async(key)=>objects.get(key)||null
  }
  return {ledger:new ApkQuota(ctx,{APKS:bucket}),db,objects,uploads}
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
