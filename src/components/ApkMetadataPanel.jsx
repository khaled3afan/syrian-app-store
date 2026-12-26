import {useEffect,useState} from 'react'
import {readApkMetadata,formatApkSize} from '../features/apkMetadata.js'
const labels={label:'اسم التطبيق',packageName:'معرّف الحزمة',versionName:'رقم الإصدار',description:'وصف مضمّن في التطبيق',icon:'أيقونة التطبيق'}
function ApkIconPreview({file}){
  const [url,setUrl]=useState(null)
  useEffect(()=>{const next=URL.createObjectURL(file);setUrl(next);return()=>URL.revokeObjectURL(next)},[file])
  return url?<img src={url} alt="أيقونة مستخرجة" style={{width:56,height:56,objectFit:'contain'}}/>:null
}
export function ApkMetadataPanel({file,onResult,onApply,mode='new',busy=false}){
  const [state,setState]=useState(null),[selected,setSelected]=useState([])
  useEffect(()=>{
    if(!file)return
    let active=true
    setSelected([]);setState({file,status:'loading'});onResult?.({file,data:null,pending:true})
    readApkMetadata(file).then(data=>{
      if(!active)return
      setState({file,status:'ready',data})
      setSelected((mode==='new'?['label','packageName','versionName','description','icon']:['versionName']).filter(k=>data[k]))
      onResult?.({file,data})
    }).catch(()=>{
      if(!active)return
      setState({file,status:'error'});onResult?.({file,data:null})
    })
    return()=>{active=false}
  },[file,mode,onResult])
  if(!file)return null
  const data=state?.file===file?state.data:null
  const status=state?.file===file?state.status:'loading'
  const fields=(mode==='new'?['label','packageName','versionName','description','icon']:['versionName']).filter(k=>data?.[k])
  return <section className="notice" aria-label="معلومات APK">
    <b>معلومات الملف</b><small dir="ltr"> {formatApkSize(file.size)}</small>
    {status==='loading'&&<p role="status">جارٍ قراءة المعلومات من الملف على جهازك...</p>}
    {status==='error'&&<p role="status">تعذر استخراج المعلومات تلقائيًا. يمكنك إكمال الإدخال والرفع المعتادين.</p>}
    {data&&<>
      {mode==='release'&&data.packageName&&<p>معرّف الحزمة: <bdi>{data.packageName}</bdi></p>}
      {mode==='release'&&data.label&&<p>الاسم المضمّن: {data.label}</p>}
      {data.versionCode&&<p>رمز الإصدار: <bdi>{data.versionCode}</bdi></p>}
      {data.minSdk&&<p>أقل Android SDK: <bdi>{data.minSdk}</bdi></p>}
      {fields.map(k=><label key={k} className="store-import-field"><input type="checkbox" checked={selected.includes(k)} disabled={busy} onChange={e=>setSelected(old=>e.target.checked?[...old,k]:old.filter(x=>x!==k))}/><span><b>{labels[k]}</b>{k==='icon'?<ApkIconPreview file={data.icon}/>:<small><bdi>{data[k]}</bdi></small>}</span></label>)}
      {fields.length>0&&<button type="button" className="secondary" disabled={busy||!selected.length} onClick={()=>onApply(data,selected)}>استخدام الحقول المختارة</button>}
      {mode==='new'&&!data.icon&&<small>لم تتوفر أيقونة نقطية قابلة للاستخراج. يمكنك استيراد الأيقونة من المتجر أو رفعها يدويًا.</small>}
    </>}
    <small>المعلومات مقروءة من الملف، وليست فحصًا للأمان أو تحققًا من الناشر.</small>
  </section>
}
