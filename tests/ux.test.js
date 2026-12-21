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
