import test from 'node:test'
import assert from 'node:assert/strict'
import {permissionList,trustedDeveloper,confirmedRpc} from '../src/features/staffAccess.js'
test('only explicit supported permissions are recognized',()=>{
  assert.deepEqual(permissionList(['reports','admin','categories','reports',null]),['reports','categories'])
  assert.deepEqual(permissionList(null),[])
})
test('direct publisher must be approved, verified and trusted',()=>{
  assert.equal(trustedDeveloper({status:'approved',is_verified:true,is_trusted:true}),true)
  assert.equal(trustedDeveloper({status:'suspended',is_verified:true,is_trusted:true}),false)
  assert.equal(trustedDeveloper({status:'approved',is_verified:false,is_trusted:true}),false)
})
test('RPC checks errors and confirms expected identity',async()=>{
  const client={rpc:async()=>({data:'correct'})}
  assert.equal(await confirmedRpc(client,'ignored',{},'correct'),'correct')
  await assert.rejects(()=>confirmedRpc(client,'ignored',{},'wrong'),/تأكيد/)
  await assert.rejects(()=>confirmedRpc({rpc:async()=>({error:{message:'denied'}})},'ignored',{}),/denied/)
})
