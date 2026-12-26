import test from 'node:test'
import assert from 'node:assert/strict'
import {appSuggestions,relatedCatalogApps,appShareUrl,shareAppLink} from '../src/features/visitorExperience.js'
import {normalizeTheme,resolveTheme,readTheme,saveTheme} from '../src/features/theme.js'
const categories=[{id:'parent',slug:'finance',name_ar:'مصارف'},{id:'child',slug:'wallet',parent_id:'parent',name_ar:'محافظ'},{id:'other',slug:'education',name_ar:'تعليم'}]
const apps=[
 {id:'a',name:'شام كاش',slug:'sham-cash',description:'وصف حصري',category_id:'child',platform:'android'},
 {id:'b',name:'شــام',slug:'sham',category_id:'parent',platform:'web'},
 {id:'c',name:'تطبيق مصارف',slug:'bank',category_id:'child',platform:'android'},
 {id:'d',name:'تعليم',slug:'study',category_id:'other',platform:'ios'},
 {id:'e',name:'بدون تصنيف',slug:'uncategorized',platform:'android'},
 {id:'f',name:'بدون مجال',slug:'none',platform:'android'},
 {id:'g',name:'خاص',slug:'private',status:'draft',category_id:'child',platform:'android'}]
test('name-only suggestions ignore descriptions and categories, rank exact and normalize tatweel',()=>{
  assert.deepEqual(appSuggestions('شام',apps).map(a=>a.id),['b','a'])
  assert.deepEqual(appSuggestions('وصف حصري',apps).map(a=>a.id),[])
  assert.deepEqual(appSuggestions('ش',apps),[])
})
test('related apps prioritize compatible manual choices then category hierarchy, exclude self and draft',()=>{
  assert.deepEqual(relatedCatalogApps({...apps[0],related_app_ids:['d','b','a','g','missing','b']},apps,categories,{preference:'auto',device:'android'}).map(a=>a.id),['b','c'])
  assert.deepEqual(relatedCatalogApps(apps[0],apps,categories).map(a=>a.id),['c','b'])
  assert.deepEqual(relatedCatalogApps(apps[4],apps,categories),[])
})
test('share canonical app link strips query, preserves deployment path and encodes slug',async()=>{
  const location={href:'https://example.invalid/syrian-app-store/?auth=private#/browse'}
  assert.equal(appShareUrl('تطبيق عربي',location),'https://example.invalid/syrian-app-store/#/app/%D8%AA%D8%B7%D8%A8%D9%8A%D9%82%20%D8%B9%D8%B1%D8%A8%D9%8A')
  let shared,copied
  assert.equal(await shareAppLink(apps[0],{location,navigator:{share:async x=>{shared=x}}}),'shared')
  assert.equal(shared.url,'https://example.invalid/syrian-app-store/#/app/sham-cash')
  assert.equal(await shareAppLink(apps[0],{location,navigator:{share:async()=>{throw Object.assign(Error(),{name:'AbortError'})},clipboard:{writeText:async()=>{throw Error('unexpected')}}}}),'cancelled')
  assert.equal(await shareAppLink(apps[0],{location,navigator:{clipboard:{writeText:async x=>{copied=x}}},copyOnly:true}),'copied')
  assert.equal(copied,shared.url)
  assert.equal(await shareAppLink(apps[0],{location,navigator:{}}),'manual')
})
test('theme preference follows system, supports overrides and storage failures',()=>{
  assert.equal(resolveTheme('auto',true),'dark')
  assert.equal(resolveTheme('auto',false),'light')
  assert.equal(resolveTheme('light',true),'light')
  assert.equal(normalizeTheme('unknown'),'auto')
  const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
  saveTheme('dark',storage);assert.equal(readTheme(storage),'dark')
  assert.equal(readTheme({getItem(){throw Error()}}),'auto')
})
