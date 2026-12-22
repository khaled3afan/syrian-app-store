import {useEffect,useRef,useState} from 'react'
import {HostedApkReview} from './HostedApkReview.jsx'
import {safeExternalUrl,platformNames} from '../features/marketplaceHelpers.js'
import {boundedRequest} from '../features/requestTimeout.js'
export function AdminDownloadSources({client,appId,appStatus,userId,onReview,onDownload,onChanged}){
  const [rows,setRows]=useState([]),[status,setStatus]=useState('loading'),[message,setMessage]=useState('')
  const [version,setVersion]=useState(''),[notes,setNotes]=useState(''),[url,setUrl]=useState(''),[file,setFile]=useState(null),[fileKey,setFileKey]=useState(0),[busy,setBusy]=useState(false)
  const lock=useRef(false),generation=useRef(0)
  async function load(){
    const n=++generation.current;setStatus('loading')
    const result=await boundedRequest(signal=>client.from('app_download_sources').select('*').eq('app_id',appId).order('created_at',{ascending:false}).abortSignal(signal))
    if(n!==generation.current)return
    if(result.error){setStatus('error');return}
    setRows(result.data||[]);setStatus('ready')
  }
  useEffect(()=>{load();return()=>{generation.current++}},[appId,userId])
  async function add(e){
    e.preventDefault();if(lock.current)return
    if(!file&&!safeExternalUrl(url)){setMessage('اختر ملف APK أو أدخل رابط تنزيل صالحاً.');return}
    if(file&&url.trim()){setMessage('اختر ملفاً أو رابطاً واحداً.');return}
    if(file&&(!/\.apk$/i.test(file.name)||file.size<=4||file.size>200*1024*1024)){setMessage('اختر ملف APK صالحاً (حتى 200 ميغابايت، وفق حد الحاوية).');return}
    lock.current=true;setBusy(true);setMessage('')
    try{
      let source={source_type:'external_file',external_url:safeExternalUrl(url)}
      if(file){
        const path=userId+'/'+appId+'/'+Date.now()+'-'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_').replace(/\.apk$/i,'.apk')
        const {error}=await client.storage.from('app-files').upload(path,file,{upsert:false,contentType:'application/vnd.android.package-archive'})
        if(error)throw error
        source={source_type:'hosted_file',storage_path:path}
      }
      const {error}=await client.from('app_download_sources').insert({app_id:appId,platform:'android',...source,version_name:version.trim()||null,release_notes:notes.trim()||null,status:'pending',created_by:userId})
      if(error)throw error
      setMessage('تم إضافة المصدر إلى التطبيق الحالي. اعتمده بعد المراجعة.');setFile(null);setFileKey(k=>k+1);setUrl('');setVersion('');setNotes('')
      await load();onChanged()
    }catch(error){setMessage('تعذر إضافة المصدر: '+(error.message||'خطأ غير معروف'))}
    finally{lock.current=false;setBusy(false)}
  }
  async function review(source,verification,next='published'){
    if(lock.current)return false
    lock.current=true;setBusy(true)
    try{
      const ok=await onReview(source.id,next,verification,source)
      if(ok){await load();setMessage(next==='published'?'تم اعتماد مصدر التنزيل.':'تم رفض مصدر التنزيل.')}
      else setMessage('لم يتم اعتماد المصدر؛ راجع رسالة الإدارة.')
      return ok
    }finally{lock.current=false;setBusy(false)}
  }
  return <section className="panel admin-panel"><h2>ملفات APK ومصادر التنزيل للتطبيق الحالي</h2><p>يمكن إضافة إصدار جديد دون إنشاء تطبيق آخر. الملف المرفوع لا يظهر للزوار قبل اعتماده بعد الفحص.</p>
    {status==='loading'?<p role="status">جارٍ تحميل المصادر...</p>:status==='error'?<button className="secondary" onClick={load}>تعذر تحميل المصادر — إعادة المحاولة</button>:rows.length?rows.map(s=><div className="review-row" key={s.id}><div><strong>{platformNames[s.platform]} · {s.version_name||'بدون إصدار'}</strong><small>{s.source_type==='hosted_file'?'ملف APK مرفوع':'رابط خارجي'} · {({pending:'قيد المراجعة',published:'منشور',rejected:'مرفوض',archived:'مؤرشف'})[s.status]||s.status}</small></div><div className="review-actions">{appStatus==='published'&&['pending','rejected'].includes(s.status)&&(s.source_type==='hosted_file'?<HostedApkReview onDownload={()=>onDownload(s)} onReview={v=>review(s,v)}/>:<button className="approve" disabled={busy} onClick={()=>review(s,null)}>اعتماد الرابط</button>)}{s.status==='published'&&<button className="reject" disabled={busy} onClick={()=>review(s,null,'rejected')}>إيقاف المصدر</button>}</div></div>):<p>لا توجد مصادر تنزيل مسجلة.</p>}
    {appStatus==='published'&&<form className="form inline-form" onSubmit={add}><label>رقم الإصدار<input value={version} onChange={e=>setVersion(e.target.value)}/></label><label>رفع ملف APK<input key={fileKey} type="file" accept=".apk,application/vnd.android.package-archive" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><label>أو رابط APK مباشر<input type="url" value={url} onChange={e=>setUrl(e.target.value)}/></label><label>ملاحظات الإصدار<textarea value={notes} onChange={e=>setNotes(e.target.value)}/></label><button className="primary" disabled={busy}>{busy?'جارٍ المعالجة...':'إضافة مصدر للمراجعة'}</button></form>}
    {message&&<p role="status" className="message">{message}</p>}
  </section>
}
