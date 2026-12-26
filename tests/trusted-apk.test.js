import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {apkProof} from '../cloudflare/trusted-apk.mjs'
import {publishTrustedApk} from '../src/features/apkPublication.js'
test('worker proof binds purpose, user, app, source, path, size, expiry and nonce',async()=>{
 const secret='ab'.repeat(32),nonce='00000000-0000-4000-8000-000000000001',now=1700000000000
 const result=await apkProof(secret,'publish','actor','app','source','path',100,{now,nonce})
 const expected=createHmac('sha256',Buffer.from(secret,'hex')).update('publish|actor|app|source|path|100|1700000060|'+nonce).digest('hex')
 assert.equal(result.p_mac,expected)
 assert.notEqual((await apkProof(secret,'cleanup','actor','app','source','path',100,{now,nonce})).p_mac,expected)
 await assert.rejects(()=>apkProof('bad','publish','actor','app','source','path',100))
})
test('client accepts only a confirmed trusted publication; no client-supplied file path',async()=>{
 const result=await publishTrustedApk({},'source',{request:async(_,route,options)=>{assert.equal(route,'/trusted-publish-apk?source=source');assert.equal(options.method,'POST');assert.equal(options.body,undefined);return {publishedId:'source',cleanupPending:1}}})
 assert.equal(result.cleanupPending,1)
 await assert.rejects(()=>publishTrustedApk({},'source',{request:async()=>({publishedId:'another',cleanupPending:0})}),/تأكيد/)
})
