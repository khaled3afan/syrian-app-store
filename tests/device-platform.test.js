import test from 'node:test'
import assert from 'node:assert/strict'
import {detectDevicePlatform,allowedPlatforms,platformMatches,readPlatformPreference,savePlatformPreference,splitPlatformItems} from '../src/features/devicePlatform.js'
import {filterCatalogApps} from '../src/features/catalog.js'
import {downloadGroups,buildDownloadOptions} from '../src/features/downloadOptions.js'

test('detects Android, iPhone, iPad desktop mode, and leaves desktop/unknown unrestricted',()=>{
  assert.equal(detectDevicePlatform({userAgentData:{platform:'Android'},userAgent:'Chrome'}),'android')
  assert.equal(detectDevicePlatform({userAgent:'Mozilla/5.0 (Linux; Android 15)'}),'android')
  assert.equal(detectDevicePlatform({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'}),'ios')
  assert.equal(detectDevicePlatform({userAgent:'Mozilla/5.0 (Macintosh)',platform:'MacIntel',maxTouchPoints:5}),'ios')
  assert.equal(detectDevicePlatform({userAgent:'Mozilla/5.0 (Macintosh)',platform:'MacIntel',maxTouchPoints:0}),'all')
  assert.equal(detectDevicePlatform({userAgentData:{platform:'Windows'},maxTouchPoints:10}),'all')
  assert.equal(detectDevicePlatform({}),'all')
})
test('automatic mobile preferences include web, explicit filters are strict, unknown is all',()=>{
  assert.deepEqual(allowedPlatforms('auto','android'),['android','web'])
  assert.deepEqual(allowedPlatforms('auto','ios'),['ios','web'])
  assert.equal(allowedPlatforms('auto','all'),null)
  assert.equal(allowedPlatforms('all','android'),null)
  assert.equal(platformMatches(['ios'],'auto','android'),false)
  assert.equal(platformMatches(['web'],'auto','ios'),true)
  assert.equal(platformMatches(['web'],'ios','android'),false)
  const apps=['android','ios','web'].map(platform=>({id:platform,name:platform,app_platforms:[{platform}]}))
  assert.deepEqual(filterCatalogApps(apps,{platform:'auto',device:'android'}).map(a=>a.id),['android','web'])
  assert.deepEqual(filterCatalogApps(apps,{platform:'auto',device:'ios'}).map(a=>a.id),['ios','web'])
  assert.equal(filterCatalogApps(apps,{platform:'all',device:'ios'}).length,3)
})
test('platform preference persists locally and falls back safely',()=>{
  let v=null
  const storage={getItem:()=>v,setItem:(_key,value)=>{v=value}}
  assert.equal(readPlatformPreference(storage),'auto')
  savePlatformPreference('all',storage);assert.equal(readPlatformPreference(storage),'all')
  savePlatformPreference('invalid',storage);assert.equal(readPlatformPreference(storage),'auto')
  const failing={getItem(){throw Error()},setItem(){throw Error()}}
  assert.equal(readPlatformPreference(failing),'auto');assert.doesNotThrow(()=>savePlatformPreference('all',failing))
})
test('download sources group by platform with appropriate primary and other options',()=>{
  const app={app_platforms:[{platform:'ios',store_url:'https://apps.apple.com/us/app/id1'},{platform:'android',store_url:'https://play.google.com/store/apps/details?id=com.example.app'},{platform:'web',website_url:'https://example.com'}],app_download_sources:[{id:'pending',platform:'android',status:'pending',source_type:'hosted_file',storage_path:'secret.apk'},{id:'published',platform:'android',status:'published',source_type:'hosted_file',storage_path:'published.apk'},{id:'bad',platform:'ios',status:'published',external_url:'javascript:alert(1)'}]}
  const android=downloadGroups(app,'auto','android')
  assert.deepEqual(android.primary.map(p=>p.platform),['android','web'])
  assert.deepEqual(android.others.map(p=>p.platform),['ios'])
  assert.deepEqual(android.primary[0].options.map(o=>o.kind),['external','apk'])
  assert.deepEqual(downloadGroups(app,'auto','ios').primary.map(p=>p.platform),['ios','web'])
  assert.equal(downloadGroups(app,'all','android').others.length,0)
  assert.equal(downloadGroups({app_platforms:[app.app_platforms[0]]},'auto','android').primary.length,0)
  assert.equal(buildDownloadOptions({app_platforms:[{platform:'android',store_url:'https://example.com/app'}]})[0].options[0].label,'رابط المتجر')
})

test('administrator choice takes priority only when available and compatible',()=>{
  const app={primary_download_key:'source:old',app_platforms:[{platform:'android',store_url:'https://play.google.com/store/apps/details?id=test'},{platform:'ios',store_url:'https://apps.apple.com/us/app/id1'}],app_download_sources:[{id:'old',platform:'android',source_type:'hosted_file',storage_path:'old.apk',status:'published'}]}
  assert.equal(downloadGroups(app,'auto','android').primary[0].options[0].key,'source:old')
  assert.equal(downloadGroups(app,'auto','ios').primary[0].options[0].key,'store:ios')
  app.app_download_sources[0].status='archived'
  assert.equal(downloadGroups(app,'auto','android').primary[0].options[0].key,'store:android')
})
