import test from 'node:test'
import assert from 'node:assert/strict'
import {createPreviewClient} from '../src/preview/client.js'
test('preview visitor only sees published apps and cannot edit them',async()=>{
 const {client}=createPreviewClient()
 const {data}=await client.from('apps').select('*')
 assert.equal(data.length,8)
 assert.ok(data.every(a=>a.status==='published'))
 assert.ok((await client.from('apps').update({name:'changed'}).eq('slug','demo-wallet')).error)
 assert.ok((await client.auth.signInWithPassword({email:'fake',password:'fake'})).error)
})
test('preview admin can explore edits in memory, but storage and services are disabled',async()=>{
 const {client,setRole}=createPreviewClient()
 setRole('admin')
 assert.equal((await client.from('apps').select('*')).data.length,10)
 const {data}=await client.from('apps').update({name:'تعديل تجريبي'}).eq('slug','demo-wallet').select().single()
 assert.equal(data.name,'تعديل تجريبي')
 assert.ok((await client.functions.invoke('import-store')).error)
 assert.ok((await client.storage.from('app-files').upload()).error)
 assert.notEqual((await createPreviewClient().client.from('apps').select().eq('slug','demo-wallet').single()).data.name,'تعديل تجريبي')
 setRole('visitor')
 assert.equal((await client.auth.getSession()).data.session,null)
})
