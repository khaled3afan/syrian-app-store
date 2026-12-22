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
