// Only images explicitly associated with an app listing are returned.
const PLAY='play.google.com'
const APPLE='apps.apple.com'
const MAX_SHOTS=10
export function parseStoreLink(value) {
  let u
  try { u=new URL(String(value).trim()) } catch { throw new Error('رابط المتجر غير صالح.') }
  if(u.protocol!=='https:'||u.username||u.password||u.port||![PLAY,APPLE].includes(u.hostname))throw new Error('أدخل رابط HTTPS من Google Play أو App Store.')
  if(u.hostname===PLAY){
    const id=u.searchParams.get('id')
    if(u.pathname!=='/store/apps/details'||!id||!/^[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+$/.test(id)||id.length>255)throw new Error('أدخل رابط صفحة التطبيق في Google Play، وليس رابط البحث أو المتجر.')
    const url=new URL('https://play.google.com/store/apps/details')
    url.searchParams.set('id',id);url.searchParams.set('hl','en_US')
    const gl=u.searchParams.get('gl');if(gl&&/^[a-z]{2}$/i.test(gl))url.searchParams.set('gl',gl.toUpperCase())
    return {store:'google',id,url:url.href}
  }
  const id=u.pathname.match(/\/id(\d+)(?:\/|$)/)?.[1]
  if(!id||!/\/app\//.test(u.pathname))throw new Error('أدخل رابط صفحة تطبيق في App Store.')
  const country=u.pathname.match(/^\/([a-z]{2})\//i)?.[1]?.toLowerCase()||'us'
  return {store:'apple',id,country,url:'https://apps.apple.com'+u.pathname}
}

const decode=value=>String(value||'').replace(/\\u003d/gi,'=').replace(/\\u0026/gi,'&').replace(/\\\//g,'/').replace(/&amp;/gi,'&').replace(/&#(?:61|x3d);/gi,'=').trim()
export function imageUrl(value,store,icon=false){
  try{
    const url=new URL(decode(value))
    if(url.protocol!=='https:'||url.username||url.password||url.port)return ''
    if(store==='google'){
      if(url.hostname!=='play-lh.googleusercontent.com'||!/^\/[\w-]+(?:=.*)?$/.test(url.pathname))return ''
      url.pathname=url.pathname.split('=')[0]+(icon?'=w256':'=w1200')
      url.search='';url.hash=''
    }else if(store==='apple'){
      if(!/^is\d+(?:-ssl)?\.mzstatic\.com$/i.test(url.hostname)||!url.pathname.startsWith('/image/'))return ''
      url.hash=''
    }else return ''
    return url.href
  }catch{return ''}
}
function imageKey(url){
  const u=new URL(url)
  if(u.hostname==='play-lh.googleusercontent.com')return u.hostname+u.pathname.split('=')[0]
  return u.hostname+u.pathname.replace(/\/\d+x\d+[^/]*\.(?:jpg|jpeg|png|webp)$/i,'')
}
function unique(values,store,icon=''){
  const seen=new Set(icon?[imageKey(icon)]:[]),result=[]
  for(const value of values){
    const url=imageUrl(value,store)
    if(!url)continue
    const key=imageKey(url)
    if(seen.has(key))continue
    seen.add(key);result.push(url)
    if(result.length>=MAX_SHOTS)break
  }
  return result
}
function attrs(tag){
  const out={}
  for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))out[m[1].toLowerCase()]=m[2]??m[3]??m[4]
  return out
}
function metaImage(html){
  for(const match of html.matchAll(/<meta\b[^>]*>/gi)){
    const a=attrs(match[0])
    if(a.property==='og:image'||a.name==='og:image')return a.content||''
  }
  return ''
}
// Only listing-specific structured fields. Return plain text, never HTML.
function plainText(value,limit=12000){
  if(typeof value!=='string')return ''
  return value.replace(/<br\s*\/?\s*>/gi,'\n').replace(/<\/p>/gi,'\n').replace(/<[^>]*>/g,'')
    .replace(/&(amp|quot|apos|lt|gt|nbsp|#39);/gi,(_,key)=>({'amp':'&','quot':'"','apos':"'",'lt':'<','gt':'>','nbsp':' ','#39':"'"})[key.toLowerCase()])
    .trim().slice(0,limit)
}
export function parseGoogleMetadata(html){
  for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
    if(attrs(match[1]).type!=='application/ld+json')continue
    try{
      const data=JSON.parse(match[2])
      const items=Array.isArray(data)?data:(Array.isArray(data?.['@graph'])?data['@graph']:[data])
      const item=items.find(x=>['SoftwareApplication','MobileApplication'].includes(x?.['@type']))
      if(!item)continue
      const description=plainText(item.description)
      const summary=[...html.matchAll(/<meta\b[^>]*>/gi)].map(m=>attrs(m[0])).find(a=>a.name==='description'||a.property==='og:description')
      const tagline=plainText(summary?.content,300)
      return {name:plainText(item.name,200),description,original_developer_name:plainText(item.author?.name||item.publisher?.name,200),...(tagline&&tagline!==description?{tagline}:{})}
    }catch{/* unsupported markup */}
  }
  return {}
}
export function parseAppleMetadata(data,id){
  const item=data?.results?.find(x=>String(x.trackId)===String(id))
  if(!item)return {}
  return {name:plainText(item.trackName,200),description:plainText(item.description),original_developer_name:plainText(item.sellerName||item.artistName,200),version_name:plainText(item.version,80),package_id:plainText(item.bundleId,255)}
}
export function parseGoogleMedia(html){
  const shots=[]
  let icon=''
  for(const match of html.matchAll(/<img\b[^>]*>/gi)){
    const a=attrs(match[0]),alt=a.alt||''
    const candidate=[a['data-src'],a.src,...String(a.srcset||'').split(',').map(s=>s.trim().split(/\s+/)[0])].find(x=>imageUrl(x,'google'))
    if(!candidate)continue
    if(/^icon image$/i.test(alt)&&!icon)icon=imageUrl(candidate,'google',true)
    if(/^screenshot(?:\s|$)/i.test(alt)||a.class?.split(/\s+/).includes('B5GQxf'))shots.push(candidate)
  }
  if(!icon)icon=imageUrl(metaImage(html),'google',true)
  return {icon_url:icon,screenshots:unique(shots,'google',icon)}
}
export function parseAppleLookup(data,id){
  const item=data?.results?.find(x=>String(x.trackId)===String(id))
  if(!item)return {icon_url:'',screenshots:[]}
  const icon=imageUrl(item.artworkUrl512||item.artworkUrl100,'apple',true)
  return {icon_url:icon,screenshots:unique([...(Array.isArray(item.screenshotUrls)?item.screenshotUrls:[]),...(Array.isArray(item.ipadScreenshotUrls)?item.ipadScreenshotUrls:[])],'apple',icon)}
}
function artwork(a,icon=false){
  if(typeof a?.template!=='string')return ''
  const w=Number(a.width),h=Number(a.height)
  if(!(w>0&&h>0))return ''
  const scale=Math.min(1,(icon?256:1440)/Math.max(w,h))
  const url=a.template.replaceAll('{w}',String(Math.max(1,Math.round(w*scale)))).replaceAll('{h}',String(Math.max(1,Math.round(h*scale)))).replaceAll('{c}','bb').replaceAll('{f}','jpg')
  return imageUrl(url,'apple',icon)
}
export function parseApplePage(html,id){
  let icon=imageUrl(metaImage(html),'apple',true),shots=[]
  const script=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].find(x=>attrs(x[1]).id==='serialized-server-data')
  if(script){
    try{
      const data=JSON.parse(script[2])
      const product=data.data?.find(x=>String(x.intent?.id)===String(id))
      if(product){
        const visit=node=>{
          if(!node||typeof node!=='object')return
          if(node.$kind==='ProductMediaItem'&&node.screenshot){const url=artwork(node.screenshot);if(url)shots.push(url);return}
          if(Array.isArray(node))node.forEach(visit);else Object.values(node).forEach(visit)
        }
        visit(product.data)
      }
    }catch{/* markup can change; never treat unrelated images as screenshots */}
  }
  return {icon_url:icon,screenshots:unique(shots,'apple',icon)}
}
async function fetchText(url,fetchImpl){
  const res=await fetchImpl(url,{redirect:'error',headers:{'Accept-Language':'en-US,en;q=0.9','User-Agent':'Mozilla/5.0 (compatible; SyrianAppsCatalog/1.0)'},signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw new Error('تعذر الوصول إلى صفحة المتجر (HTTP '+res.status+').')
  const max=6*1024*1024
  if(Number(res.headers.get('content-length'))>max)throw new Error('صفحة المتجر أكبر من الحد المسموح.')
  if(!res.body)throw new Error('استجابة المتجر فارغة.')
  const reader=res.body.getReader(),decoder=new TextDecoder()
  let size=0,output=''
  try{
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new Error('صفحة المتجر أكبر من الحد المسموح.')}output+=decoder.decode(value,{stream:true})}
    return output+decoder.decode()
  }finally{reader.releaseLock()}
}
export async function getStoreMedia(value,fetchImpl=fetch){
  const link=parseStoreLink(value)
  if(link.store==='google'){
    const html=await fetchText(link.url,fetchImpl)
    let metadata=parseGoogleMetadata(html)
    try{
      const arabic=new URL(link.url);arabic.searchParams.set('hl','ar')
      const localized=parseGoogleMetadata(await fetchText(arabic.href,fetchImpl))
      metadata={...metadata,...Object.fromEntries(Object.entries(localized).filter(([,v])=>v))}
    }catch{/* original listing remains available */}
    return {...parseGoogleMedia(html),metadata:{...metadata,package_id:link.id},store:link.store}
  }
  let result={icon_url:'',screenshots:[],metadata:{}},failure=null
  try{
    const data=JSON.parse(await fetchText('https://itunes.apple.com/lookup?id='+link.id+'&country='+link.country,fetchImpl))
    result={...parseAppleLookup(data,link.id),metadata:parseAppleMetadata(data,link.id)}
  }catch(error){failure=error}
  if(!result.screenshots.length){
    try{
      const fallback=parseApplePage(await fetchText(link.url,fetchImpl),link.id)
      result={...result,icon_url:result.icon_url||fallback.icon_url,screenshots:fallback.screenshots}
    }catch(error){failure=error}
  }
  if(!result.icon_url&&!result.screenshots.length&&failure)throw failure
  return {...result,store:link.store}
}
