import test from 'node:test'
import assert from 'node:assert/strict'
import {websiteAccess} from '../src/features/websiteAccess.js'
test('web-only access prioritizes registered web URL and exposes hostname',()=>{
 const app={app_platforms:[{platform:'web',website_url:'https://example.org/portal'}],website_url:'https://other.example/'}
 assert.deepEqual(websiteAccess(app),{url:'https://example.org/portal',host:'example.org',source:null})
})
test('legacy website works and unsafe links are never navigable',()=>{
 assert.equal(websiteAccess({platform:'web',website_url:'https://example.org'}).url,'https://example.org/')
 assert.equal(websiteAccess({platform:'web',website_url:'javascript:alert(1)'}),null)
 assert.equal(websiteAccess({platform:'web',website_url:'https://user:pass@example.org'}),null)
})
test('never treats a mobile or mixed listing as web only',()=>{
 assert.equal(websiteAccess({platform:'android',website_url:'https://example.org'}),null)
 assert.equal(websiteAccess({app_platforms:[{platform:'web'},{platform:'ios'}],website_url:'https://example.org'}),null)
})
test('fallback only uses published external web sources',()=>{
 const source={id:'valid',platform:'web',status:'published',external_url:'https://example.org'}
 const app={platform:'web',app_download_sources:[{...source,status:'pending'},{...source,platform:'android'},{...source,storage_path:'file'},source]}
 assert.equal(websiteAccess(app).source,source)
 assert.equal(websiteAccess({...app,app_download_sources:app.app_download_sources.slice(0,-1)}),null)
})
