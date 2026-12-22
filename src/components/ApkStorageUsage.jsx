import {useEffect,useState} from 'react'
import {r2Request} from '../features/apkStorage.js'
export function ApkStorageUsage({client}){
  const [usage,setUsage]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false)
  async function load(){setLoading(true);setError('');try{setUsage(await r2Request(client,'/usage'))}catch(e){setError(e.message)}finally{setLoading(false)}}
  useEffect(()=>{load()},[client])
  const gb=x=>(x/1e9).toFixed(2)
  return <section className="panel admin-panel admin-tab-panel" data-admin-section="overview">
    <div className="review-row"><b>تخزين ملفات APK — R2</b><button className="secondary" disabled={loading} onClick={load}>{loading?'جارٍ التحميل...':'تحديث المساحة'}</button></div>
    {usage&&<><p>{gb(usage.bytes)} GB من {gb(usage.limit)} GB · {usage.files} ملف أو حجز رفع</p><progress style={{width:'100%'}} max={usage.limit} value={usage.bytes}/>{usage.bytes>=usage.limit*.8&&<p className="notice">اقترب التخزين من الحد الاحترازي. احذف الإصدارات القديمة قبل رفع المزيد.</p>}</>}
    {error&&<p role="alert">{error}</p>}
    <small>يشمل العداد حجوزات الرفع وقد يزيد عن الحجم الفعلي عند انقطاع الرفع. الملفات القديمة على Supabase لا تدخل في هذا العداد.</small>
  </section>
}
