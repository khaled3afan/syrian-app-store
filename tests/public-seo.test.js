import test from 'node:test'
import assert from 'node:assert/strict'
import {publicSeo} from '../cloudflare/public-seo.mjs'
import {readAppRoute} from '../src/features/marketplaceHelpers.js'
import {publicAppUrl} from '../src/features/publicRoutes.js'
const env={PUBLIC_SITE_URL:'https://store.invalid',SUPABASE_URL:'https://db.invalid',SUPABASE_PUBLISHABLE_KEY:'public-test',ASSETS:{fetch:async()=>new Response('<html><head><title>Store</title><meta name="description" content="old"><meta property="og:title" content="old"></head><body><div id="root"></div></body></html>')}}
const app={name:'<script>alert(1)</script>',slug:'example',description:'Example & description',icon_url:'javascript:alert(1)'}
const mock=async(url,options)=>{
  assert.equal(options.headers.apikey,'public-test')
  assert.equal(options.headers.Authorization,undefined)
  if(url.pathname.endsWith('/apps')){
    assert.equal(url.searchParams.get('status'),'eq.published')
    return Response.json(url.searchParams.get('slug')==='eq.missing'?[]:[app])
  }
  assert.equal(url.searchParams.get('is_active'),'eq.true')
  return Response.json([{id:'cat',name_ar:'تصنيف',slug:'tools'}])
}
test('clean application routes preserve old hash navigation and strip auth secrets from shares',()=>{
  assert.equal(readAppRoute({pathname:'/app/example',hash:'',search:''}),'app/example')
  assert.equal(readAppRoute({pathname:'/app/example',hash:'#/',search:''}),'home')
  assert.equal(readAppRoute({pathname:'/app/example',hash:'#/browse',search:''}),'browse')
  assert.equal(readAppRoute({pathname:'/app/example',hash:'#access_token=x&type=recovery',search:''}),'reset-password')
  assert.equal(publicAppUrl('example',{href:'https://store.invalid/app/old?secret=x#/browse'},'/'),'https://store.invalid/app/example')
})
test('public app HTML has escaped metadata, canonical URL and no privileged data',async()=>{
  const r=await publicSeo(new Request('https://store.invalid/app/example?secret=x'),env,mock)
  const html=await r.text()
  assert.equal(r.status,200)
  assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.match(html,/href="https:\/\/store.invalid\/app\/example"/)
  assert.doesNotMatch(html,/<script>|javascript:|secret=x|content="old"/)
  assert.equal(r.headers.get('Cache-Control'),'no-store')
})
test('unknown applications are 404 and preview is not indexed; failed DB is 503',async()=>{
  const missing=await publicSeo(new Request('https://store.invalid/app/missing'),env,mock)
  assert.equal(missing.status,404);assert.equal(missing.headers.get('X-Robots-Tag'),'noindex')
  const preview=await publicSeo(new Request('https://preview.invalid/app/example'),env,mock)
  assert.equal(preview.headers.get('X-Robots-Tag'),'noindex')
  assert.equal((await publicSeo(new Request('https://store.invalid/app/example'),env,async()=>{throw Error()})).status,503)
})
test('category HTML and sitemap use only public rows; preview sitemap disabled',async()=>{
  const r=await publicSeo(new Request('https://store.invalid/category/tools'),env,mock)
  assert.match(await r.text(),/href="\/app\/example"/)
  const sitemap=await publicSeo(new Request('https://store.invalid/sitemap.xml'),env,mock)
  assert.match(await sitemap.text(),/https:\/\/store.invalid\/category\/tools/)
  assert.equal((await publicSeo(new Request('https://preview.invalid/sitemap.xml'),env,mock)).status,404)
})
