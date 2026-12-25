import test from 'node:test'
import assert from 'node:assert/strict'
import {galleryImages,galleryStep,gallerySwipe} from '../src/features/gallery.js'
import {searchCatalog,filterCatalogApps} from '../src/features/catalog.js'

test('suggestions match multiword search and prioritize exact names',()=>{
  const apps=[{name:'خدمات الوزارة',slug:'other',description:'الخارجية السورية'},{name:'وزارة الخارجية السورية',slug:'mofa'}]
  assert.equal(filterCatalogApps(apps,{query:'وزارة خارجية'})[0].slug,'mofa')
  assert.equal(searchCatalog('وزارة خارجية',apps,[],[])[0].href,'#/app/mofa')
})
test('directory includes the publisher without app suggestions',()=>{
  const apps=[{name:'تطبيق',listing_source:'admin'}]
  assert.deepEqual(searchCatalog('متجر تطبيقات سوريا',apps,[],[],{includeApps:false}).map(x=>x.type),['publisher'])
})
test('gallery sorts, deduplicates and filters invalid or failed images',()=>{
  const screenshots=[{image_url:'https://example.com/2.png',sort_order:2},{image_url:'https://example.com/1.png',sort_order:1},{image_url:'https://example.com/1.png',sort_order:4},{image_url:'javascript:alert(1)'},{image_url:'https://example.com/3.png',sort_order:3}]
  assert.deepEqual(galleryImages(screenshots,['https://example.com/3.png']).map(x=>x.url),['https://example.com/1.png','https://example.com/2.png'])
  assert.deepEqual(galleryImages(null),[])
})
test('gallery RTL swipe and circular navigation ignore small and vertical gestures',()=>{
  const start={x:100,y:100}
  assert.equal(gallerySwipe(start,{x:190,y:110}),1)
  assert.equal(gallerySwipe(start,{x:15,y:110}),-1)
  assert.equal(gallerySwipe(start,{x:120,y:102}),0)
  assert.equal(gallerySwipe(start,{x:175,y:270}),0)
  assert.equal(galleryStep(0,-1,4),3)
  assert.equal(galleryStep(3,1,4),0)
  assert.equal(galleryStep(0,1,0),-1)
})

test('scoped search hides redundant category and restricts group filters to included apps',async()=>{
  const {catalogSearchScope,browsePath}=await import('../src/features/catalog.js')
  const categories=[{slug:'finance',name_ar:'مالية'},{slug:'health',name_ar:'صحة'},{slug:'web',name_ar:'ويب'}]
  const apps=[{name:'شام كاش',category:categories[0],platform:'android'},{name:'صحة',categories:[categories[1]],platform:'android'}]
  assert.equal(catalogSearchScope('category',apps.slice(0,1),categories).showCategory,false)
  const group=catalogSearchScope('group',apps,categories)
  assert.deepEqual(group.categories.map(c=>c.slug),['finance','health'])
  assert.equal(group.showCategory,true)
  assert.equal(group.showDirectory,false)
  assert.equal(catalogSearchScope('section',apps.slice(0,1),categories).showCategory,false)
  assert.equal(catalogSearchScope('web',[],categories).showPlatform,false)
  assert.equal(catalogSearchScope('publisher',apps,categories).showDirectory,false)
  assert.deepEqual(catalogSearchScope('all',apps,categories).categories,categories)
  assert.equal(catalogSearchScope('all',apps,categories).showDirectory,true)
  assert.equal(browsePath('شام كاش'),'#/search/'+encodeURIComponent('شام كاش'))
  assert.deepEqual(filterCatalogApps(apps.slice(0,1),{query:'صحة'}),[])
  assert.equal(filterCatalogApps(apps,{query:'صحة'}).length,1)
})
