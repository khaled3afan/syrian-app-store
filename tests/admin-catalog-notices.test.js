import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCatalogFile,portableApp,catalogRpc} from '../src/features/adminCatalog.js'
import {noticeKeys,newlyUnread,fetchNoticeFeed} from '../src/features/adminNotices.js'
const sample={name:'New app',slug:'new-app',description:'Demo',platform:'android',status:'published',id:'private-id',submitted_by:'private-user',sources:[{storage_path:'private/file.apk'}],icon_url:'private/image.png',category_slugs:['tools'],platforms:[{platform:'android',store_url:'https://example.invalid/store',website_url:null,id:'old-id'}]}
const snapshot={format:'syrian-app-store/catalog',version:1,apps:[sample]}
const fake=(response,calls)=>({rpc(name,args){calls.push({name,args});return {abortSignal(){return Promise.resolve(response)}}}})
test('catalog envelope validated and import strips all ownership, status and media fields',()=>{
  assert.deepEqual(parseCatalogFile(JSON.stringify(snapshot)),[sample])
  assert.throws(()=>parseCatalogFile('{"apps":[]}'))
  assert.throws(()=>parseCatalogFile(JSON.stringify({...snapshot,version:2})))
  assert.throws(()=>parseCatalogFile(JSON.stringify({...snapshot,apps:[null]})))
  const payload=portableApp(sample)
  for(const key of ['id','submitted_by','status','sources','icon_url'])assert.equal(Object.hasOwn(payload,key),false)
  assert.equal(Object.hasOwn(payload.platforms[0],'id'),false)
  assert.deepEqual(payload.category_slugs,['tools'])
})
test('preview never applies; explicit apply requires complete confirmed count',async()=>{
  const calls=[],response={items:[{reason:null}],blocked:0,applied:0}
  await catalogRpc(fake({data:response},calls),'import',[sample],false)
  assert.equal(calls[0].args.p_apply,false)
  assert.equal(Object.hasOwn(calls[0].args.p_apps[0],'status'),false)
  await assert.rejects(catalogRpc(fake({data:response},calls),'import',[sample],true))
  await assert.rejects(catalogRpc(fake({data:response},calls),'import',Array(51).fill(sample)))
  await assert.rejects(catalogRpc(fake({error:{message:'catalog_import_conflict'}},calls),'import',[sample],true))
  assert.equal((await catalogRpc(fake({data:{...response,applied:1}},calls),'import',[sample],true)).applied,1)
})
test('export checks format and forwards no arguments or secret fields',async()=>{
  const calls=[]
  assert.deepEqual(await catalogRpc(fake({data:snapshot},calls),'export'),snapshot)
  assert.deepEqual(calls,[{name:'admin_catalog_export',args:{}}])
  await assert.rejects(catalogRpc(fake({data:{apps:[]}},calls),'export'))
})
test('notice feed exposes unread keys only and no flood on initial load',async()=>{
  const feed={total:3,unread:2,items:[{notice_key:'a',is_read:true},{notice_key:'b',is_read:false},{notice_key:'c',is_read:false}]}
  assert.deepEqual(noticeKeys(feed),['b','c'])
  assert.deepEqual(newlyUnread(null,feed),[])
  assert.deepEqual(newlyUnread(new Set(['b']),feed),['c'])
  const calls=[]
  assert.deepEqual(await fetchNoticeFeed(fake({data:feed},calls),['a']),feed)
  assert.deepEqual(calls[0].args,{p_seen:['a']})
  await assert.rejects(fetchNoticeFeed(fake({data:{total:0,unread:1,items:[]}},calls)))
})
