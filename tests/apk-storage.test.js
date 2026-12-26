import test from 'node:test'
import assert from 'node:assert/strict'
import {isR2Path,r2DownloadUrl,uploadApk,MAX_APK_BYTES,r2Request} from '../src/features/apkStorage.js'
const id='00000000-0000-4000-8000-000000000001'
const path=id+'/'+id+'/r2/'+id+'.apk'
test('recognizes only R2 path format and encodes download id',()=>{
  assert.equal(isR2Path(path),true)
  for(const x of [null,id+'/'+id+'/old.apk',path+'/other',path.replace('/r2/','/../')])assert.equal(isR2Path(x),false)
  assert.match(r2DownloadUrl('a&b'),/id=a%26b$/)
})
test('rejects invalid and oversized uploads before network access',async()=>{
  await assert.rejects(uploadApk({},id,{name:'test.zip',size:6}))
  await assert.rejects(uploadApk({},id,{name:'test.apk',size:MAX_APK_BYTES+1}))
})
test('requires session for private Worker requests',async()=>{
  await assert.rejects(r2Request({auth:{getSession:async()=>({data:{session:null}})}},'/usage'),/الدخول/)
})

test('200 MB uses correctly sized parts, retries a failed part, and confirms completion',async()=>{
  const {APK_PART_BYTES,DIRECT_APK_BYTES}=await import('../src/features/apkStorage.js')
  const size=MAX_APK_BYTES
  const file={name:'large.apk',size,slice:(start,end)=>({size:end-start})}
  const progress=[],parts=[]
  let failed=false
  const request=async(_,route,options)=>{
    const u=new URL(route,'https://test.invalid')
    if(u.pathname==='/multipart/start'){assert.equal(Number(u.searchParams.get('size')),size);return {path,partBytes:APK_PART_BYTES}}
    if(u.pathname==='/multipart/part'){
      const n=Number(u.searchParams.get('number'))
      if(n===2&&!failed){failed=true;throw Error('network')}
      parts.push(options.body.size);return {partNumber:n}
    }
    if(u.pathname==='/multipart/complete')return {path,size}
    throw Error(route)
  }
  assert.ok(size>DIRECT_APK_BYTES)
  assert.equal(await uploadApk({},id,file,{request,sleep:async()=>{},onProgress:p=>progress.push(p)}),path)
  assert.equal(parts.length,Math.ceil(size/APK_PART_BYTES))
  assert.equal(parts.reduce((a,b)=>a+b,0),size)
  assert.ok(parts.slice(0,-1).every(n=>n===APK_PART_BYTES))
  assert.equal(progress.at(-1),100)
})
test('multipart failure aborts and does not publish a partial file',async()=>{
  const {APK_PART_BYTES,DIRECT_APK_BYTES}=await import('../src/features/apkStorage.js')
  const calls=[]
  const file={name:'large.apk',size:DIRECT_APK_BYTES+1,slice:(a,b)=>({size:b-a})}
  await assert.rejects(uploadApk({},id,file,{sleep:async()=>{},request:async(_,route)=>{
    calls.push(route)
    if(route.startsWith('/multipart/start'))return {path,partBytes:APK_PART_BYTES}
    if(route.startsWith('/multipart/abort'))return {ok:true}
    throw Error('failure')
  }}))
  assert.equal(calls.filter(s=>s.startsWith('/multipart/part')).length,3)
  assert.ok(calls.at(-1).startsWith('/multipart/abort'))
  assert.ok(!calls.some(x=>x.startsWith('/multipart/complete')))
})
test('usage warning is at 9 GB, not interpreted as a hard limit',async()=>{
  const {storageUsageState}=await import('../src/features/storageUsage.js')
  assert.equal(storageUsageState({bytes:8_999_999_999,warningAt:9e9}).warn,false)
  assert.equal(storageUsageState({bytes:9e9,warningAt:9e9}).warn,true)
  assert.equal(storageUsageState({bytes:10e9,warningAt:9e9}).warn,true)
  assert.equal(storageUsageState({bytes:8e9,limit:8e9}).legacy,true)
})
