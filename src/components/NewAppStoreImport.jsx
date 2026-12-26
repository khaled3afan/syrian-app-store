import { useEffect, useRef, useState } from 'react'
import { supportedStoreUrl, importableTextFields } from '../features/mediaImport.js'
import { safeExternalUrl } from '../features/marketplaceHelpers.js'

const labels={name:'اسم التطبيق',tagline:'الوصف المختصر',description:'الوصف الكامل',original_developer_name:'المطور',icon:'الأيقونة',screenshots:'لقطات الشاشة',store_link:'رابط المتجر الرسمي',package_id:'استخدام معرّف الحزمة لاقتراح رابط التطبيق'}

export function NewAppStoreImport({client,onApply,busy,onBusyChange,initialUrl=''}){
  const [url,setUrl]=useState(initialUrl)
  const [candidate,setCandidate]=useState(null)
  const [selected,setSelected]=useState([])
  const [loading,setLoading]=useState(false)
  const [message,setMessage]=useState('')
  const generation=useRef(0)
  useEffect(()=>()=>{generation.current++;onBusyChange(false)},[onBusyChange])
  function invalidate(value){
    generation.current++;setUrl(value);setCandidate(null);setSelected([]);setMessage('');setLoading(false);onBusyChange(false)
  }
  async function load(){
    if(loading||busy||!supportedStoreUrl(url))return
    const request=++generation.current
    setLoading(true);onBusyChange(true);setCandidate(null);setSelected([]);setMessage('')
    try{
      const {data,error}=await client.functions.invoke('import-store-media',{body:{url:url.trim()}})
      if(error){
        let reason
        try{reason=(await error.context?.json())?.error}catch{/* SDK message fallback */}
        throw new Error(reason||error.message)
      }
      if(!data?.success)throw new Error(data?.error||'لا تتوفر بيانات قابلة للاستيراد.')
      if(request!==generation.current)return
      const available=[...importableTextFields.filter(field=>typeof data.metadata?.[field]==='string'&&data.metadata[field].trim())]
      if(safeExternalUrl(data.icon_url))available.push('icon')
      const screenshots=(Array.isArray(data.screenshots)?data.screenshots:[]).map(safeExternalUrl).filter(Boolean)
      if(screenshots.length)available.push('screenshots')
      available.push('store_link')
      if(data.metadata?.package_id)available.push('package_id')
      setCandidate({...data,screenshots,available,sourceUrl:url.trim()});setSelected(available)
      setMessage('راجع الحقول ثم اختر ما تريد نقله إلى المسودة.')
    }catch(error){if(request===generation.current)setMessage('تعذر الاستيراد: '+(error.message||'خطأ غير معروف'))}
    finally{if(request===generation.current){setLoading(false);onBusyChange(false)}}
  }
  return <div className="new-app-import">
    <label>رابط التطبيق في Google Play أو App Store<input type="url" dir="ltr" value={url} onChange={e=>invalidate(e.target.value)} disabled={busy||loading} placeholder="https://play.google.com/store/apps/details?id=..."/></label>
    <button type="button" className="secondary" disabled={busy||loading||!supportedStoreUrl(url)} onClick={load}>{loading?'جارٍ جلب البيانات…':'جلب بيانات التطبيق'}</button>
    {!!url&&!supportedStoreUrl(url)&&<small>أدخل رابط صفحة تطبيق، وليس رابط نتائج البحث.</small>}
    {message&&<p role="status" className="message">{message}</p>}
    {candidate&&<div className="store-import-candidate">
      {candidate.available.map(field=><label className="store-import-field" key={field}><input type="checkbox" checked={selected.includes(field)} disabled={busy} onChange={e=>setSelected(old=>e.target.checked?[...old,field]:old.filter(x=>x!==field))}/><span><b>{labels[field]}</b>{importableTextFields.includes(field)&&<small>{candidate.metadata[field]}</small>}{field==='package_id'&&<small dir="ltr">{candidate.metadata.package_id}</small>}{field==='store_link'&&<small dir="ltr">{candidate.sourceUrl}</small>}{field==='icon'&&<img className="import-icon-preview" src={safeExternalUrl(candidate.icon_url)} alt="أيقونة مستوردة"/>}{field==='screenshots'&&<div className="screenshot-editor-preview">{candidate.screenshots.map((src,i)=><img key={i} src={src} alt={'لقطة '+(i+1)}/>)}</div>}</span></label>)}
      {candidate.metadata?.version_name&&<small>إصدار المتجر: {candidate.metadata.version_name} (ليس إصدار ملف APK)</small>}
      <button type="button" className="primary" disabled={!selected.length||busy} onClick={()=>{onApply(candidate,selected,candidate.sourceUrl);setCandidate(null);setMessage('نُقلت الحقول المختارة إلى المسودة. راجعها قبل النشر.')}}>نقل الحقول المختارة</button>
    </div>}
  </div>
}
