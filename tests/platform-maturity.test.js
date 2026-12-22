import {test} from 'node:test'
import assert from 'node:assert/strict'
import {favoriteUpdates,readUpdateTime,updateReadKey} from '../src/features/updates.js'
import {dashboardApps,requestRows} from '../src/features/developerDashboard.js'
import {readFileSync} from 'node:fs'
const app={id:'a',name:'تطبيق',slug:'test'}
const row=(version_name,published_at,status='published',app_id='a')=>({app_id,version_name,published_at,status,platform:'android'})
test('updates are published, dated, followed and newer than favorite creation',()=>{
 const rows=[row('2','2026-12-22'),row('2','2026-12-22'),row('1','2026-12-20'),row('3','2026-12-23','pending'),row('4','2026-12-23','published','b'),row('5',null)]
 const result=favoriteUpdates([app],rows,[],{a:'2026-12-21'})
 assert.deepEqual(result.map(r=>[r.version,r.unread]),[['2',true],['1',false]])
 assert.equal(favoriteUpdates([app],rows,[],{a:'2026-12-21'},Date.parse('2026-12-22')).some(r=>r.unread),false)
 assert.equal(favoriteUpdates([app],rows,[],{}).some(r=>r.unread),false)
})
test('legacy releases retain unknown platform and do not expose source paths',()=>{
 const list=favoriteUpdates([app],[],[{...row('old','2026-12-22'),storage_path:'private'}],{a:'2026-12-21'})
 assert.equal(list[0].platform,null);assert.equal(list[0].storage_path,undefined)
})
test('read state scoped by account and resilient to storage failures',()=>{
 const data=new Map([[updateReadKey('one'),'123'],[updateReadKey('two'),'bad']])
 const storage={getItem:k=>data.get(k)}
 assert.equal(readUpdateTime(storage,'one'),123)
 assert.equal(readUpdateTime(storage,'two'),0)
 assert.equal(readUpdateTime({getItem(){throw Error()}},'one'),0)
})
test('developer filters and request history preserve statuses and names',()=>{
 const apps=[{...app,status:'published'},{id:'b',name:'موقع',status:'pending'}]
 assert.deepEqual(dashboardApps(apps,'تطبيق','published').map(a=>a.id),['a'])
 assert.equal(dashboardApps(apps,'تطبيق','pending').length,0)
 const requests=requestRows([{id:1,app_id:'a',status:'rejected',created_at:'2026-12-21'}],[{id:2,app_id:'b',status:'pending',created_at:'2026-12-22'}],apps)
 assert.deepEqual(requests.map(r=>[r.name,r.status]),[['موقع','pending'],['تطبيق','rejected']])
})
test('manifest paths are scoped and the offline worker avoids API and asset caches',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url)))
 assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./')
 const icons=JSON.parse(readFileSync(new URL('../scripts/pwa-icons.json',import.meta.url)))
 for(const icon of manifest.icons){const bytes=Buffer.from(icons[icon.src],'base64');assert.equal(bytes.readUInt32BE(16),Number(icon.sizes.split('x')[0]));assert.equal(bytes.readUInt32BE(20),Number(icon.sizes.split('x')[1]))}
 const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8')
 assert.match(sw,/request.mode!=='navigate'/);assert.match(sw,/cache.add\(offline\)/);assert.doesNotMatch(sw,/cache\.put/)
})
