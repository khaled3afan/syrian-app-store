import {useEffect,useRef,useState} from 'react'
import {r2Request,STORAGE_WARNING_BYTES} from '../features/apkStorage.js'
import {storageUsageState} from '../features/storageUsage.js'

export function ApkStorageUsage({client,userId}){
  const [usage,setUsage]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false)
  const [permission,setPermission]=useState(()=>typeof Notification==='undefined'?'unsupported':Notification.permission)
  const pending=useRef(false),generation=useRef(0),notified=useRef(false)
  async function load(){
    if(pending.current)return
    pending.current=true;const n=++generation.current
    setLoading(true);setError('')
    try{
      const value=await r2Request(client,'/usage')
      if(n===generation.current)setUsage(value)
    }catch(e){if(n===generation.current)setError(e.message)}
    finally{if(n===generation.current){pending.current=false;setLoading(false)}}
  }
  useEffect(()=>{
    setUsage(null);notified.current=false;load()
    const tick=()=>{if(document.visibilityState==='visible')load()}
    const timer=setInterval(tick,60_000)
    document.addEventListener('visibilitychange',tick)
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick);generation.current++;pending.current=false}
  },[client,userId])
  const state=storageUsageState(usage)
  useEffect(()=>{
    if(!state||state.legacy||!userId)return
    const key='syrian-app-store:storage-warning:'+userId
    if(!state.warn){
      notified.current=false
      try{localStorage.removeItem(key)}catch{/* storage unavailable */}
      return
    }
    if(permission!=='granted'||notified.current)return
    try{if(localStorage.getItem(key)==='1'){notified.current=true;return}}catch{/* in-memory deduplication */}
    try{
      new Notification('متجر تطبيقات سوريا — تنبيه التخزين',{body:'بلغ الاستخدام 9 GB أو أكثر. راجع مساحة الحساب وخطة التخزين. لن يتوقف الرفع عند هذه العتبة.',tag:'store-r2-usage'})
      notified.current=true
      try{localStorage.setItem(key,'1')}catch{/* in-memory deduplication */}
    }catch{/* some mobile browsers do not support page notifications; inline warning remains */}
  },[state?.warn,state?.legacy,permission,userId])
  async function enableNotifications(){
    if(typeof Notification==='undefined')return
    try{setPermission(await Notification.requestPermission())}catch{setPermission('unsupported')}
  }
  const gb=x=>(x/1e9).toFixed(2)
  return <section className="panel admin-panel admin-tab-panel" data-admin-section="overview">
    <div className="review-row"><b>استهلاك تخزين R2</b><button className="secondary" disabled={loading} onClick={load}>{loading?'جارٍ التحميل...':'تحديث المساحة'}</button></div>
    {state&&<><p>{gb(state.bytes)} GB · {usage.files} ملف أو حجز رفع · {state.legacy?'حد الخدمة الحالي':'عتبة التنبيه'} {gb(state.threshold)} GB</p><progress style={{width:'100%'}} max={Math.max(state.threshold,state.bytes)} value={state.bytes}/>{state.legacy?<p className="notice">خدمة التخزين القديمة ما زالت تطبق حدها السابق؛ يلزم نشر تحديث الخدمة لتفعيل التنبيه الجديد.</p>:state.warn&&<p className="notice" role="alert">بلغ الاستخدام {gb(STORAGE_WARNING_BYTES)} GB أو أكثر. راجع حصة حساب Cloudflare وحدود الفوترة قبل المزيد من الرفع. يستمر الرفع عند هذه العتبة.</p>}</>}
    {permission==='default'&&<button type="button" className="secondary" onClick={enableNotifications}>تفعيل تنبيهات التخزين في المتصفح</button>}
    {permission==='denied'&&<small>إشعارات المتصفح غير مسموحة؛ يبقى التنبيه ظاهراً في اللوحة.</small>}
    {permission==='unsupported'&&<small>تنبيه اللوحة متاح؛ إشعارات الصفحة غير مدعومة هنا.</small>}
    {error&&<p role="alert">{error}</p>}
    <small>العداد يشمل حجوزات الرفع في هذه الخدمة، وليس حصة Cloudflare للحساب بأكمله. يُحدّث كل دقيقة أثناء فتح لوحة الإدارة، ولا تُجرى ترقية تلقائية.</small>
  </section>
}
