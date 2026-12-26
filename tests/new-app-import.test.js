import test from 'node:test'
import assert from 'node:assert/strict'
import {blankForm} from '../src/features/marketplaceHelpers.js'
import {mergeNewAppStoreDraft} from '../src/features/mediaImport.js'
import {suggestedAppSlug,validAppSlug,slugConflict} from '../src/features/appIdentity.js'

const media={metadata:{name:'Imported',description:'New',package_id:'com.example_app',version_name:'7.0'},icon_url:'https://example.com/icon.png',screenshots:['https://example.com/shot.png']}
test('new app URL prefers package identifiers and accepts sensible manual slugs',()=>{
  assert.equal(suggestedAppSlug('اسم التطبيق','com.example_app'),'com.example_app')
  assert.equal(suggestedAppSlug('  تطبيق جميل '),'تطبيق-جميل')
  for(const slug of ['com.example_app','example-app','تطبيق-جميل'])assert.equal(validAppSlug(slug),true)
  for(const slug of ['a/b','a?x','a#b','..','a..b','a b',''])assert.equal(validAppSlug(slug),false)
  assert.equal(slugConflict('example-app',[{id:'a',slug:'example-app',status:'archived'}]),true)
})
test('new-app import only applies selected fields without changing APK version',()=>{
  const draft={...blankForm(),name:'Manual',version_name:'1.5'}
  const next=mergeNewAppStoreDraft(draft,media,['description','package_id','screenshots'],'https://play.google.com/store/apps/details?id=com.example_app')
  assert.equal(next.name,'Manual');assert.equal(next.description,'New');assert.equal(next.version_name,'1.5')
  assert.equal(next.package_id,'com.example_app');assert.equal(next.icon_url,'')
  assert.equal(next.screenshots_text,'https://example.com/shot.png')
  assert.equal(draft.screenshots_text,'')
})
test('Apple-only import disables the empty default Android option but not configured Android',()=>{
  const url='https://apps.apple.com/us/app/example/id1234'
  const apple=mergeNewAppStoreDraft(blankForm(),media,['store_link'],url)
  assert.equal(apple.platforms.android.enabled,false);assert.equal(apple.platforms.ios.enabled,true)
  const draft=blankForm();draft.platforms.android.store_url='https://play.google.com/store/apps/details?id=com.example_app'
  assert.equal(mergeNewAppStoreDraft(draft,media,['store_link'],url).platforms.android.enabled,true)
})
test('invalid store link and invalid image protocol are not applied',()=>{
  const next=mergeNewAppStoreDraft(blankForm(),{icon_url:'javascript:alert(1)',screenshots:['javascript:alert(1)']},['icon','screenshots','store_link'],'https://evil.example/app')
  assert.equal(next.icon_url,'');assert.equal(next.screenshots_text,'');assert.equal(next.platforms.android.store_url,'')
})

test('draft publication needs at least one working platform and ignores unpublished APK sources',async()=>{
  const {draftPublicationProblem}=await import('../src/features/draftPublication.js')
  const android=[{platform:'android',store_url:''}]
  const source={platform:'android',source_type:'hosted_file',storage_path:'file',status:'published'}
  assert.ok(await draftPublicationProblem([],[],async()=>true))
  assert.ok(await draftPublicationProblem(android,[{...source,status:'pending'}],async()=>true))
  assert.ok(await draftPublicationProblem(android,[source],async()=>false))
  assert.equal(await draftPublicationProblem(android,[source],async()=>true),null)
  assert.equal(await draftPublicationProblem([{platform:'web',website_url:'https://example.com'}],[],async()=>false),null)
  assert.ok(await draftPublicationProblem([{platform:'ios',store_url:'javascript:alert(1)'}],[],async()=>true))
})
