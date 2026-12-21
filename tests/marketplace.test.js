import test from 'node:test'
import assert from 'node:assert/strict'
import { blankForm, slug, normalize, publicName, initials, readAppRoute, safeExternalUrl, normalizeSha256, validateApkReview, validateReport, publicDeveloperFor } from '../src/features/marketplaceHelpers.js'
import { searchCatalog, buildHomeSections } from '../src/features/catalog.js'

test('Arabic search normalizes alef, diacritics and alif maqsura', () => {
  assert.equal(normalize('  أَهلَى  '), 'اهلي')
  assert.equal(normalize(null), '')
  assert.equal(slug('  تطبيق سوري / Beta  '), 'تطبيق-سوري-beta')
})
test('new application forms are independent and preserve platform defaults', () => {
  const first = blankForm(), second = blankForm()
  first.platforms.android.store_url = 'test'
  first.category_ids.push('cat')
  assert.equal(second.platforms.android.store_url, '')
  assert.deepEqual(second.category_ids, [])
  assert.equal(second.platforms.android.enabled, true)
  assert.equal(second.platforms.ios.enabled, false)
  assert.equal(second.platforms.web.enabled, false)
})
test('publisher names and icon initials have fallbacks', () => {
  assert.equal(publicName({organization_name:'شركة',full_name:'محمد'}), 'شركة')
  assert.equal(publicName(null), 'مطور التطبيق')
  assert.equal(initials('متجر تطبيقات سوريا'), 'مت')
})
test('hash navigation preserves the routes and ignores query suffixes', () => {
  for (const [hash, route] of [['','home'],['#/','home'],['#/categories','categories'],['#/app/test?x=1','app/test'],['#/developer-profile/12','developer-profile/12'],['#/admin','admin']]) {
    assert.equal(readAppRoute({hash,search:''}),route)
  }
})
test('password recovery callbacks take precedence over ordinary routing', () => {
  assert.equal(readAppRoute({hash:'#access_token=sample&type=recovery',search:''}),'reset-password')
  assert.equal(readAppRoute({hash:'#/reset-password',search:''}),'reset-password')
  assert.equal(readAppRoute({hash:'#/admin',search:'?error_code=otp_expired'}),'reset-password')
  assert.equal(readAppRoute({hash:'#error=access_denied&type=recovery',search:''}),'reset-password')
})
const category = {id:'g',slug:'government',name_ar:'خدمات حكومية'}
const dev = {id:'d',full_name:'أحمد'}
const app = {id:'a',slug:'تطبيق-اختبار',name:'أحمد للخدمات',category,category_id:'g',developer:dev,listing_source:'admin'}
test('search returns app, category and developer links using Arabic normalization', () => {
  const results = searchCatalog('احمد',[app],[category],[dev])
  assert.deepEqual(results.map(r=>r.type),['app','developer'])
  assert.equal(results[0].href,'#/app/'+encodeURIComponent(app.slug))
  assert.equal(results[1].href,'#/developer-profile/d')
  assert.equal(searchCatalog('حكومية',[app],[category],[dev]).find(r=>r.type==='category').href,'#/category/government')
  assert.deepEqual(searchCatalog('أ',[app],[category],[dev]),[])
})
test('search result limits and publisher result are retained', () => {
  const apps = Array.from({length:12},(_,i)=>({...app,id:String(i)}))
  assert.equal(searchCatalog('احمد',apps,[],[]).length,6)
  assert.equal(searchCatalog('متجر تطبيقات سوريا',[app],[],[])[0].href,'#/publisher')
  assert.deepEqual(searchCatalog('غير موجود',[app],[],[]),[])
})
test('home sections prioritize picked apps and do not duplicate them across sections', () => {
  const gov = {...app,id:'g2'}
  const pop = {...app,id:'p',category_id:null}
  const newest = {...app,id:'n',category_id:null}
  const sections = buildHomeSections([app,gov,pop,newest],[category],[app,pop],[gov,newest],[app])
  assert.deepEqual(sections.map(s=>s.key),['trending','government','popular','new'])
  assert.deepEqual(sections.flatMap(s=>s.items.map(a=>a.id)),['a','g2','p','n'])
  assert.deepEqual(buildHomeSections([],[],[],[],[]),[])
})

test('external navigation only accepts absolute HTTP or HTTPS links', () => {
  assert.equal(safeExternalUrl('https://example.com/app'), 'https://example.com/app')
  assert.equal(safeExternalUrl('http://example.com'), 'http://example.com/')
  for (const invalid of ['javascript:alert(1)', 'data:text/html,test', 'file:///tmp/test', '//example.com', '/app', 'https://u:p@example.com', '', null]) {
    assert.equal(safeExternalUrl(invalid), null)
  }
})

test('manual APK review requires two SHA-256 fingerprints, summary and confirmation', () => {
  const hash='A'.repeat(64), signature='b'.repeat(64)
  assert.equal(normalizeSha256(hash),'a'.repeat(64))
  assert.equal(normalizeSha256('aa:'.repeat(31)+'aa'),'a'.repeat(64))
  assert.equal(normalizeSha256('bad'),null)
  assert.equal(validateApkReview({sha256:hash,signature,note:'short',confirmed:true}),null)
  assert.equal(validateApkReview({sha256:hash,signature,note:'Manual review summary',confirmed:false}),null)
  assert.deepEqual(validateApkReview({sha256:hash,signature,note:' Manual review summary ',confirmed:true}),{reviewed_sha256:'a'.repeat(64),reviewed_signature_sha256:signature,review_note:'Manual review summary'})
})
test('reports require a supported reason, bounded details, and explanation for other', () => {
  assert.deepEqual(validateReport('broken_link',''),{reason:'broken_link',details:null})
  assert.equal(validateReport('invalid','text'),null)
  assert.equal(validateReport('other','  '),null)
  assert.equal(validateReport('fake','x'.repeat(2001)),null)
  assert.deepEqual(validateReport('other',' detail '),{reason:'other',details:'detail'})
})
test('application publisher lookup only uses the public directory', () => {
  const publisher={id:'d',full_name:'Public developer'}
  assert.equal(publicDeveloperFor({developer_id:'d'},[publisher]),publisher)
  assert.equal(publicDeveloperFor({developer_id:'private',developer:{full_name:'private'}},[publisher]),null)
})

test('APK digest matches actual bytes and rejects malformed files', async () => {
  const {sha256ApkBlob}=await import('../src/features/downloadSafety.js')
  const {createHash,webcrypto}=await import('node:crypto')
  const bytes=Uint8Array.of(0x50,0x4b,3,4,42,99)
  const expected=createHash('sha256').update(bytes).digest('hex')
  assert.equal(await sha256ApkBlob(new Blob([bytes]),webcrypto),expected)
  const modified=new Blob([Uint8Array.of(0x50,0x4b,3,4,42,100)])
  assert.notEqual(await sha256ApkBlob(modified,webcrypto),expected)
  await assert.rejects(sha256ApkBlob(new Blob(['not an apk']),webcrypto))
  await assert.rejects(sha256ApkBlob(new Blob([]),webcrypto))
  await assert.rejects(sha256ApkBlob({size:200*1024*1024+1},webcrypto))
})

test('download identifier persists and storage failure does not break downloads', async () => {
  const {getDownloadClientToken}=await import('../src/features/downloadSafety.js')
  const {webcrypto}=await import('node:crypto')
  const map=new Map()
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}
  const token=getDownloadClientToken(storage,webcrypto)
  assert.match(token,/^[0-9a-f-]{36}$/)
  assert.equal(getDownloadClientToken(storage,webcrypto),token)
  const broken={getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}}
  assert.equal(getDownloadClientToken(broken,webcrypto),token)
})

test('full catalog search matches multiple Arabic words, ranks names, and does not truncate', async () => {
  const {filterCatalogApps}=await import('../src/features/catalog.js')
  const rows=[{id:'desc',name:'دليل',description:'تطبيق أحمد للخدمات'}, app, ...Array.from({length:10},(_,i)=>({...app,id:'x'+i}))]
  const matched=filterCatalogApps(rows,{query:'أَحمد الخدمات'})
  assert.equal(matched.length,12)
  assert.equal(matched[0].id,'a')
  assert.deepEqual(filterCatalogApps(rows,{query:'لا يوجد'}),[])
})

test('catalog filters multiple categories and platforms, sorts without mutating input', async () => {
  const {filterCatalogApps,appPlatforms}=await import('../src/features/catalog.js')
  const rows=[
    {id:'1',name:'ب',created_at:'2025-01-01',categories:[{slug:'finance'},{slug:'government'}],app_platforms:[{platform:'android'},{platform:'web'},{platform:'android'}]},
    {id:'2',name:'أ',platform:'ios',created_at:'2026-01-01',category:{slug:'government'}}
  ]
  assert.deepEqual(appPlatforms(rows[0]),['android','web'])
  assert.deepEqual(filterCatalogApps(rows,{category:'government',platform:'ios'}).map(x=>x.id),['2'])
  assert.deepEqual(filterCatalogApps(rows,{sort:'new'}).map(x=>x.id),['2','1'])
  assert.deepEqual(filterCatalogApps(rows,{sort:'popular',counts:{1:1,2:2}}).map(x=>x.id),['2','1'])
  assert.deepEqual(rows.map(x=>x.id),['1','2'])
})

test('search links preserve Arabic spaces, reserved characters and malformed paths safely', async () => {
  const {browsePath,browseQuery}=await import('../src/features/catalog.js')
  const path=browsePath(' تطبيق / سوريا & خدمات؟ ')
  assert.equal(browseQuery(readAppRoute({hash:path,search:''})),'تطبيق / سوريا & خدمات؟')
  assert.equal(browsePath('  '),'#/browse')
  assert.equal(browseQuery('search/%E0'),'')
})
