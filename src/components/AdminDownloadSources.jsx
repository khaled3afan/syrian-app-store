import {useEffect,useRef,useState} from 'react'
import {safeExternalUrl,platformNames} from '../features/marketplaceHelpers.js'
import {boundedRequest} from '../features/requestTimeout.js'
import {uploadApk,isR2Path,r2Request,MAX_APK_BYTES} from '../features/apkStorage.js'
export function AdminDownloadSources({client,appId,appStatus,userId,onReview,onChanged}){
  const [rows,setRows]=useState([]),[status,setStatus]=useState('loading'),[message,setMessage]=useState('')
  const [version,setVersion]=useState(''),[notes,setNotes]=useState(''),[url,setUrl]=useState(''),[file,setFile]=useState(null),[fileKey,setFileKey]=useState(0),[busy,setBusy]=useState(false)
  const [progress,setProgress]=useState(null)
  const [label,setLabel]=useState(''),[editingLabel,setEditingLabel]=useState(null)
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
    if(file&&(!/\.apk$/i.test(file.name)||file.size<=4||file.size>MAX_APK_BYTES)){setMessage('اختر ملف APK صالحاً (حتى 200 ميغابايت).');return}
    lock.current=true;setBusy(true);setMessage('');setProgress(null)
    try{
      let source={source_type:'external_file',external_url:safeExternalUrl(url)}
      if(file){
        const path=await uploadApk(client,appId,file,{onProgress:setProgress})
        source={source_type:'hosted_file',storage_path:path}
      }
      const {error}=await client.from('app_download_sources').insert({app_id:appId,platform:'android',...source,label:label.trim()||null,version_name:version.trim()||null,release_notes:notes.trim()||null,status:'published',published_at:new Date().toISOString(),created_by:userId})
      if(error)throw error
      setMessage(appStatus==='draft'?'حُفظ مصدر التنزيل للمسودة دون فحص.':'تم نشر مصدر التنزيل دون فحص.');setFile(null);setFileKey(k=>k+1);setUrl('');setLabel('');setVersion('');setNotes('')
      await load();onChanged()
    }catch(error){setMessage('تعذر إضافة المصدر: '+(error.message||'خطأ غير معروف'))}
    finally{lock.current=false;setBusy(false);setProgress(null)}
  }
  async function saveLabel(source){
    if(lock.current||editingLabel?.id!==source.id)return
    lock.current=true;setBusy(true);setMessage('')
    try{
      const {data,error}=await client.from('app_download_sources').update({label:editingLabel.value.trim()||null}).eq('id',source.id).eq('app_id',appId).select('id').maybeSingle()
      if(error||!data)throw Error(error?.message||'تعذر حفظ الاسم')
      setEditingLabel(null);await load();onChanged();setMessage('تم حفظ اسم المصدر.')
    }catch(error){setMessage('تعذر تعديل الاسم: '+error.message)}
    finally{lock.current=false;setBusy(false)}
  }
  async function review(source,next='published'){
    if(lock.current)return false
    lock.current=true;setBusy(true)
    try{
      const ok=await onReview(source.id,next,source)
      if(ok){await load();setMessage(next==='published'?'تم اعتماد مصدر التنزيل دون فحص.':'تم رفض مصدر التنزيل.')}
      else setMessage('لم يتم اعتماد المصدر؛ راجع رسالة الإدارة.')
      return ok
    }finally{lock.current=false;setBusy(false)}
  }
  async function remove(source){
    if(lock.current||source.status==='published'||!source.storage_path)return
    if(!window.confirm('سيُحذف ملف APK نهائياً من التخزين. هل تريد المتابعة؟'))return
    lock.current=true;setBusy(true);setMessage('')
    try{
      const {data,error}=await client.from('app_download_sources').update({status:'archived',published_at:null}).eq('id',source.id).eq('status',source.status).select('id').maybeSingle()
      if(error||!data)throw Error(error?.message||'تغيرت حالة المصدر')
      if(isR2Path(source.storage_path)){
        await r2Request(client,'/delete?path='+encodeURIComponent(source.storage_path),{method:'DELETE'})
      }else{
        const result=await client.storage.from('app-files').remove([source.storage_path])
        if(result.error)throw result.error
        // Storage RLS can silently filter deletion. Verify absence using the admin's list permission.
        const parts=source.storage_path.split('/'), name=parts.pop()
        const check=await client.storage.from('app-files').list(parts.join('/'),{search:name,limit:100})
        if(check.error||!check.data||check.data.some(o=>o.name===name))throw Error('تعذر تأكيد حذف الملف من Supabase')
      }
      const removed=await client.from('app_download_sources').delete().eq('id',source.id).eq('status','archived').select('id').maybeSingle()
      if(removed.error||!removed.data)throw Error('حذف الملف، لكن بقي سجل المصدر مؤرشفاً')
      setMessage('تم حذف الملف ومصدر التنزيل.')
    }catch(error){setMessage('تعذر إكمال الحذف: '+error.message)}
    finally{await load();onChanged();lock.current=false;setBusy(false)}
  }
  return <section className="panel admin-panel"><h2>ملفات APK ومصادر التنزيل للتطبيق الحالي</h2><p>يمكن إضافة إصدار جديد دون إنشاء تطبيق آخر. تنشر الإدارة المصادر مباشرة دون فحص للملف أو التوقيع.</p>
    {status==='loading'?<p role="status">جارٍ تحميل المصادر...</p>:status==='error'?<button className="secondary" onClick={load}>تعذر تحميل المصادر — إعادة المحاولة</button>:rows.length?rows.map(s=><div className="review-row" key={s.id}><div><strong>{s.label&&<>{s.label} · </>}{platformNames[s.platform]} · {s.version_name||'بدون إصدار'}</strong><small>{s.source_type==='hosted_file'?(isR2Path(s.storage_path)?'ملف APK · R2':'ملف APK · Supabase'):'رابط خارجي'} · {({pending:'قيد المراجعة',published:'منشور',rejected:'مرفوض',archived:'مؤرشف'})[s.status]||s.status}</small></div><div className="review-actions">{editingLabel?.id===s.id?<><label>اسم المصدر<input maxLength={120} disabled={busy} value={editingLabel.value} onChange={e=>setEditingLabel({id:s.id,value:e.target.value})}/></label><button type="button" disabled={busy} onClick={()=>saveLabel(s)}>حفظ الاسم</button><button type="button" disabled={busy} onClick={()=>setEditingLabel(null)}>إلغاء</button></>:<button type="button" disabled={busy} onClick={()=>setEditingLabel({id:s.id,value:s.label||''})}>تعديل اسم المصدر</button>}{appStatus==='published'&&['pending','rejected'].includes(s.status)&&<button className="approve" disabled={busy} onClick={()=>review(s)}>اعتماد ونشر دون فحص</button>}{s.status==='published'&&<button className="reject" disabled={busy} onClick={()=>review(s,'rejected')}>إيقاف المصدر</button>}{s.source_type==='hosted_file'&&s.status!=='published'&&<button className="reject" disabled={busy} onClick={()=>remove(s)}>حذف الملف نهائياً</button>}</div></div>):<p>لا توجد مصادر تنزيل مسجلة.</p>}
    {['published','draft'].includes(appStatus)&&<form className="form inline-form" onSubmit={add}><label>اسم مصدر التنزيل (اختياري)<input maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/></label><label>رقم الإصدار<input value={version} onChange={e=>setVersion(e.target.value)}/></label><label>رفع ملف APK<input key={fileKey} type="file" accept=".apk,application/vnd.android.package-archive" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><label>أو رابط APK مباشر<input type="url" value={url} onChange={e=>setUrl(e.target.value)}/></label><label>ملاحظات الإصدار<textarea value={notes} onChange={e=>setNotes(e.target.value)}/></label><button className="primary" disabled={busy}>{busy?'جارٍ المعالجة...':(appStatus==='draft'?'حفظ المصدر دون فحص':'اعتماد ونشر دون فحص')}</button></form>}
    {busy&&progress!==null&&<div role="status">رفع APK: {progress}% <progress max={100} value={progress}/></div>}{message&&<p role="status" className="message">{message}</p>}
  </section>
}
