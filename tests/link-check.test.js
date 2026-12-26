import test from 'node:test'
import assert from 'node:assert/strict'
import {trustedLink,checkTrustedLink,classifyLink} from '../cloudflare/link-check.mjs'
import {externalLinkList,verifyExternalLink} from '../src/features/externalLinks.js'
test('server only contacts known HTTPS provider routes; no lookalikes, IPs, ports or credentials',()=>{
  for(const url of ['https://play.google.com/store/apps/details?id=com.test','https://apps.apple.com/us/app/example/id123','https://t.me/sham_cash','https://github.com/a/b/releases/download/v1/a.apk'])assert.ok(trustedLink(url),url)
  for(const url of ['http://t.me/test','https://t.me.evil.test/test','https://t.me:444/test','https://abc@t.me/test','https://127.0.0.1/a','https://play.google.com/redirect','https://example.com/a.apk','https://github.com/a/b/issues'])assert.equal(trustedLink(url),null,url)
})
test('link check uses only HEAD and never follows redirects or forwards credentials',async()=>{
  const result=await checkTrustedLink('https://t.me/test',async(url,options)=>{
    assert.equal(url,'https://t.me/test');assert.equal(options.method,'HEAD');assert.equal(options.redirect,'manual');assert.equal(options.headers,undefined)
    return new Response(null,{status:302,headers:{Location:'http://127.0.0.1/private'}})
  })
  assert.deepEqual(result,{state:'redirect',status:302})
  const manual=await checkTrustedLink('https://example.com/a.apk',()=>assert.fail('must not call'))
  assert.deepEqual(manual,{state:'manual'})
  assert.equal(classifyLink(200),'responsive');assert.equal(classifyLink(404),'not_found');assert.equal(classifyLink(403),'restricted');assert.equal(classifyLink(405),'unknown');assert.equal(classifyLink(503),'unknown')
})
test('client deduplicates links and keeps unknown domains manual',async()=>{
  const url='https://t.me/test'
  assert.equal(externalLinkList({app_platforms:[{store_url:url,platform:'android'}]},[{source_type:'external_file',external_url:url,status:'published'},{source_type:'external_file',external_url:'https://t.me/old',status:'archived'}]).length,1)
  assert.deepEqual(await verifyExternalLink(null,'https://example.com/file.apk',()=>assert.fail()),{state:'manual'})
  assert.deepEqual(await verifyExternalLink(null,url,async()=>({status:410})),{state:'not_found',status:410})
  assert.deepEqual(await verifyExternalLink(null,url,async()=>{throw Error('timeout')}),{state:'unknown'})
})
