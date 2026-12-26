import test from 'node:test'
import assert from 'node:assert/strict'
import {storeUpdateDiff,applyStoreUpdate,storeListingKey} from '../src/features/mediaImport.js'
const icon='https://play-lh.googleusercontent.com/icon=w256',shot='https://play-lh.googleusercontent.com/shot=w1280',newShot='https://play-lh.googleusercontent.com/new=w1280'
const draft={name:'Current',description:'My own description',icon_url:'https://store.test/icon.webp',saved_icon_url:'https://store.test/icon.webp',saved_icon_original_url:icon,screenshots_text:'https://store.test/shot.webp',saved_screenshot_originals:{'https://store.test/shot.webp':shot}}
const candidate={metadata:{name:'New',description:'',version_name:'4.0'},icon_url:icon.replace('256','512'),screenshots:[shot.replace('1280','1920'),newShot]}
test('diff compares originals and excludes blank fields and version numbers',()=>{
  const diff=storeUpdateDiff(draft,candidate)
  assert.deepEqual(diff.changes,['name','screenshots'])
  assert.deepEqual(diff.newUrls,[newShot])
  assert.deepEqual(diff.screenshots,[draft.screenshots_text,newShot])
})
test('selective application preserves custom description, managed media and APK version',()=>{
  const next=applyStoreUpdate({...draft,version_name:'1.0'},candidate,['screenshots','description','version_name'])
  assert.equal(next.name,draft.name);assert.equal(next.description,draft.description);assert.equal(next.version_name,'1.0')
  assert.deepEqual(next.imported_media,[newShot]);assert.equal(next.screenshots_text,draft.screenshots_text+'\n'+newShot)
  assert.equal(next.icon_url,draft.icon_url)
})
test('replacement preserves matching stored images and never empties gallery for missing data',()=>{
  assert.deepEqual(storeUpdateDiff(draft,candidate,true).screenshots,[draft.screenshots_text,newShot])
  assert.deepEqual(storeUpdateDiff(draft,{screenshots:[]},true).screenshots,[draft.screenshots_text])
  assert.equal(storeListingKey('https://apps.apple.com/us/app/name/id123'),'ios:123')
  assert.equal(storeListingKey('https://play.google.com/store/apps/details?id=co.example&hl=ar'),'android:co.example')
})
