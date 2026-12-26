export const STAFF_PERMISSIONS={reports:'متابعة البلاغات',categories:'تصنيفات التطبيقات',moderate_apps:'نشر وأرشفة التطبيقات'}
export const permissionList=value=>Array.isArray(value)?[...new Set(value.filter(v=>Object.hasOwn(STAFF_PERMISSIONS,v)))]:[]
export const trustedDeveloper=developer=>developer?.status==='approved'&&developer.is_verified===true&&developer.is_trusted===true
export async function confirmedRpc(client,name,args,expected){
  const {data,error}=await client.rpc(name,args)
  if(error)throw Error(error.message||'تعذر تنفيذ العملية')
  if(expected!==undefined&&data!==expected)throw Error('لم يصل تأكيد العملية')
  return data
}
