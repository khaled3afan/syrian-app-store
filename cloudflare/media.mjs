export const MEDIA_MAX_BYTES=10_000_000
export const MEDIA_PREVIEW_LIMITS={icon:90_000,screenshot:350_000}
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
export const validMediaPath=path=>typeof path==='string'&&new RegExp('^'+UUID+'/media/[a-f0-9]{64}\\.(webp|png|jpg)$','i').test(path)
export const mediaMime=path=>path.endsWith('.webp')?'image/webp':path.endsWith('.png')?'image/png':'image/jpeg'
export const imageExtension=mime=>({'image/webp':'webp','image/png':'png','image/jpeg':'jpg'})[mime]

export function storeImageUrl(value){
  if(typeof value!=='string'||value.length>2048)return null
  try{
    const u=new URL(value)
    if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash)return null
    if(u.hostname==='play-lh.googleusercontent.com'&&/^\/[\w-]+(?:=.*)?$/.test(u.pathname))return u.href
    if(/^is\d+(?:-ssl)?\.mzstatic\.com$/i.test(u.hostname)&&u.pathname.startsWith('/image/'))return u.href
  }catch{}
  return null
}
export function validRaster(bytes,mime){
  const b=new Uint8Array(bytes)
  if(mime==='image/png')return b.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)
  if(mime==='image/jpeg')return b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217
  if(mime==='image/webp')return b.length>=16&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP'
  return false
}
export async function readMediaBody(body,max){
  if(!body)throw Error('missing body')
  const reader=body.getReader(),chunks=[]
  let size=0
  try{
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>max){await reader.cancel();throw Error('too large')}
      chunks.push(value)
    }
    if(!size)throw Error('empty body')
    const bytes=new Uint8Array(size);let offset=0
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
    return bytes.buffer
  }finally{reader.releaseLock()}
}
export async function mediaKey(appId,bytes,mime){
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
  const path=appId+'/media/'+hash+'.'+imageExtension(mime)
  if(!validMediaPath(path))throw Error('invalid media path')
  return path
}
