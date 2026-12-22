export const developerStatus={published:'منشور',pending:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض',archived:'مؤرشف',draft:'مسودة'}
export function dashboardApps(apps,query='',status='all'){
  const q=query.trim().toLocaleLowerCase('ar')
  return apps.filter(app=>(status==='all'||app.status===status)&&(!q||[app.name,app.tagline,app.category?.name_ar].some(v=>String(v||'').toLocaleLowerCase('ar').includes(q))))
}
export function requestRows(changes,transfers,apps){
  const names=new Map(apps.map(a=>[a.id,a.name]))
  return [...changes.map(r=>({...r,kind:'تعديل البيانات'})),...transfers.map(r=>({...r,kind:'نقل التطبيق'}))].map(r=>({...r,name:names.get(r.app_id)||'تطبيق غير متاح'})).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))
}
