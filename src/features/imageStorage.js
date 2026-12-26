import {R2_API,r2Request} from './apkStorage.js'
import {compressImagePreview,IMAGE_LIMITS,IMAGE_MIME} from './imageMedia.js'
import {safeExternalUrl} from './marketplaceHelpers.js'
import {splitImageLinks} from './mediaImport.js'

export function validLocalImage(file){
  return !!file&&IMAGE_MIME.includes(file.type)&&Number.isSafeInteger(file.size)&&file.size>0&&file.size<=IMAGE_LIMITS.maxOriginalBytes
}
export async function fetchStoreImage(client,url){
  if(import.meta.env?.MODE==='synthetic-preview')throw Error('جلب الصور الفعلي معطّل في هذه المعاينة.')
  const {data,error}=await client.auth.getSession()
  if(error||!data?.session?.access_token)throw Error('سجّل الدخول أولاً')
  const result=await fetch(R2_API+'/media-import?url='+encodeURIComponent(url),{headers:{Authorization:'Bearer '+data.session.access_token},signal:AbortSignal.timeout(20000)})
  if(!result.ok)throw Error('تعذر جلب صورة المتجر. أزلها أو أعد المحاولة.')
  const blob=await result.blob()
  if(!validLocalImage(blob))throw Error('صورة المتجر غير صالحة أو أكبر من 10 MB.')
  return blob
}
async function uploadMedia(client,appId,blob,kind,variant){
  const result=await r2Request(client,'/media-upload?app='+encodeURIComponent(appId)+'&kind='+kind+'&variant='+variant,{method:'POST',headers:{'Content-Type':blob.type},body:blob})
  const url=safeExternalUrl(result.url)
  if(!url||!url.startsWith(R2_API+'/media/'+appId+'/media/')||result.size!==blob.size)throw Error('تعذر تأكيد حفظ الصورة')
  return url
}
export async function saveImageVariant(client,appId,input,kind,{fetchImage=fetchStoreImage,compress=compressImagePreview,upload=uploadMedia}={}){
  const remote=typeof input==='string'
  const original=remote?await fetchImage(client,input):input
  if(!validLocalImage(original))throw Error('اختر صورة PNG أو JPEG أو WebP لا تتجاوز 10 MB.')
  const preview=await compress(original,kind)
  const image_url=await upload(client,appId,preview,kind,'preview')
  // Imported originals are not stored. Manual originals are stored exactly as selected.
  const original_url=remote?input:await upload(client,appId,original,kind,'original')
  return {image_url,original_url}
}
export function galleryWorkPending(draft){
  const imported=new Set(draft.imported_media||[])
  return !!(draft.manual_screenshots?.length||splitImageLinks(draft.screenshots_text).some(url=>imported.has(safeExternalUrl(url))))
}
export function imageWorkPending(draft){
  const imported=new Set(draft.imported_media||[])
  return !!(draft.manual_icon||imported.has(safeExternalUrl(draft.icon_url))||galleryWorkPending(draft))
}
export async function ensureImageSchema(client){
  const results=await Promise.all([client.from('apps').select('icon_original_url').limit(1),client.from('app_screenshots').select('original_url').limit(1)])
  if(results.some(r=>r.error))throw Error('رفع الصور المحلي يحتاج تهيئة قاعدة بيانات الإصدار 2.0.')
}
// Prepare every requested upload before replacing current DB references. Old external
// links stay untouched and existing original links survive reorder/edit.
export async function prepareAppMedia(client,appId,draft,{save=saveImageVariant}={}){
  const imported=new Set(draft.imported_media||[])
  const links=[...new Set(splitImageLinks(draft.screenshots_text).map(url=>safeExternalUrl(url)))]
  const files=draft.manual_screenshots||[]
  if(links.some(url=>!url)||links.length+files.length>20)throw Error('أدخل 20 لقطة شاشة صالحة كحد أقصى.')
  const icon=safeExternalUrl(draft.icon_url)||null
  let icon_url=icon,icon_original_url=icon===draft.saved_icon_url?draft.saved_icon_original_url||null:null
  let iconChanged=Boolean(draft.saved_icon_original_url&&icon!==draft.saved_icon_url)
  if(draft.manual_icon||(icon&&imported.has(icon))){
    const data=await save(client,appId,draft.manual_icon||icon,'icon')
    icon_url=data.image_url;icon_original_url=data.original_url;iconChanged=true
  }
  const screenshots=[]
  for(const url of links){
    if(imported.has(url))screenshots.push(await save(client,appId,url,'screenshot'))
    else screenshots.push({image_url:url,original_url:draft.saved_screenshot_originals?.[url]||null})
  }
  for(const file of files)screenshots.push(await save(client,appId,file,'screenshot'))
  const seen=new Set()
  return {icon_url,icon_original_url,iconChanged,screenshots:screenshots.filter(s=>!seen.has(s.image_url)&&seen.add(s.image_url))}
}
