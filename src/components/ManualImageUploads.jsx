import {useEffect,useState} from 'react'
import {R2_API} from '../features/apkStorage.js'
import {safeExternalUrl} from '../features/marketplaceHelpers.js'
import {validLocalImage} from '../features/imageStorage.js'
function LocalImage({file}){
  const [url,setUrl]=useState('')
  useEffect(()=>{const url=URL.createObjectURL(file);setUrl(url);return()=>URL.revokeObjectURL(url)},[file])
  return url?<img src={url} alt="" style={{width:56,height:56,objectFit:'contain'}}/>:null
}
export function AdminMediaImage({client,url,alt}){
  const source=safeExternalUrl(url)
  const prefix=R2_API+'/media/'
  const managed=source?.startsWith(prefix)
  const [local,setLocal]=useState(null),[failed,setFailed]=useState(false)
  useEffect(()=>{
    if(!managed)return
    let active=true,objectUrl
    const controller=new AbortController()
    setFailed(false);setLocal(null)
    ;(async()=>{
      const {data,error}=await client.auth.getSession()
      if(error||!data?.session?.access_token)throw Error('Unauthorized')
      const response=await fetch(R2_API+'/media-preview?path='+encodeURIComponent(source.slice(prefix.length)),{headers:{Authorization:'Bearer '+data.session.access_token},signal:controller.signal})
      if(!response.ok)throw Error('Preview unavailable')
      const blob=await response.blob()
      if(!validLocalImage(blob))throw Error('Invalid image')
      if(active){objectUrl=URL.createObjectURL(blob);setLocal(objectUrl)}
    })().catch(()=>{if(active)setFailed(true)})
    return()=>{active=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl)}
  },[source,managed,client])
  if(managed&&!local)return <small>{failed?'تعذر عرض الصورة':'جارٍ تحميل المعاينة...'}</small>
  return <img src={managed?local:source||undefined} alt={alt} referrerPolicy="no-referrer"/>
}
export function ManualImageUploads({draft,setDraft,busy=false}){
  const [message,setMessage]=useState('')
  const icon=draft.manual_icon,shots=draft.manual_screenshots||[]
  const accept='image/png,image/jpeg,image/webp'
  function pick(e,kind){
    const files=Array.from(e.target.files||[]);e.target.value=''
    if(!files.length)return
    if(files.some(file=>!validLocalImage(file))){setMessage('اختر صور PNG أو JPEG أو WebP بحد 10 MB للصورة.');return}
    if(kind==='icon')setDraft(old=>({...old,manual_icon:files[0]}))
    else{
      if(shots.length+files.length>20){setMessage('الحد 20 لقطة مع الروابط.');return}
      setDraft(old=>({...old,manual_screenshots:[...(old.manual_screenshots||[]),...files]}))
    }
    setMessage('')
  }
  return <div className="manual-image-uploads">
    <label>رفع أيقونة من الجهاز<input type="file" accept={accept} disabled={busy} onChange={e=>pick(e,'icon')}/></label>
    {icon&&<div className="review-row"><LocalImage file={icon}/><small>{icon.name} · ستُستخدم بدل رابط الأيقونة</small><button type="button" className="secondary" disabled={busy} onClick={()=>setDraft(old=>({...old,manual_icon:null}))}>إزالة</button></div>}
    <label>رفع لقطات شاشة من الجهاز<input type="file" multiple accept={accept} disabled={busy} onChange={e=>pick(e,'screenshot')}/></label>
    {shots.map((file,i)=><div className="review-row" key={i}><LocalImage file={file}/><small>{file.name}</small><button type="button" className="secondary" disabled={busy} onClick={()=>setDraft(old=>({...old,manual_screenshots:old.manual_screenshots.filter((_,index)=>index!==i)}))}>إزالة</button></div>)}
    <small>تضاف الملفات عند الحفظ؛ يحتفظ المتجر بالأصل ونسخة WebP مضغوطة. تُحفظ الصور المستوردة من المتاجر كنسخة مضغوطة فقط.</small>
    {message&&<p role="alert">{message}</p>}
  </div>
}
