import {safeExternalUrl} from './marketplaceHelpers.js'

// Adjustable launch defaults. Compression runs only on the importing device.
export const IMAGE_LIMITS={
  maxOriginalBytes:10_000_000,
  maxPixels:30_000_000,
  icon:{maxEdge:256,targetBytes:90_000,quality:.82},
  screenshot:{maxEdge:1280,targetBytes:350_000,quality:.78}
}
export const IMAGE_MIME=['image/png','image/jpeg','image/webp']
export const ORIGINAL_TIMEOUT_MS=4500

export function imageDimensions(width,height,maxEdge){
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width*height>IMAGE_LIMITS.maxPixels)throw Error('أبعاد الصورة خارج الحد المسموح.')
  const scale=Math.min(1,maxEdge/Math.max(width,height))
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}
}

// Always retain the original uploaded bytes outside this helper. Only the display copy is encoded.
export async function compressImagePreview(file,kind='screenshot',{decode=blob=>createImageBitmap(blob),makeCanvas=()=>document.createElement('canvas')}={}){
  if(!file||!IMAGE_MIME.includes(file.type)||file.size<1||file.size>IMAGE_LIMITS.maxOriginalBytes)throw Error('اختر صورة PNG أو JPEG أو WebP لا تتجاوز 10 MB.')
  const limits=IMAGE_LIMITS[kind]
  if(!limits||!limits.maxEdge)throw Error('نوع معاينة غير معروف.')
  const bitmap=await decode(file)
  try{
    let dimensions=imageDimensions(bitmap.width,bitmap.height,limits.maxEdge)
    let best=null
    const canvas=makeCanvas()
    const context=canvas.getContext('2d')
    if(!context)throw Error('تعذر إعداد ضغط الصور.')
    for(let attempt=0;attempt<6;attempt++){
      canvas.width=dimensions.width;canvas.height=dimensions.height
      context.clearRect(0,0,canvas.width,canvas.height)
      context.drawImage(bitmap,0,0,canvas.width,canvas.height)
      const quality=Math.max(.5,limits.quality-(attempt%3)*.12)
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality))
      if(!blob||blob.type!=='image/webp')throw Error('هذا المتصفح لا يدعم ضغط WebP.')
      if(!best||blob.size<best.size)best=blob
      if(blob.size<=limits.targetBytes)return blob
      if(attempt%3===2)dimensions=imageDimensions(dimensions.width,dimensions.height,Math.max(1,Math.floor(Math.max(dimensions.width,dimensions.height)*.8)))
    }
    if(best?.size<=limits.targetBytes)return best
    throw Error('تعذر ضغط الصورة إلى الحجم المطلوب؛ اختر صورة أبسط أو أصغر.')
  }finally{bitmap.close?.()}
}

export function originalImageUrl(preview,original){
  const p=safeExternalUrl(preview)
  const o=safeExternalUrl(original)
  // HTTPS only for new full-resolution sources; never refetch the same legacy URL.
  return o&&o!==p&&new URL(o).protocol==='https:'?o:null
}

// High-resolution image loading happens on opening the gallery only. Failed/slow originals
// leave the cached compressed preview visible. No fetch, tracking, or retry on the thumbnail strip.
export function loadOriginalImage(url,{createImage=()=>new Image(),timeout=ORIGINAL_TIMEOUT_MS,onReady=()=>{},onFallback=()=>{}}={}){
  const source=safeExternalUrl(url)
  if(!source||new URL(source).protocol!=='https:'){onFallback();return ()=>{}}
  const img=createImage()
  let done=false
  let timer
  const finish=success=>{
    if(done)return
    done=true;clearTimeout(timer);img.onload=null;img.onerror=null
    if(success)onReady(source)
    else{img.removeAttribute?.('src');onFallback()}
  }
  img.referrerPolicy='no-referrer'
  img.onload=()=>finish(img.naturalWidth>=100&&img.naturalHeight>=100)
  img.onerror=()=>finish(false)
  timer=setTimeout(()=>finish(false),timeout)
  img.src=source
  return ()=>{done=true;clearTimeout(timer);img.onload=null;img.onerror=null;img.removeAttribute?.('src')}
}
