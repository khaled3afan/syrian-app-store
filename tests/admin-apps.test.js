import test from 'node:test'
import assert from 'node:assert/strict'
import {filterAdminApps,appCategoryIds,bulkEligibility,applyBulkApps,adminTasks} from '../src/features/adminApps.js'
const app={id:'one',name:'أحمد',category_id:'primary',app_categories:[{category_id:'secondary'}],status:'published',updated_at:'2026-12-26T00:00:00Z',created_at:'2026-12-25'}
const second={...app,id:'two',name:'تطبيق',status:'pending',category_id:null,app_categories:[],created_at:'2026-12-26',developer:{full_name:'خالد'}}
test('admin list filters by normalized name, developer, state and all attached categories',()=>{
  assert.deepEqual(appCategoryIds(app),['primary','secondary'])
  assert.deepEqual(filterAdminApps([app,second],{query:'احمد',category:'secondary'}),[app])
  assert.deepEqual(filterAdminApps([app,second],{query:'خالد',category:'none',status:'pending'}),[second])
  assert.deepEqual(filterAdminApps([app,second]),[second,app])
  assert.deepEqual(filterAdminApps([app,second],{sort:'name'}),[app,second])
})
test('bulk selection rejects mixed publish/archive states, drafts, duplicates and more than fifty',()=>{
  assert.equal(bulkEligibility([app],'archive'),true)
  assert.equal(bulkEligibility([second],'publish'),true)
  assert.equal(bulkEligibility([app,second],'archive'),false)
  assert.equal(bulkEligibility([{...second,status:'draft'}],'publish'),false)
  assert.equal(bulkEligibility([app,app],'archive'),false)
  assert.equal(bulkEligibility(Array.from({length:51},(_,i)=>({...app,id:String(i)})),'archive'),false)
  assert.equal(bulkEligibility([{...app,updated_at:null}],'archive'),false)
  assert.equal(bulkEligibility([app,second],'category_replace'),true)
})
test('bulk RPC sends only selected IDs and their original revisions and confirms result',async()=>{
  const client={rpc(name,args){assert.equal(name,'admin_bulk_apps');assert.deepEqual(args,{p_action:'category_add',p_category_id:'new',p_selection:[{id:'one',status:'published',updated_at:app.updated_at}]});return {abortSignal:async()=>({data:{affected:1,action:'category_add'}})}}}
  assert.equal(await applyBulkApps(client,[app],'category_add','new'),1)
  const stale={rpc:()=>({abortSignal:async()=>({error:{message:'bulk_stale_selection'}})})}
  await assert.rejects(()=>applyBulkApps(stale,[app],'archive'),/تغيرت/)
  const uncertain={rpc:()=>({abortSignal:async()=>({data:{affected:0,action:'archive'}})})}
  await assert.rejects(()=>applyBulkApps(uncertain,[app],'archive'),/لم يصل/)
  await assert.rejects(()=>applyBulkApps(client,[app],'category_add'),/غير مناسب/)
})
test('task queue counts actual pending rows, drafts and reports separately',()=>{
  const tasks=adminTasks({apps:[second],allApps:[app,second,{status:'draft'}],developers:[],sources:[{}],versions:[{}],changes:[{}],transfers:[],reports:[]})
  assert.deepEqual(tasks.map(t=>t.count),[1,1,2,0,1,0])
})
