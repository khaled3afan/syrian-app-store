// Read only selected ZIP entries; no execution, installation, signature or malware inspection.
import {MAX_APK_BYTES} from './apkStorage.js'
const U8=new TextDecoder(),U16=new TextDecoder('utf-16le')
const MANIFEST_LIMIT=2_000_000,RESOURCE_LIMIT=24_000_000,ICON_LIMIT=2_000_000,CD_LIMIT=16_000_000
const ANDROID='http://schemas.android.com/apk/res/android'
const invalid=()=>{throw Error('تعذر قراءة بنية APK')}
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength)
function bounds(v,p,n){if(!Number.isSafeInteger(p)||!Number.isSafeInteger(n)||p<0||n<0||p+n>v.byteLength)invalid()}
function u16(v,p){bounds(v,p,2);return v.getUint16(p,true)}
function u32(v,p){bounds(v,p,4);return v.getUint32(p,true)}
function chunk(v,p,end=v.byteLength){
  bounds(v,p,8);const type=u16(v,p),header=u16(v,p+2),size=u32(v,p+4)
  if(header<8||size<header||p+size>end)invalid()
  return {type,header,size,p,end:p+size}
}
function* chunks(v,start,end){
  for(let p=start,n=0;p<end;){if(++n>200000)invalid();const c=chunk(v,p,end);yield c;p=c.end}
}
function stringPool(v,c){
  if(c.type!==1||c.header<28)invalid()
  const count=u32(v,c.p+8),flags=u32(v,c.p+16),start=c.p+u32(v,c.p+20)
  if(count>1000000||c.p+c.header+count*4>start||start>c.end)invalid()
  const bytes=new Uint8Array(v.buffer,v.byteOffset,v.byteLength)
  function len8(p){if(p>=c.end)invalid();const b=bytes[p];if(b&128){if(p+1>=c.end)invalid();return [((b&127)<<8)|bytes[p+1],p+2]}return [b,p+1]}
  function len16(p){if(p+2>c.end)invalid();const b=u16(v,p);if(b&0x8000){if(p+4>c.end)invalid();return [(b&0x7fff)*65536+u16(v,p+2),p+4]}return [b,p+2]}
  return index=>{
    if(index===0xffffffff)return null
    if(index>=count)invalid()
    let p=start+u32(v,c.p+c.header+index*4)
    if(p>=c.end)invalid()
    if(flags&0x100){let length;[,p]=len8(p);[length,p]=len8(p);if(length>32768||p+length>=c.end)invalid();return U8.decode(bytes.subarray(p,p+length))}
    let length;[length,p]=len16(p);if(length>16384||p+length*2+2>c.end)invalid();return U16.decode(bytes.subarray(p,p+length*2))
  }
}
function typed(v,p,strings){
  if(u16(v,p)<8)invalid()
  bounds(v,p,8)
  const type=v.getUint8(p+3),data=u32(v,p+4)
  if(type===3)return {kind:'string',value:strings(data)}
  if(type===1)return {kind:'ref',value:data}
  if(type===0x10||type===0x11)return {kind:'number',value:data}
  return null
}
export function parseBinaryManifest(bytes){
  const v=view(bytes),root=chunk(v,0);if(root.type!==3)invalid()
  let strings=null,depth=0,seenRoot=false
  const output={}
  for(const c of chunks(v,root.header,root.end)){
    if(c.type===1){strings=stringPool(v,c);continue}
    if(c.type===0x103){depth--;if(depth<0)invalid();continue}
    if(c.type!==0x102)continue
    if(!strings||c.header<16||c.p+36>c.end)invalid()
    const ext=c.p+c.header,name=strings(u32(v,ext+4)),start=ext+u16(v,ext+8),size=u16(v,ext+10),count=u16(v,ext+12)
    if(size<20||count>2048||start<ext+20||start+size*count>c.end)invalid()
    const attrs={}
    for(let i=0;i<count;i++){
      const p=start+i*size,ns=strings(u32(v,p)),key=strings(u32(v,p+4))
      if(ns!==ANDROID&&ns!==null)continue
      attrs[(ns===ANDROID?'android:':'')+key]=typed(v,p+12,strings)
    }
    if(depth===0){if(name!=='manifest'||seenRoot)invalid();seenRoot=true;Object.assign(output,{package:attrs.package,versionName:attrs['android:versionName'],versionCode:attrs['android:versionCode'],versionCodeMajor:attrs['android:versionCodeMajor']})}
    else if(depth===1&&name==='application')Object.assign(output,{label:attrs['android:label'],description:attrs['android:description'],icon:attrs['android:icon'],roundIcon:attrs['android:roundIcon']})
    else if(depth===1&&name==='uses-sdk')output.minSdk=attrs['android:minSdkVersion']
    depth++
  }
  if(!seenRoot||depth!==0)invalid()
  return output
}
function resourceResolver(bytes){
  const v=view(bytes),root=chunk(v,0);if(root.type!==2)invalid()
  let strings
  const packages=[]
  for(const c of chunks(v,root.header,root.end)){
    if(c.type===1&&!strings)strings=stringPool(v,c)
    if(c.type===0x200)packages.push(c)
  }
  if(!strings)invalid()
  const cache=new Map()
  function entries(id){
    if(cache.has(id))return cache.get(id)
    const out=[]
    const pkgId=id>>>24,type=(id>>>16)&255,index=id&65535
    for(const pkg of packages){
      if(pkg.header<284||u32(v,pkg.p+8)!==pkgId)continue
      const typeOffset=pkg.header>=288?u32(v,pkg.p+284):0
      for(const c of chunks(v,pkg.p+pkg.header,pkg.end)){
        if(c.type!==0x201||c.header<24||v.getUint8(c.p+8)+typeOffset!==type)continue
        const flags=v.getUint8(c.p+9),count=u32(v,c.p+12),entryStart=c.p+u32(v,c.p+16),offsetStart=c.p+c.header
        if(count>65536||entryStart<offsetStart||entryStart>c.end)continue
        let offset
        if(flags&1){
          if(offsetStart+count*4>entryStart)continue
          let lo=0,hi=count-1
          while(lo<=hi){const m=(lo+hi)>>1,p=offsetStart+m*4,idx=u16(v,p);if(idx===index){offset=u16(v,p+2)*4;break}if(idx<index)lo=m+1;else hi=m-1}
        }else if(flags&2){
          if(index>=count||offsetStart+count*2>entryStart)continue
          const raw=u16(v,offsetStart+index*2);if(raw!==65535)offset=raw*4
        }else{
          if(index>=count||offsetStart+count*4>entryStart)continue
          const raw=u32(v,offsetStart+index*4);if(raw!==0xffffffff)offset=raw
        }
        if(offset===undefined)continue
        const p=entryStart+offset
        if(p+8>c.end)continue
        const size=u16(v,p),entryFlags=u16(v,p+2)
        if(size<8||(entryFlags&9)||p+size+8>c.end)continue // complex/compact entries not interpreted
        const value=typed(v,p+size,strings);if(!value)continue
        const config=u32(v,c.p+20)
        const lang=config>=12&&c.header>=32?String.fromCharCode(v.getUint8(c.p+28),v.getUint8(c.p+29)):''
        const density=config>=16&&c.header>=36?u16(v,c.p+34):0
        out.push({...value,locale:lang==='ar'?3:lang==='\0\0'||!lang?2:lang==='en'?1:0,density})
        if(out.length>256)break
      }
    }
    cache.set(id,out);return out
  }
  return function resolve(value,seen=new Set(),depth=0,budget={left:128}){
    if(--budget.left<0)return []
    if(!value)return []
    if(value.kind!=='ref')return [value]
    if(depth>=8||seen.has(value.value)||seen.size>=64)return []
    const next=new Set(seen);next.add(value.value)
    const found=[]
    for(const entry of entries(value.value)){
      for(const item of resolve(entry,next,depth+1,budget)){found.push({...item,locale:entry.locale,density:entry.density});if(found.length>=256)return found}
    }
    return found
  }
}
async function zipReader(file){
  const tailSize=Math.min(file.size,65557),tail=new Uint8Array(await file.slice(file.size-tailSize).arrayBuffer()),v=view(tail)
  let e=-1
  for(let p=tailSize-22;p>=0;p--)if(u32(v,p)===0x06054b50&&p+22+u16(v,p+20)===tailSize){e=p;break}
  if(e<0||u16(v,e+4)||u16(v,e+6)||u16(v,e+8)!==u16(v,e+10))invalid()
  const count=u16(v,e+10),size=u32(v,e+12),offset=u32(v,e+16)
  if(count===65535||size>CD_LIMIT||offset+size>file.size-tailSize+e)invalid()
  const cd=new Uint8Array(await file.slice(offset,offset+size).arrayBuffer()),d=view(cd),entries=new Map()
  let p=0
  for(let i=0;i<count;i++){
    if(p+46>cd.length||u32(d,p)!==0x02014b50)invalid()
    const names=u16(d,p+28),extra=u16(d,p+30),comment=u16(d,p+32),end=p+46+names+extra+comment
    if(end>cd.length)invalid()
    const name=U8.decode(cd.subarray(p+46,p+46+names))
    if(entries.has(name))invalid()
    entries.set(name,{method:u16(d,p+10),flags:u16(d,p+8),compressed:u32(d,p+20),size:u32(d,p+24),offset:u32(d,p+42)})
    p=end
  }
  async function read(name,limit){
    const entry=entries.get(name)
    if(!entry)return null
    if(entry.size>limit||entry.compressed>limit+65536||entry.flags&1||![0,8].includes(entry.method)||entry.offset+30>offset)invalid()
    const local=view(new Uint8Array(await file.slice(entry.offset,entry.offset+30).arrayBuffer()))
    if(u32(local,0)!==0x04034b50||u16(local,8)!==entry.method)invalid()
    const start=entry.offset+30+u16(local,26)+u16(local,28)
    if(start+entry.compressed>offset)invalid()
    const body=file.slice(start,start+entry.compressed)
    if(entry.method===0){if(entry.compressed!==entry.size)invalid();return new Uint8Array(await body.arrayBuffer())}
    const stream=body.stream().pipeThrough(new DecompressionStream('deflate-raw'))
    const reader=stream.getReader(),result=new Uint8Array(entry.size)
    let at=0
    try{while(true){const {value,done}=await reader.read();if(done)break;if(at+value.byteLength>entry.size){await reader.cancel();invalid()}result.set(value,at);at+=value.byteLength}}finally{reader.releaseLock()}
    if(at!==entry.size)invalid()
    return result
  }
  return {read}
}
function clean(value,max=200){return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):null}
function rasterMime(b){
  if(b?.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png'
  if(b?.length>=4&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217)return 'image/jpeg'
  if(b?.length>=16&&U8.decode(b.slice(0,4))==='RIFF'&&U8.decode(b.slice(8,12))==='WEBP')return 'image/webp'
  return null
}
export async function readApkMetadata(file){
  if(!file||!Number.isSafeInteger(file.size)||file.size<22||file.size>MAX_APK_BYTES)throw Error('اختر ملف APK بحجم لا يتجاوز 200 MB')
  const zip=await zipReader(file),manifest=await zip.read('AndroidManifest.xml',MANIFEST_LIMIT)
  if(!manifest)invalid()
  const attrs=parseBinaryManifest(manifest)
  let resolve=v=>v&&v.kind!=='ref'?[v]:[]
  if(Object.values(attrs).some(a=>a?.kind==='ref')){
    try{const resources=await zip.read('resources.arsc',RESOURCE_LIMIT);if(resources)resolve=resourceResolver(resources)}catch{/* partial metadata is acceptable */}
  }
  const candidates=a=>{try{return resolve(a)}catch{return []}}
  const best=a=>candidates(a).sort((a,b)=>(b.locale||0)-(a.locale||0))[0]?.value
  const packageName=clean(best(attrs.package),255)
  const versionName=clean(String(best(attrs.versionName)??''),120)||null
  const low=best(attrs.versionCode),major=best(attrs.versionCodeMajor)
  const versionCode=Number.isInteger(low)?((BigInt(Number.isInteger(major)?major:0)<<32n)+BigInt(low)).toString():null
  const minSdk=clean(String(best(attrs.minSdk)??''),30)||null
  let icon=null
  for(const candidate of [...candidates(attrs.icon),...candidates(attrs.roundIcon)].sort((a,b)=>Math.min(b.density||0,640)-Math.min(a.density||0,640)).slice(0,32)){
    const name=candidate.value
    // Exact manifest resource only; never guess from unrelated app assets or render adaptive/vector XML.
    if(typeof name!=='string'||!/^(?:res\/)?[\w./-]+\.(png|jpe?g|webp)$/i.test(name)||name.includes('..'))continue
    try{const bytes=await zip.read(name,ICON_LIMIT),mime=rasterMime(bytes);if(mime){icon=new File([bytes],name.split('/').pop(),{type:mime});break}}catch{/* unsupported resource */}
  }
  return {packageName:/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(packageName||'')?packageName:null,versionName,versionCode,minSdk,label:clean(best(attrs.label)),description:clean(best(attrs.description),2000),icon,size:file.size}
}

export function apkMetadataFields(file,metadata){
  if(!file)return {}
  return {apk_size_bytes:file.size,apk_package_name:metadata?.packageName||null,apk_version_name:metadata?.versionName||null,apk_version_code:metadata?.versionCode||null,apk_min_sdk:metadata?.minSdk||null}
}

export async function ensureApkMetadataSchema(client){
  const {error}=await client.from('app_download_sources').select('apk_size_bytes,apk_package_name,apk_version_name,apk_version_code,apk_min_sdk').limit(1)
  if(error)throw Error('استخراج معلومات APK يتطلب تهيئة قاعدة بيانات الإصدار 2.0.')
}
export function applyApkDraft(draft,data,selected){
  const next={...draft}
  if(selected.includes('label')&&data.label)next.name=data.label
  if(selected.includes('packageName')&&data.packageName)next.package_id=data.packageName
  if(selected.includes('versionName')&&data.versionName)next.version_name=data.versionName
  if(selected.includes('description')&&data.description)next.description=data.description
  if(selected.includes('icon')&&data.icon)next.manual_icon=data.icon
  return next
}
export function formatApkSize(bytes){
  return Number.isFinite(bytes)&&bytes>0?(bytes/1e6).toFixed(bytes<1e6?2:1)+' MB':null
}
