import {apkExists,isR2Path,r2Request} from './apkStorage.js'

// No deletion runs before an acknowledged, atomic database publication.
export async function publishHostedApk(client,source,{exists=apkExists,cleanup=cleanupRetiredApk}={}){
  if(!source?.storage_path||!['pending','rejected'].includes(source.status))throw Error('مصدر APK غير قابل للنشر')
  if(!await exists(client,source.storage_path))throw Error('تعذر الوصول إلى الملف المرفوع')
  const {data,error}=await client.rpc('publish_hosted_apk',{p_app_id:source.app_id,p_source_id:source.id,p_expected_status:source.status})
  if(error||data?.published_id!==source.id||!Array.isArray(data.retired))throw Error(error?.message||'تعذر تأكيد النشر؛ راجع حالة المصدر قبل إعادة المحاولة')
  const failures=[]
  for(const retired of data.retired){
    try{await cleanup(client,retired)}catch{failures.push(retired.id)}
  }
  return {cleanupPending:failures}
}

export async function cleanupRetiredApk(client,source){
  if(source.status!=='archived'||!source.storage_path)throw Error('أرشف المصدر أولاً')
  if(source.storage_deleted_at)return
  // The unique storage path and immutable archive in the migration prevent revival.
  const {data,error}=await client.from('app_download_sources').select('*').eq('id',source.id).eq('status','archived').maybeSingle()
  if(error||!data||data.storage_path!==source.storage_path)throw Error('تعذر تأكيد حالة الملف')
  if(data.storage_deleted_at)return
  if(isR2Path(data.storage_path)){
    await r2Request(client,'/delete?path='+encodeURIComponent(data.storage_path),{method:'DELETE'})
  }else{
    const result=await client.storage.from('app-files').remove([data.storage_path])
    if(result.error)throw result.error
    const parts=data.storage_path.split('/'),name=parts.pop()
    const check=await client.storage.from('app-files').list(parts.join('/'),{search:name,limit:100})
    if(check.error||!check.data||check.data.some(o=>o.name===name))throw Error('تعذر تأكيد حذف الملف من Supabase')
  }
  const marked=await client.from('app_download_sources').update({storage_deleted_at:new Date().toISOString()}).eq('id',source.id).eq('status','archived').is('storage_deleted_at',null).select('id').maybeSingle()
  if(marked.error||!marked.data)throw Error('حُذف الملف؛ تعذر تأكيد تسجيل الحذف')
}

// The Worker verifies existence and signs the DB request; the browser never receives a proof.
export async function publishTrustedApk(client,sourceId,{request=r2Request}={}){
  if(!sourceId)throw Error('المصدر غير متاح')
  const result=await request(client,'/trusted-publish-apk?source='+encodeURIComponent(sourceId),{method:'POST',signal:AbortSignal.timeout(45000)})
  if(result?.publishedId!==sourceId||!Number.isSafeInteger(result.cleanupPending)||result.cleanupPending<0)throw Error('تعذر تأكيد النشر')
  return result
}
