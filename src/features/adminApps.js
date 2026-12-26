import {normalize} from './marketplaceHelpers.js'
import {boundedRequest} from './requestTimeout.js'
export const BULK_LIMIT=50
export const appStatusLabels={published:'منشور',pending:'قيد المراجعة',draft:'مسودة',rejected:'مرفوض',archived:'مؤرشف'}
export function appCategoryIds(app){
  return [...new Set([app.category_id,...(app.app_categories||[]).map(c=>c.category_id)].filter(Boolean))]
}
export function filterAdminApps(apps,{query='',status='all',category='all',sort='recent'}={}){
  const q=normalize(query.trim())
  const rows=apps.filter(a=>(status==='all'||a.status===status)&&(category==='all'||(category==='none'?!appCategoryIds(a).length:appCategoryIds(a).includes(category)))&&(!q||[a.name,a.slug,a.original_developer_name,a.developer?.full_name,a.developer?.organization_name].some(v=>normalize(v||'').includes(q))))
  return rows.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'ar'):String(b.created_at||'').localeCompare(String(a.created_at||'')))
}
export function bulkEligibility(apps,action){
  if(!apps.length||apps.length>BULK_LIMIT)return false
  if(apps.some(a=>!a.id||!a.updated_at)||new Set(apps.map(a=>a.id)).size!==apps.length)return false
  if(action==='publish')return apps.every(a=>['pending','archived'].includes(a.status))
  if(action==='archive')return apps.every(a=>a.status==='published')
  return ['category_add','category_replace'].includes(action)
}
export async function applyBulkApps(client,apps,action,categoryId=null){
  if(!bulkEligibility(apps,action)||(['category_add','category_replace'].includes(action)?!categoryId:!!categoryId))throw Error('الاختيار غير مناسب للعملية.')
  const selection=apps.map(({id,status,updated_at})=>({id,status,updated_at}))
  const {data,error}=await boundedRequest(signal=>client.rpc('admin_bulk_apps',{p_action:action,p_selection:selection,p_category_id:categoryId}).abortSignal(signal),20000)
  if(error){
    const message=String(error.message||'')
    const known={bulk_stale_selection:'تغيرت بيانات أحد التطبيقات. حُدّثت القائمة؛ أعد التحديد.',bulk_missing_download:'أحد التطبيقات لا يحتوي مصدر تنزيل جاهزًا للنشر. راجعه منفردًا.',bulk_invalid_status:'حالة أحد التطبيقات لا تسمح بهذه العملية.',bulk_category_unavailable:'التصنيف غير متاح.',app_name_conflict:'يوجد تطبيق آخر بالاسم نفسه.',bulk_admin_required:'هذه العملية للمدير فقط.'}
    const match=Object.keys(known).find(key=>message.includes(key))
    throw Error(match?known[match]:error.code==='PGRST202'?'العمليات الجماعية تتطلب ترحيل الإصدار 2.0.':'لم يصل تأكيد العملية. تحقق من البيانات المحدثة قبل إعادة المحاولة.')
  }
  if(data?.affected!==apps.length||data?.action!==action)throw Error('لم يصل تأكيد كامل. تحقق من البيانات المحدثة قبل إعادة المحاولة.')
  return data.affected
}
export function adminTasks(data){
  return [
    {label:'تطبيقات قيد المراجعة',count:data.apps.length,tab:'requests'},
    {label:'مسودات التطبيقات',count:data.allApps.filter(a=>a.status==='draft').length,tab:'applications',status:'draft'},
    {label:'إصدارات ومصادر تنزيل',count:data.sources.length+data.versions.length,tab:'requests'},
    {label:'طلبات المطورين',count:data.developers.length,tab:'developers'},
    {label:'طلبات التعديل والنقل',count:data.changes.length+data.transfers.length,tab:'requests'},
    {label:'بلاغات تحتاج متابعة',count:data.reports.length,tab:'reports'}
  ]
}
