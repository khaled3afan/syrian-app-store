import test from 'node:test'
import assert from 'node:assert/strict'
import {publishHostedApk,cleanupRetiredApk} from '../src/features/apkPublication.js'
const source={id:'new',app_id:'app',status:'pending',storage_path:'new.apk'}
const retired={id:'old',status:'archived',storage_path:'old.apk'}
test('replacement checks the file then commits before any cleanup',async()=>{
  const events=[]
  const client={rpc:async(name,args)=>{events.push('publish');assert.equal(name,'publish_hosted_apk');assert.deepEqual(args,{p_app_id:'app',p_source_id:'new',p_expected_status:'pending'});return {data:{published_id:'new',retired:[retired]}}}}
  assert.deepEqual(await publishHostedApk(client,source,{exists:async()=>{events.push('check');return true},cleanup:async(_,s)=>{events.push('cleanup');assert.equal(s.id,'old')}}),{cleanupPending:[]})
  assert.deepEqual(events,['check','publish','cleanup'])
})
test('failed or uncertain publication never deletes the old file',async()=>{
  for(const response of [{error:{message:'failed'}},{data:null},{data:{published_id:'wrong',retired:[retired]}}]){
    await assert.rejects(publishHostedApk({rpc:async()=>response},source,{exists:async()=>true,cleanup:()=>assert.fail('cleanup before confirmed publication')}))
  }
})
test('missing or retired target cannot publish',async()=>{
  const client={rpc:()=>assert.fail('should not publish')}
  await assert.rejects(publishHostedApk(client,source,{exists:async()=>false}))
  await assert.rejects(publishHostedApk(client,{...source,status:'archived'},{exists:async()=>true}))
})
test('cleanup failure does not mark a committed publication as failed',async()=>{
  const client={rpc:async()=>({data:{published_id:'new',retired:[retired]}})}
  assert.deepEqual(await publishHostedApk(client,source,{exists:async()=>true,cleanup:async()=>{throw Error('storage unavailable')}}),{cleanupPending:['old']})
})
test('cleanup skips already-deleted bytes and refuses a live source',async()=>{
  const client={from:()=>assert.fail('no request')}
  await cleanupRetiredApk(client,{...retired,storage_deleted_at:'2026-12-26'})
  await assert.rejects(cleanupRetiredApk(client,{...retired,status:'published'}))
})
