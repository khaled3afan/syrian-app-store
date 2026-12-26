import test from 'node:test'
import assert from 'node:assert/strict'
import {categoryMatches,rootCategories,childCategories,categoryLabel,reorderSections} from '../src/features/categoryHierarchy.js'
import {filterCatalogApps,catalogSearchScope} from '../src/features/catalog.js'
import {collectionApps,buildHomeLayout} from '../src/features/homeLayout.js'
const parent={id:'p',slug:'finance',name_ar:'مال'}
const child={id:'c',slug:'banks',name_ar:'مصارف',parent_id:'p'}
const other={id:'o',slug:'tools',name_ar:'أدوات'}
const categories=[parent,child,other]
const apps=[{id:'a',name:'ألف',category_ids:['c'],categories:[child]},{id:'b',name:'باء',category_id:'p',category:parent},{id:'d',name:'دال',category_id:'c',category_ids:['p','c']},{id:'e',name:'هاء',category:other}]
test('root contains direct and child apps, without duplication; child retains independent slug',()=>{
  assert.deepEqual(rootCategories(categories),[parent,other])
  assert.deepEqual(childCategories(categories,'p'),[child])
  assert.equal(categoryLabel(child,categories),'مال / مصارف')
  assert.deepEqual(apps.filter(a=>categoryMatches(a,'finance',categories)).map(a=>a.id),['a','b','d'])
  assert.deepEqual(filterCatalogApps(apps,{category:'banks',categories}).map(a=>a.id),['a','d'])
})
test('parent works in catalog, search, collections and custom home sections',()=>{
  assert.deepEqual(filterCatalogApps(apps,{query:'مال',categories}).map(a=>a.id),['a','b','d'])
  assert.deepEqual(collectionApps({slug:'finance',appIds:[]},apps,categories).map(a=>a.id),['a','b','d'])
  assert.deepEqual(catalogSearchScope('group',[apps[0]],categories).categories,[parent,child])
  const settings={sections:[{key:'custom-test',title:'مصارف',source:'category',slug:'finance',layout:'list',limit:4}],collections:[]}
  assert.deepEqual(buildHomeLayout(apps,categories,{settings}).customSections[0].items.map(a=>a.id),['a','b','d'])
})
test('reordering is stable, immutable and ignores invalid targets',()=>{
  const sections=[{key:'one'},{key:'two'},{key:'three'}]
  assert.deepEqual(reorderSections(sections,'one','three').map(s=>s.key),['two','three','one'])
  assert.deepEqual(reorderSections(sections,'three','one').map(s=>s.key),['three','one','two'])
  assert.equal(reorderSections(sections,'one','missing'),sections)
  assert.deepEqual(sections.map(s=>s.key),['one','two','three'])
})
