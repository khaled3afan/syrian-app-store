import {boundedRequest} from './requestTimeout.js'
export const CATALOG_FORMAT='syrian-app-store/catalog'
export const CATALOG_VERSION=1
export const CATALOG_LIMIT=10_000_000
export const IMPORT_LIMIT=50
export function parseCatalogFile(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>CATALOG_LIMIT)throw Error('حجم الملف يتجاوز الحد المسموح.')
  let value;try{value=JSON.parse(text)}catch{throw Error('ملف JSON غير صالح.')}
  if(value?.format!==CATALOG_FORMAT||value.version!==CATALOG_VERSION||!Array.isArray(value.apps)||value.apps.length>10000)throw Error('صيغة ملف الكتالوج غير مدعومة.')
  if(value.apps.some(a=>!a||typeof a!=='object'||Array.isArray(a)||typeof a.name!=='string'||typeof a.slug!=='string'))throw Error('يتضمن الملف سجلات تطبيقات غير صالحة.')
  return value.apps
}
export function portableApp(a){
  // A catalog file is untrusted. Never forward ownership, media paths, sources,
  // publication status, review metadata or application IDs to the import RPC.
  const platforms=Array.isArray(a.platforms)?a.platforms.map(p=>({platform:p?.platform,store_url:p?.store_url??null,website_url:p?.website_url??null})):null
  return {name:a.name,slug:a.slug,tagline:a.tagline??null,description:a.description,original_developer_name:a.original_developer_name??null,platform:a.platform,platforms,category_slugs:a.category_slugs}
}
export async function catalogRpc(client,kind,apps=[],apply=false){
  const args=kind==='export'?{}:{p_apps:apps.map(portableApp),p_apply:apply}
  if(kind!=='export'&&(apps.length<1||apps.length>IMPORT_LIMIT))throw Error('اختر من تطبيق واحد إلى 50 تطبيقاً.')
  const {data,error}=await boundedRequest(signal=>client.rpc(kind==='export'?'admin_catalog_export':'admin_catalog_import',args).abortSignal(signal),30000)
  if(error){const m=String(error.message||'');throw Error(m.includes('catalog_import_conflict')?'تغيرت البيانات أو يوجد تعارض؛ أعد المعاينة.':m.includes('catalog_export_too_large')?'الكتالوج أكبر من حد التصدير. استخدم النسخ الاحتياطي الخاص بقاعدة البيانات.':error.code==='PGRST202'?'تتطلب هذه الوظيفة ترحيل قاعدة البيانات للإصدار 2.0.':apply?'لم يصل تأكيد الاستيراد. حدّث قائمة التطبيقات وأعد المعاينة قبل المحاولة.':'تعذر تنفيذ العملية. تحقق من الاتصال والصلاحيات.')}
  if(kind==='export'){if(data?.format!==CATALOG_FORMAT||data.version!==CATALOG_VERSION||!Array.isArray(data.apps))throw Error('لم يصل ملف كتالوج صالح.');return data}
  if(!Array.isArray(data?.items)||data.items.length!==apps.length||!Number.isInteger(data.blocked)||data.blocked<0||data.blocked>apps.length||data.applied!==(apply?apps.length:0))throw Error('لم يصل تأكيد كامل؛ تحقق من قائمة التطبيقات.')
  return data
}
