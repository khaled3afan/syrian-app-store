import test from 'node:test'
import assert from 'node:assert/strict'
import { blankForm, slug, normalize, publicName, initials, readAppRoute, safeExternalUrl } from '../src/features/marketplaceHelpers.js'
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
  assert.equal(searchCatalog('حكومية',[app],[category],[dev])[0].href,'#/category/government')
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
