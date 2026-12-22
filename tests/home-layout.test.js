import test from 'node:test'
import assert from 'node:assert/strict'
import {buildHomeLayout,HOME_SECTION_ORDER,isWebOnly,normalizeHomeSettings,collectionApps,customSectionApps,HOME_DEFAULT_LAYOUTS,MAX_CUSTOM_SECTIONS} from '../src/features/homeLayout.js'
const gov={id:'gov',slug:'government'}
const a={id:'a',category_id:'gov'},b={id:'b',category_id:'gov'},hidden={id:'h'}
test('home layout respects filtered catalog and prefers an editor selection',()=>{
 const result=buildHomeLayout([a,b],[gov],{trending:[hidden,a],popular:[hidden,b],newest:[b,a],promoted:[hidden,b]})
 assert.equal(result.featured,a);assert.equal(result.featureChosen,true)
 assert.deepEqual(result.recommended,[b]);assert.deepEqual(result.popular,[b])
 assert.deepEqual(result.newest,[b,a]);assert.equal(result.collections[0].count,2)
})
test('new releases and best-clicked sections may overlap without starving each other',()=>{
 const result=buildHomeLayout([a,b],[gov],{popular:[a],newest:[a,b]})
 assert.deepEqual(result.popular,[a]);assert.deepEqual(result.newest,[a,b])
 assert.equal(result.featureChosen,false);assert.equal(result.featured,a)
 assert.equal(HOME_SECTION_ORDER[0],'featured')
})
test('no fake recommendations, empty categories or popularity when unavailable',()=>{
 const result=buildHomeLayout([], [gov],{trending:[hidden],popular:[hidden]})
 assert.deepEqual(result.collections,[]);assert.deepEqual(result.recommended,[]);assert.deepEqual(result.popular,[]);assert.equal(result.featured,null)
})

test('web-only excludes services with any registered mobile platform',()=>{
 const web={id:'web',app_platforms:[{platform:'web'}]}
 const mixed={id:'mixed',app_platforms:[{platform:'web'},{platform:'android'}]}
 const ios={id:'ios',app_platforms:[{platform:'web'},{platform:'ios'}]}
 const legacy={id:'legacy',platform:'web'}
 assert.equal(isWebOnly(web),true);assert.equal(isWebOnly(mixed),false)
 assert.equal(isWebOnly(ios),false);assert.equal(isWebOnly(legacy),true)
 assert.equal(isWebOnly({id:'unknown'}),false)
 assert.deepEqual(buildHomeLayout([mixed,web,ios,legacy],[]).web,[web,legacy])
})
test('home configuration supports order and hiding, ignores invalid or duplicate sections',()=>{
 const config=normalizeHomeSettings({sections:[{key:'web'},{key:'featured',visible:false},{key:'web',visible:false},{key:'invalid'}]})
 assert.equal(config.sections.length,HOME_SECTION_ORDER.length)
 assert.deepEqual(config.sections.slice(0,2),[{key:'web',visible:true},{key:'featured',visible:false}])
 const layout=buildHomeLayout([a],[gov],{settings:config})
 assert.equal(layout.sectionOrder[0],'web');assert.equal(layout.sectionOrder.includes('featured'),false)
})
test('custom collections only contain eligible apps, preserve selected order, and use category mode',()=>{
 const config=normalizeHomeSettings({collections:[{id:'manual',title:'خاص',appIds:['b','h','a','b'],theme:'bad'},{id:'by-category',title:'حكومة',slug:'government'},{title:'invalid'},{id:'manual',title:'duplicate'}]})
 assert.equal(config.collections.length,2);assert.equal(config.collections[0].theme,'sage')
 assert.deepEqual(collectionApps(config.collections[0],[a,b],[gov]),[b,a])
 assert.deepEqual(collectionApps(config.collections[1],[a,b],[gov]),[a,b])
 assert.deepEqual(buildHomeLayout([a],[gov],{settings:{collections:[]}}).collections,[])
})

test('custom sections normalize and round-trip layouts, order, visibility and source',()=>{
 const settings=normalizeHomeSettings({sections:[{key:'custom-student',title:' الطلاب ',source:'category',slug:'government',layout:'list',limit:8},{key:'new',layout:'grid'},{key:'custom-hidden',title:'مخفي',visible:false,source:'manual',appIds:['a','a','b'],layout:'shelf'},{key:'custom-student',title:'duplicate'},{key:'custom-invalid',title:'   '},{key:'web',layout:'invalid'}]})
 assert.deepEqual(normalizeHomeSettings(settings),settings)
 assert.equal(settings.sections[0].title,'الطلاب')
 assert.equal(settings.sections[0].layout,'list')
 assert.deepEqual(settings.sections[2].appIds,['a','b'])
 assert.equal(settings.sections.some(s=>s.key==='custom-invalid'),false)
 const layout=buildHomeLayout([a,b],[gov],{settings})
 assert.equal(layout.sectionOrder[0],'custom-student')
 assert.equal(layout.sectionOrder.includes('custom-hidden'),false)
 assert.equal(layout.sectionLayouts.new,'grid')
 assert.equal(layout.sectionLayouts.web,HOME_DEFAULT_LAYOUTS.web)
 assert.deepEqual(layout.customSections[0].items,[a,b])
})
test('custom sections keep manual order, enforce eligibility and preview limit without truncating browse',()=>{
 const apps=Array.from({length:9},(_,i)=>({id:String(i)}))
 const section=normalizeHomeSettings({sections:[{key:'custom-manual',title:'أقسام',source:'manual',appIds:['8','7','6','5','4','3','2','0','hidden','8'],layout:'ranked',limit:4}]}).sections[0]
 const all=customSectionApps(section,apps,[])
 assert.deepEqual(all.map(a=>a.id),['8','7','6','5','4','3','2','0'])
 assert.deepEqual(buildHomeLayout(apps,[],{settings:{sections:[section]}}).customSections[0].items,all.slice(0,4))
})
test('automatic sources honor published eligible apps and do not invent popularity',()=>{
 const website={id:'w',platform:'web'},mixed={id:'m',app_platforms:[{platform:'android'},{platform:'web'}]}
 const apps=[a,b,website,mixed],opts={newest:[hidden,b,a],popular:[hidden,a],promoted:[hidden,mixed],trending:[a,mixed]}
 assert.deepEqual(customSectionApps({source:'web'},apps,[gov],opts),[website])
 assert.deepEqual(customSectionApps({source:'new'},apps,[gov],opts),[b,a])
 assert.deepEqual(customSectionApps({source:'popular'},apps,[gov],opts),[a])
 assert.deepEqual(customSectionApps({source:'recommended'},apps,[gov],opts),[mixed,a])
 assert.deepEqual(customSectionApps({source:'popular'},apps,[gov]),[])
 assert.deepEqual(customSectionApps({source:'category',slug:'government'},apps,[gov]),[a,b])
 assert.deepEqual(customSectionApps({source:'all'},apps,[gov]),apps)
})
test('custom section input bounds protect shared configuration and preserve legacy defaults',()=>{
 const config=normalizeHomeSettings({sections:Array.from({length:20},(_,i)=>({key:'custom-'+i,title:'قسم',source:'manual',appIds:Array.from({length:100},(_,n)=>String(n)),limit:99,layout:'invalid'}))})
 assert.equal(config.sections.filter(s=>s.key.startsWith('custom-')).length,MAX_CUSTOM_SECTIONS)
 assert.equal(config.sections[0].appIds.length,50)
 assert.equal(config.sections[0].layout,'grid');assert.equal(config.sections[0].limit,6)
 assert.equal(config.sections.length,MAX_CUSTOM_SECTIONS+HOME_SECTION_ORDER.length)
 assert.deepEqual(buildHomeLayout([],[],{}).sectionLayouts,HOME_DEFAULT_LAYOUTS)
})
