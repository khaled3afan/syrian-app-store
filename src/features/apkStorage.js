// Only public service URL; no Cloudflare credentials in the client.
export const R2_API=(import.meta.env?.MODE==='synthetic-preview'?'https://fixture.invalid':(import.meta.env?.VITE_R2_API||'https://syrian-app-store-apks.motqn-preview.workers.dev')).replace(/\/$/,'')
export const MAX_APK_BYTES=200_000_000
export const DIRECT_APK_BYTES=90_000_000
export const APK_PART_BYTES=10*1024*1024
export const STORAGE_WARNING_BYTES=9_000_000_000
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
export function isR2Path(path){return typeof path==='string'&&new RegExp('^'+uuid+'/'+uuid+'/r2/'+uuid+'\\.apk$','i').test(path)}
export function r2DownloadUrl(id){return R2_API+'/download?id='+encodeURIComponent(id)}
export async function r2Request(client,route,options={}){
  if(import.meta.env?.MODE==='synthetic-preview'){if(route==='/usage')return {bytes:650000000,files:12,warningAt:9000000000};throw Error('عمليات التخزين الفعلية معطّلة في هذه المعاينة.')}
  const {data,error}=await client.auth.getSession()
  if(error||!data?.session?.access_token)throw Error('سجّل الدخول أولاً')
  const result=await fetch(R2_API+route,{...options,headers:{...options.headers,Authorization:'Bearer '+data.session.access_token}})
  const dataResult=await result.json().catch(()=>null)
  if(!result.ok||!dataResult){const error=Error(dataResult?.error||'تعذر الاتصال بتخزين الملفات');error.status=result.status;throw error}
  return dataResult
}
async function retryPart(action,sleep){
  let last
  for(let i=0;i<3;i++){
    try{return await action()}catch(error){
      last=error
      if(error.status&&error.status<500&&![408,409,429].includes(error.status))throw error
      if(i<2)await sleep(300*2**i)
    }
  }
  throw last
}
export async function uploadApk(client,appId,file,{onProgress=()=>{},request=r2Request,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  if(!file||!/\.apk$/i.test(file.name)||!Number.isSafeInteger(file.size)||file.size<=4||file.size>MAX_APK_BYTES)throw Error('اختر ملف APK بحجم لا يتجاوز 200 MB')
  const headers={'Content-Type':'application/vnd.android.package-archive'}
  const app='app='+encodeURIComponent(appId)
  if(file.size<=DIRECT_APK_BYTES){
    const result=await request(client,'/upload?'+app,{method:'POST',body:file,headers})
    if(!isR2Path(result.path)||result.size!==file.size)throw Error('تعذر تأكيد رفع الملف')
    onProgress(100)
    return result.path
  }
  const start=await request(client,'/multipart/start?'+app+'&size='+file.size,{method:'POST'})
  if(!isR2Path(start.path)||start.path.split('/')[1]!==appId||start.partBytes!==APK_PART_BYTES)throw Error('تعذر بدء الرفع المجزأ')
  const args=app+'&path='+encodeURIComponent(start.path)
  try{
    for(let offset=0,number=1;offset<file.size;offset+=APK_PART_BYTES,number++){
      const body=file.slice(offset,Math.min(offset+APK_PART_BYTES,file.size))
      const part=await retryPart(()=>request(client,'/multipart/part?'+args+'&number='+number,{method:'POST',body,headers}),sleep)
      if(part.partNumber!==number)throw Error('تعذر تأكيد الجزء المرفوع')
      onProgress(Math.min(99,Math.floor((offset+body.size)/file.size*100)))
    }
    const completed=await retryPart(()=>request(client,'/multipart/complete?'+args,{method:'POST'}),sleep)
    if(completed.path!==start.path||completed.size!==file.size)throw Error('تعذر تأكيد حجم الملف المكتمل')
    onProgress(100)
    return completed.path
  }catch(error){
    // If complete succeeded but its reply was lost, abort recovers the verified object.
    try{
      const aborted=await request(client,'/multipart/abort?'+args,{method:'POST'})
      if(aborted.completed&&aborted.path===start.path&&aborted.size===file.size){onProgress(100);return aborted.path}
    }catch{/* server expiry cleanup retains uncertain reservations */}
    throw error
  }
}
export async function apkExists(client,path){
  if(isR2Path(path))return (await r2Request(client,'/check?path='+encodeURIComponent(path))).exists===true
  const {data,error}=await client.storage.from('app-files').createSignedUrl(path,60)
  return !error&&!!data?.signedUrl
}
