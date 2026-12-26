import {ExternalLinkChecks} from './ExternalLinkChecks.jsx'
import {ApkMetadataPanel} from './ApkMetadataPanel.jsx'
import {apkMetadataFields,ensureApkMetadataSchema,formatApkSize} from '../features/apkMetadata.js'
import {useEffect,useRef,useState} from 'react'
import {safeExternalUrl,platformNames} from '../features/marketplaceHelpers.js'
import {boundedRequest} from '../features/requestTimeout.js'
import {uploadApk,isR2Path,MAX_APK_BYTES} from '../features/apkStorage.js'
import {publishHostedApk,cleanupRetiredApk} from '../features/apkPublication.js'
import {buildDownloadOptions} from '../features/downloadOptions.js'
export function AdminDownloadSources({client,appId,appStatus,userId,onReview,onChanged}){
  const [rows,setRows]=useState([]),[status,setStatus]=useState('loading'),[message,setMessage]=useState('')
  const [version,setVersion]=useState(''),[notes,setNotes]=useState(''),[url,setUrl]=useState(''),[file,setFile]=useState(null),[fileKey,setFileKey]=useState(0),[busy,setBusy]=useState(false)
  const [downloadConfig,setDownloadConfig]=useState(null)
  const [progress,setProgress]=useState(null)
  const [apkMetadata,setApkMetadata]=useState(null)
  const metadataPending=!!file&&(apkMetadata?.file!==file||apkMetadata.pending)
  const [label,setLabel]=useState(''),[editingLabel,setEditingLabel]=useState(null)
  const lock=useRef(false),generation=useRef(0)
  async function load(){
    const n=++generation.current;setStatus('loading')
    const result=await boundedRequest(signal=>client.from('app_download_sources').select('*').eq('app_id',appId).order('created_at',{ascending:false}).abortSignal(signal))
    if(n!==generation.current)return
    if(result.error){setStatus('error');return}
    setRows(result.data||[]);setStatus('ready')
    const config=await client.from('apps').select('primary_download_key,website_url,app_platforms(*)').eq('id',appId).maybeSingle()
    if(n===generation.current)setDownloadConfig(config.error?null:config.data)
  }
  useEffect(()=>{load();return()=>{generation.current++}},[appId,userId])
  async function add(e){
    e.preventDefault();if(lock.current||metadataPending)return
    if(!file&&!safeExternalUrl(url)){setMessage('اختر ملف APK أو أدخل رابط تنزيل صالحاً.');return}
    if(file&&url.trim()){setMessage('اختر ملفاً أو رابطاً واحداً.');return}
    if(file&&(!/\.apk$/i.test(file.name)||file.size<=4||file.size>MAX_APK_BYTES)){setMessage('اختر ملف APK صالحاً (حتى 200 ميغابايت).');return}
    lock.current=true;setBusy(true);setMessage('');setProgress(null)
    try{
      let source={source_type:'external_file',external_url:safeExternalUrl(url)}
      if(file){
        await ensureApkMetadataSchema(client)
        const path=await uploadApk(client,appId,file,{onProgress:setProgress})
        source={source_type:'hosted_file',storage_path:path,...apkMetadataFields(file,apkMetadata?.file===file?apkMetadata.data:null)}
      }
      const {data:inserted,error}=await client.from('app_download_sources').insert({app_id:appId,platform:'android',...source,label:label.trim()||null,version_name:version.trim()||(file&&apkMetadata?.file===file?apkMetadata.data?.versionName:null)||null,release_notes:notes.trim()||null,status:file?'pending':'published',published_at:file?null:new Date().toISOString(),created_by:userId}).select('*').single()
      if(error)throw error
      let cleanupPending=[]
      if(file)({cleanupPending}=await publishHostedApk(client,inserted))
      setMessage((appStatus==='draft'?'حُفظ مصدر التنزيل للمسودة دون فحص.':'تم نشر مصدر التنزيل دون فحص.')+(cleanupPending.length?' بقي حذف الملف السابق؛ يمكنك إعادة المحاولة من السجل.':''));setFile(null);setFileKey(k=>k+1);setUrl('');setLabel('');setVersion('');setNotes('')
      await load();onChanged()
    }catch(error){setMessage('تعذر إكمال إضافة المصدر؛ تحقق من القائمة قبل إعادة الرفع: '+(error.message||'خطأ غير معروف'));await load();onChanged()}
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
    if(lock.current||!downloadConfig||source.status==='published'||!source.storage_path)return
    if(!window.confirm('سيُحذف ملف APK نهائياً من التخزين. هل تريد المتابعة؟'))return
    lock.current=true;setBusy(true);setMessage('')
    try{
      let archived=source
      if(source.status!=='archived'){
        const {data,error}=await client.from('app_download_sources').update({status:'archived'}).eq('id',source.id).eq('status',source.status).select('*').maybeSingle()
        if(error||!data)throw Error(error?.message||'تغيرت حالة المصدر')
        archived=data
      }
      await cleanupRetiredApk(client,archived)
      setMessage('تم حذف الملف مع الاحتفاظ بسجل الإصدار.')
    }catch(error){setMessage('تعذر إكمال الحذف: '+error.message)}
    finally{await load();onChanged();lock.current=false;setBusy(false)}
  }
  async function savePrimary(key){
    if(lock.current||!downloadConfig)return
    lock.current=true;setBusy(true);setMessage('')
    try{
      const {data,error}=await client.from('apps').update({primary_download_key:key||null}).eq('id',appId).select('primary_download_key').single()
      if(error||!data)throw Error(error?.message||'تعذر حفظ المصدر الرئيسي')
      setDownloadConfig(old=>({...old,...data}));onChanged();setMessage('تم حفظ مصدر التنزيل الرئيسي.')
    }catch(error){setMessage(error.message)}finally{lock.current=false;setBusy(false)}
  }
  const choices=buildDownloadOptions({...downloadConfig,app_download_sources:rows}).flatMap(group=>group.options.map(option=>({...option,platform:group.platform})))
  return <section className="panel admin-panel"><h2>ملفات APK ومصادر التنزيل للتطبيق الحالي</h2><p>يمكن إضافة إصدار جديد دون إنشاء تطبيق آخر. تنشر الإدارة المصادر مباشرة دون فحص للملف أو التوقيع.</p>
    {downloadConfig?<label>زر التنزيل الرئيسي<select disabled={busy} value={choices.some(o=>o.key===downloadConfig.primary_download_key)?downloadConfig.primary_download_key:''} onChange={e=>savePrimary(e.target.value)}><option value="">تلقائي — المتجر الرسمي أولاً</option>{choices.map(o=><option key={o.key} value={o.key}>{platformNames[o.platform]} · {o.label}</option>)}</select></label>:status==='ready'&&<p className="notice">اختيار المصدر الرئيسي يتطلب ترحيل قاعدة بيانات الإصدار 2.0.</p>}
    {status==='ready'&&<ExternalLinkChecks client={client} config={downloadConfig} rows={rows}/>}
    {status==='loading'?<p role="status">جارٍ تحميل المصادر...</p>:status==='error'?<button className="secondary" onClick={load}>تعذر تحميل المصادر — إعادة المحاولة</button>:rows.length?rows.map(s=><div className="review-row" key={s.id}><div><strong>{s.label&&<>{s.label} · </>}{platformNames[s.platform]} · {s.version_name||'بدون إصدار'}</strong><small>{s.source_type==='hosted_file'?(isR2Path(s.storage_path)?'ملف APK · R2':'ملف APK · Supabase'):'رابط خارجي'} · {({pending:'قيد المراجعة',published:'منشور',rejected:'مرفوض',archived:'مؤرشف'})[s.status]||s.status}{s.storage_deleted_at?' · حُذف الملف وبقي سجل الإصدار':''}{s.apk_size_bytes?' · '+formatApkSize(s.apk_size_bytes):''}{s.apk_package_name&&<> · <bdi>{s.apk_package_name}</bdi></>}</small></div><div className="review-actions">{editingLabel?.id===s.id?<><label>اسم المصدر<input maxLength={120} disabled={busy} value={editingLabel.value} onChange={e=>setEditingLabel({id:s.id,value:e.target.value})}/></label><button type="button" disabled={busy} onClick={()=>saveLabel(s)}>حفظ الاسم</button><button type="button" disabled={busy} onClick={()=>setEditingLabel(null)}>إلغاء</button></>:<button type="button" disabled={busy} onClick={()=>setEditingLabel({id:s.id,value:s.label||''})}>تعديل اسم المصدر</button>}{['published','draft'].includes(appStatus)&&['pending','rejected'].includes(s.status)&&<button className="approve" disabled={busy||!downloadConfig} onClick={()=>review(s)}>اعتماد ونشر دون فحص</button>}{s.status==='published'&&<button className="reject" disabled={busy} onClick={()=>review(s,'rejected')}>إيقاف المصدر</button>}{s.source_type==='hosted_file'&&s.status!=='published'&&!s.storage_deleted_at&&<button className="reject" disabled={busy||!downloadConfig} onClick={()=>remove(s)}>حذف الملف نهائياً</button>}</div></div>):<p>لا توجد مصادر تنزيل مسجلة.</p>}
    {['published','draft'].includes(appStatus)&&<form className="form inline-form" onSubmit={add}><label>اسم مصدر التنزيل (اختياري)<input maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/></label><label>رقم الإصدار<input value={version} onChange={e=>setVersion(e.target.value)}/></label><label>رفع ملف APK<input key={fileKey} type="file" accept=".apk,application/vnd.android.package-archive" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>{file&&<ApkMetadataPanel file={file} mode="release" onResult={setApkMetadata} onApply={(data,selected)=>{if(selected.includes('versionName'))setVersion(data.versionName)}} busy={busy}/>}<label>أو رابط APK مباشر<input type="url" value={url} onChange={e=>setUrl(e.target.value)}/></label><label>ملاحظات الإصدار<textarea value={notes} onChange={e=>setNotes(e.target.value)}/></label><button className="primary" disabled={busy||!downloadConfig||metadataPending}>{busy?'جارٍ المعالجة...':(appStatus==='draft'?'حفظ المصدر دون فحص':'اعتماد ونشر دون فحص')}</button></form>}
    {busy&&progress!==null&&<div role="status">رفع APK: {progress}% <progress max={100} value={progress}/></div>}{message&&<p role="status" className="message">{message}</p>}
  </section>
}
