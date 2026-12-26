// Shared protocol for the Worker and Durable Object. Sizes are decimal MB except parts.
export const MAX_APK_BYTES=200_000_000
export const SINGLE_APK_BYTES=90_000_000
export const PART_BYTES=10*1024*1024
export const STORAGE_WARNING_BYTES=9_000_000_000
export const EXPIRY_MS=24*60*60*1000
export const validApkSize=bytes=>Number.isSafeInteger(bytes)&&bytes>=5&&bytes<=MAX_APK_BYTES
export function expectedPartBytes(size,number){
  if(!validApkSize(size)||!Number.isInteger(number)||number<1||number>Math.ceil(size/PART_BYTES))return 0
  return Math.min(PART_BYTES,size-(number-1)*PART_BYTES)
}
export function completedParts(size,parts){
  const count=Math.ceil(size/PART_BYTES)
  if(!validApkSize(size)||!Array.isArray(parts)||parts.length!==count)return null
  const sorted=[...parts].sort((a,b)=>a.partNumber-b.partNumber)
  return sorted.every((p,i)=>p.partNumber===i+1&&p.bytes===expectedPartBytes(size,i+1)&&typeof p.etag==='string'&&p.etag.length>0)
    ?sorted.map(({partNumber,etag})=>({partNumber,etag})):null
}
export function ownedMultipartPath(path,userId,appId){
  return typeof path==='string'&&path.split('/')[0]===userId&&path.split('/')[1]===appId
}
// Reject short/long streams even if a client claims a different Content-Length.
export async function readExactPart(body,length){
  if(!body||!Number.isSafeInteger(length)||length<1||length>PART_BYTES)throw Error('invalid part length')
  const reader=body.getReader(),buffer=new Uint8Array(length)
  let offset=0
  try{
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      if(offset+value.length>length){await reader.cancel();throw Error('part too large')}
      buffer.set(value,offset);offset+=value.length
    }
    if(offset!==length)throw Error('incomplete part')
    return buffer.buffer
  }finally{reader.releaseLock()}
}
