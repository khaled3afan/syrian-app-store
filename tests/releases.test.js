import test from 'node:test'
import assert from 'node:assert/strict'
import {publishedReleases,releaseGroups} from '../src/features/releases.js'
const row=(platform,version,notes,date='2026-12-01',status='published')=>({platform,version_name:version,release_notes:notes,status,published_at:date,storage_path:'private/path'})
test('release metadata includes only published, dated versions and never exposes download paths',()=>{
 const app={app_download_sources:[row('android','1','old'),row('ios','2','new','2026-12-20'),row('android','3','secret','2026-12-21','pending'),row('web','4','retired','2026-12-21','archived')]}
 const result=publishedReleases(app)
 assert.deepEqual(result.map(r=>r.version),['2','1'])
 assert.ok(!JSON.stringify(result).includes('private/path'))
 assert.ok(!JSON.stringify(result).includes('secret'))
})
test('same-platform versions combine notes while different platforms and legacy records remain distinct',()=>{
 const app={app_download_sources:[row('android','1','same'),row('android','1','same'),row('android','1','extra'),row('ios','1','ios')],app_versions:[row('android','1','legacy')]}
 const result=publishedReleases(app)
 assert.equal(result.length,3)
 assert.deepEqual(result[0].notes,['same','extra'])
 const groups=releaseGroups(app,'auto','android')
 assert.equal(groups.primary[0].platform,'android')
 assert.equal(groups.others[0].platform,'ios')
 assert.equal(groups.unknown[0].platform,null)
})
test('missing date or version is not fabricated; empty records omitted',()=>{
 assert.deepEqual(publishedReleases({app_download_sources:[row('web','','','invalid')]}),[])
 const result=publishedReleases({app_download_sources:[row('web','','updated','invalid')]})
 assert.equal(result[0].publishedAt,null)
 assert.equal(result[0].version,'')
})
