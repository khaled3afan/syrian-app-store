import test from 'node:test'
import assert from 'node:assert/strict'
import {deflateRawSync} from 'node:zlib'
import {readApkMetadata,parseBinaryManifest,applyApkDraft,apkMetadataFields} from '../src/features/apkMetadata.js'
const b=n=>Buffer.alloc(n)
const w16=(a,p,n)=>a.writeUInt16LE(n,p),w32=(a,p,n)=>a.writeUInt32LE(n>>>0,p)
function chunk(type,header,payload,fill=()=>{}){
  const h=b(header);w16(h,0,type);w16(h,2,header);w32(h,4,header+payload.length);fill(h);return Buffer.concat([h,payload])
}
function pool(strings){
  const parts=strings.map(s=>{const raw=Buffer.from(s);assert.ok(raw.length<128&&s.length<128);return Buffer.concat([Buffer.from([s.length,raw.length]),raw,b(1)])})
  const offsets=b(parts.length*4);let at=0;parts.forEach((x,i)=>{w32(offsets,i*4,at);at+=x.length})
  const data=Buffer.concat(parts)
  return chunk(1,28,Buffer.concat([offsets,data,b((4-data.length%4)%4)]),h=>{w32(h,8,strings.length);w32(h,16,0x100);w32(h,20,28+offsets.length)})
}
const NS='http://schemas.android.com/apk/res/android'
function manifest({labelRef=true,iconRef=true}={}){
  const strs=['manifest','package','org.example.fixture',NS,'versionName','2.5','versionCode','application','label','Fixture literal','icon','uses-sdk','minSdkVersion','description','Fixture description','res/mipmap/icon.png']
  const idx=s=>strs.indexOf(s)>>>0
  const attr=(name,type,value,android=true)=>{const a=b(20);w32(a,0,android?idx(NS):0xffffffff);w32(a,4,idx(name));w32(a,8,0xffffffff);w16(a,12,8);a[15]=type;w32(a,16,value);return a}
  const start=(name,attrs)=>{const ext=b(20);w32(ext,0,0xffffffff);w32(ext,4,idx(name));w16(ext,8,20);w16(ext,10,20);w16(ext,12,attrs.length);return chunk(0x102,16,Buffer.concat([ext,...attrs]),h=>w32(h,12,0xffffffff))}
  const end=name=>{const ext=b(8);w32(ext,0,0xffffffff);w32(ext,4,idx(name));return chunk(0x103,16,ext,h=>w32(h,12,0xffffffff))}
  return chunk(3,8,Buffer.concat([pool(strs),start('manifest',[attr('package',3,idx('org.example.fixture'),false),attr('versionName',3,idx('2.5')),attr('versionCode',0x10,25)]),start('uses-sdk',[attr('minSdkVersion',0x10,23)]),end('uses-sdk'),start('application',[attr('label',labelRef?1:3,labelRef?0x7f010000:idx('Fixture literal')),attr('icon',iconRef?1:3,iconRef?0x7f020000:idx('res/mipmap/icon.png')),attr('description',3,idx('Fixture description'))]),end('application'),end('manifest')]))
}
function resources(){
  const values=pool(['Default label','اسم تجريبي','res/mipmap/icon.png','res/mipmap/icon.xml'])
  function type(id,value,{ar=false,density=0,sparse=false}={}){
    const offsets=b(4),entry=b(16);w16(entry,0,8);w16(entry,8,8);entry[11]=3;w32(entry,12,value)
    return chunk(0x201,40,Buffer.concat([offsets,entry]),h=>{h[8]=id;h[9]=sparse?1:0;w32(h,12,1);w32(h,16,44);w32(h,20,20);if(ar){h[28]=97;h[29]=114}w16(h,34,density)})
  }
  const pkg=chunk(0x200,288,Buffer.concat([type(1,0),type(1,1,{ar:true,sparse:true}),type(2,3,{density:65534}),type(2,2,{density:320})]),h=>w32(h,8,0x7f))
  return chunk(2,12,Buffer.concat([values,pkg]),h=>w32(h,8,1))
}
function zip(entries,method=8){
  const loc=[],cent=[];let offset=0
  for(const [name,bytes] of entries){
    const n=Buffer.from(name),data=method===8?deflateRawSync(bytes):bytes,head=b(30),c=b(46)
    w32(head,0,0x04034b50);w16(head,4,20);w16(head,8,method);w32(head,18,data.length);w32(head,22,bytes.length);w16(head,26,n.length)
    w32(c,0,0x02014b50);w16(c,4,20);w16(c,6,20);w16(c,10,method);w32(c,20,data.length);w32(c,24,bytes.length);w16(c,28,n.length);w32(c,42,offset)
    loc.push(head,n,data);cent.push(c,n);offset+=head.length+n.length+data.length
  }
  const central=Buffer.concat(cent),end=b(22);w32(end,0,0x06054b50);w16(end,8,entries.length);w16(end,10,entries.length);w32(end,12,central.length);w32(end,16,offset)
  return new File([...loc,central,end],'fixture.apk')
}
const fakePng=Buffer.from([137,80,78,71,13,10,26,10,...new Array(16).fill(0)]) // synthetic signature-only fixture, not a real icon
test('binary manifest extracts exact attributes from compressed APK and resolves Arabic label and raster icon',async()=>{
  const file=zip([['AndroidManifest.xml',manifest()],['resources.arsc',resources()],['res/mipmap/icon.png',fakePng]])
  const result=await readApkMetadata(file)
  assert.equal(result.packageName,'org.example.fixture')
  assert.equal(result.label,'اسم تجريبي')
  assert.equal(result.versionName,'2.5')
  assert.equal(result.versionCode,'25')
  assert.equal(result.minSdk,'23')
  assert.equal(result.description,'Fixture description')
  assert.equal(result.icon?.type,'image/png')
  assert.deepEqual(Buffer.from(await result.icon.arrayBuffer()),fakePng)
  assert.equal(result.size,file.size)
})
test('direct labels and icon paths work without resources; missing resource is partial, not a false positive',async()=>{
  const literal=await readApkMetadata(zip([['AndroidManifest.xml',manifest({labelRef:false,iconRef:false})],['res/mipmap/icon.png',fakePng]],0))
  assert.equal(literal.label,'Fixture literal')
  assert.ok(literal.icon)
  const partial=await readApkMetadata(zip([['AndroidManifest.xml',manifest()],['assets/random.png',fakePng]]))
  assert.equal(partial.label,null);assert.equal(partial.icon,null)
  assert.equal(partial.versionName,'2.5')
})
test('malformed zip or incomplete binary XML cannot trigger metadata extraction',async()=>{
  await assert.rejects(readApkMetadata(new File([b(100)],'bad.apk')))
  await assert.rejects(readApkMetadata(zip([['AndroidManifest.xml',b(10)]])))
  await assert.rejects(readApkMetadata(zip([['AndroidManifest.xml',manifest()],['AndroidManifest.xml',manifest()]])))
  assert.throws(()=>parseBinaryManifest(new Uint8Array(manifest().subarray(0,40))))
})
test('selective import preserves unselected draft values and stores metadata separately',async()=>{
  const file=zip([['AndroidManifest.xml',manifest()]])
  const data=await readApkMetadata(file)
  const next=applyApkDraft({name:'Existing',description:'Manual',version_name:'1'},data,['packageName','versionName'])
  assert.deepEqual(next,{name:'Existing',description:'Manual',version_name:'2.5',package_id:'org.example.fixture'})
  assert.deepEqual(apkMetadataFields(file,data),{apk_size_bytes:file.size,apk_package_name:'org.example.fixture',apk_version_name:'2.5',apk_version_code:'25',apk_min_sdk:'23'})
})
test('large manifest or corrupt compression fails within the bounded reader',async()=>{
  await assert.rejects(readApkMetadata(zip([['AndroidManifest.xml',b(2_000_001)]])))
})
