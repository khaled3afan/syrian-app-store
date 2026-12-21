import test from 'node:test'
import assert from 'node:assert/strict'
import {buildHomeLayout,HOME_SECTION_ORDER,isWebOnly,normalizeHomeSettings,collectionApps} from '../src/features/homeLayout.js'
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
