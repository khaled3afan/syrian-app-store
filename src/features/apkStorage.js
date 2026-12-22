// Only public service URL; no Cloudflare credentials in the client.
export const R2_API='https://syrian-app-store-apks.motqn-preview.workers.dev'
export const MAX_APK_BYTES=90_000_000
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
export function isR2Path(path){return typeof path==='string'&&new RegExp('^'+uuid+'/'+uuid+'/r2/'+uuid+'\\.apk$','i').test(path)}
export function r2DownloadUrl(id){return R2_API+'/download?id='+encodeURIComponent(id)}
export async function r2Request(client,route,options={}){
  const {data,error}=await client.auth.getSession()
  if(error||!data?.session?.access_token)throw Error('سجّل الدخول أولاً')
  const result=await fetch(R2_API+route,{...options,headers:{...options.headers,Authorization:'Bearer '+data.session.access_token}})
  const dataResult=await result.json().catch(()=>null)
  if(!result.ok||!dataResult)throw Error(dataResult?.error||'تعذر الاتصال بتخزين الملفات')
  return dataResult
}
export async function uploadApk(client,appId,file){
  if(!file||!/\.apk$/i.test(file.name)||file.size<=4||file.size>MAX_APK_BYTES)throw Error('اختر ملف APK بحجم لا يتجاوز 90 MB')
  const result=await r2Request(client,'/upload?app='+encodeURIComponent(appId),{method:'POST',body:file,headers:{'Content-Type':'application/vnd.android.package-archive'}})
  if(!isR2Path(result.path)||result.size!==file.size)throw Error('تعذر تأكيد رفع الملف')
  return result.path
}
export async function apkExists(client,path){
  if(isR2Path(path))return (await r2Request(client,'/check?path='+encodeURIComponent(path))).exists===true
  const {data,error}=await client.storage.from('app-files').createSignedUrl(path,60)
  return !error&&!!data?.signedUrl
}
