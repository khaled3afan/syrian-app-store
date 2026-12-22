import test from 'node:test'
import assert from 'node:assert/strict'
import {favoriteIds,changeFavorite,favoriteCatalog} from '../src/features/favorites.js'
test('saved IDs preserve most recently saved order and remove duplicates',()=>{
 assert.deepEqual(favoriteIds([{app_id:'b'},{app_id:'a'},{app_id:'b'},null,{app_id:''}]),['b','a'])
 assert.deepEqual(favoriteIds(null),[])
})
test('favorite mutations never duplicate entries and do not mutate the existing list',()=>{
 const ids=['a','b']
 assert.deepEqual(changeFavorite(ids,'b',true),['b','a'])
 assert.deepEqual(changeFavorite(ids,'c',true),['c','a','b'])
 assert.deepEqual(changeFavorite(ids,'a',false),['b'])
 assert.deepEqual(ids,['a','b'])
})
test('favorites only expose apps present in the published catalog and preserve saving order',()=>{
 const a={id:'a',platform:'android'},b={id:'b',platform:'web'}
 assert.deepEqual(favoriteCatalog(['b','missing','a'],[a,b]),{items:[b,a],unavailable:1})
 assert.deepEqual(favoriteCatalog([], [a,b]),{items:[],unavailable:0})
})
