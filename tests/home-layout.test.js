import test from 'node:test'
import assert from 'node:assert/strict'
import {buildHomeLayout,HOME_SECTION_ORDER} from '../src/features/homeLayout.js'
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
