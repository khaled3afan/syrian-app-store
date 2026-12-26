import {storeUpdateDiff,storeListingKey} from '../features/mediaImport.js'
import {safeExternalUrl} from '../features/marketplaceHelpers.js'
const labels={name:'اسم التطبيق',tagline:'الوصف المختصر',description:'الوصف الكامل',original_developer_name:'اسم المطور',icon:'الأيقونة',screenshots:'لقطات الشاشة'}
export function StoreUpdateReview({draft,candidate,selected,setSelected,onApply}){
  const delta=storeUpdateDiff(draft,candidate,candidate.replace)
  const chosen=selected.filter(field=>delta.changes.includes(field))
  const same=Object.values(draft.platforms||{}).some(p=>p.enabled&&storeListingKey(p.store_url)===storeListingKey(candidate.sourceUrl))
  const version=candidate.metadata?.version_name
  return <div className="store-import-candidate">
    {!same&&<p className="notice">الرابط المستورد ليس من روابط المتجر المسجلة لهذه المسودة. تأكد من أنه للتطبيق نفسه قبل تطبيق الحقول.</p>}
    <small>إصدار المتجر: {version||'غير متاح من المصدر'}</small>
    <small>الإصدارات المسجلة لهذه المنصة: {candidate.currentVersions?.length?candidate.currentVersions.join('، '):'غير متاحة'} — رقم إصدار المتجر لا يغير إصدار الملف المرفوع.</small>
    {candidate.metadata?.package_id&&<small dir="ltr">{candidate.metadata.package_id}</small>}
    {!delta.changes.length&&<p role="status">لا توجد فروقات في البيانات المتاحة للمقارنة. قد تكون بعض المعلومات غير متاحة من المتجر.</p>}
    {delta.changes.map(field=><label className="store-import-field" key={field}>
      <input type="checkbox" checked={chosen.includes(field)} onChange={e=>setSelected(old=>e.target.checked?[...new Set([...old,field])]:old.filter(x=>x!==field))}/>
      <span><b>{labels[field]}</b>
      {field==='icon'?<div className="screenshot-editor-preview">{safeExternalUrl(delta.icon)&&<img src={delta.icon} alt="الأيقونة الجديدة" referrerPolicy="no-referrer"/>}</div>:field==='screenshots'?<><small>{candidate.replace?'استبدال مجموعة اللقطات':'إضافة اللقطات الجديدة'} · {delta.newUrls.length} جديدة · {delta.screenshots.length} بعد التطبيق</small><div className="screenshot-editor-preview">{delta.newUrls.map(url=><img key={url} src={url} alt="لقطة جديدة" referrerPolicy="no-referrer" loading="lazy"/>)}</div></>:<><small>الحالي: {draft[field]||'غير محدد'}</small><small>من المتجر: {candidate.metadata[field]}</small></>}
      </span></label>)}
    <button type="button" className="primary" disabled={!chosen.length} onClick={()=>onApply(chosen)}>تطبيق الفروقات المختارة</button>
  </div>
}
