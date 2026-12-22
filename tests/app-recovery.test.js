import {test} from 'node:test'
import assert from 'node:assert/strict'
import {appNameKey,findDuplicateApp,duplicateAppError} from '../src/features/appIdentity.js'
import {boundedRequest} from '../src/features/requestTimeout.js'
import {buildDownloadOptions} from '../src/features/downloadOptions.js'
test('duplicate app name ignores case, whitespace, Arabic vowel marks and archived records',()=>{
  const existing={id:'a',name:'شام كاش',status:'published'}
  assert.equal(appNameKey('  شَام   كاش  '),'شام كاش')
  assert.equal(appNameKey('ＦＯＯ'),'foo')
  assert.equal(findDuplicateApp('شام  كاش',[existing]),existing)
  assert.equal(findDuplicateApp('شام كاش',[existing],'a'),undefined)
  assert.equal(findDuplicateApp('شام كاش',[{...existing,status:'archived'}]),undefined)
  assert.equal(duplicateAppError({code:'23505',message:'app_name_conflict'}),true)
  assert.equal(duplicateAppError({code:'23505',message:'slug_unique'}),false)
})
test('unpublished APK is never offered; approved APK-only app shows direct download',()=>{
  const src={id:'file',source_type:'hosted_file',storage_path:'owner/app/a.apk',platform:'android',status:'published'}
  for(const status of ['pending','rejected','archived'])assert.deepEqual(buildDownloadOptions({app_download_sources:[{...src,status}]}),[])
  const options=buildDownloadOptions({app_download_sources:[src]})
  assert.equal(options[0].options[0].kind,'apk')
  assert.match(options[0].options[0].label,/APK مباشر/)
})
test('request deadline returns a retryable error even for a request that never settles',async()=>{
  let aborted=false
  const result=await boundedRequest(signal=>{signal.addEventListener('abort',()=>aborted=true);return new Promise(()=>{})},5)
  assert.ok(result.error);assert.equal(aborted,true)
  assert.deepEqual(await boundedRequest(()=>Promise.resolve({data:[1],error:null}),50),{data:[1],error:null})
  assert.ok((await boundedRequest(()=>Promise.reject(new Error('network')),50)).error)
})
