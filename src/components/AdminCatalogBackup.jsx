import {useRef,useState} from 'react'
import {Download,Upload} from 'lucide-react'
import {CATALOG_LIMIT,IMPORT_LIMIT,parseCatalogFile,catalogRpc} from '../features/adminCatalog.js'

const reasons={existing:'الاسم أو الرابط مستخدم، بما فيه المؤرشف',duplicate_batch:'مكرر في الدفعة',invalid:'بيانات غير صالحة'}
export function AdminCatalogBackup({client,onImported}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[apps,setApps]=useState([]),[fileName,setFileName]=useState(''),[page,setPage]=useState(0),[picked,setPicked]=useState([]),[preview,setPreview]=useState(null)
  const generation=useRef(0),running=useRef(false)
  const visible=apps.slice(page*IMPORT_LIMIT,(page+1)*IMPORT_LIMIT)
  const pickedApps=picked.map(i=>apps[i])
  function toggle(index){setPreview(null);setPicked(old=>old.includes(index)?old.filter(i=>i!==index):old.length<IMPORT_LIMIT?[...old,index]:old)}
  async function openFile(e){
    const file=e.target.files?.[0];e.target.value=''
    const id=++generation.current;setMessage('');setApps([]);setPicked([]);setPreview(null);setPage(0);setFileName('')
    if(!file)return
    try{if(file.size>CATALOG_LIMIT)throw Error('حجم الملف يتجاوز 10 MB.')
      const records=parseCatalogFile(await file.text());if(id!==generation.current)return
      setApps(records);setFileName(file.name)
    }catch(e){if(id===generation.current)setMessage(e.message)}
  }
  async function execute(kind){
    if(running.current)return
    if(kind==='apply'&&(!preview||preview.blocked||!confirm('إنشاء المسودات المحددة فقط؟ لن تُنشر ولن تُستبدل بيانات موجودة.')))return
    running.current=true;setBusy(true);setMessage('')
    try{
      if(kind==='export'){
        const data=await catalogRpc(client,'export')
        const blob=new Blob([JSON.stringify(data)],{type:'application/json'})
        if(blob.size>CATALOG_LIMIT)throw Error('الملف أكبر من حد الاستيراد. استخدم النسخة الاحتياطية الكاملة.')
        const url=URL.createObjectURL(blob)
        const anchor=document.createElement('a');anchor.href=url;anchor.download='syrian-app-store-catalog-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
        setMessage('تم تجهيز ملف الكتالوج للتنزيل. احتفظ به في مكان خاص.')
      }else{
        const result=await catalogRpc(client,'import',pickedApps,kind==='apply')
        if(kind==='preview'){setPreview(result);setMessage(result.blocked?'أزل التطبيقات المتعارضة من الاختيار ثم أعد المعاينة.':'المعاينة جاهزة، لم تُنشأ أي تطبيقات.')}
        else{setPreview(null);setPicked([]);setMessage('أُنشئت '+result.applied+' مسودة. راجعها في إدارة التطبيقات قبل النشر.'+(result.items.some(x=>x.missing_categories?.length)?' التصنيفات غير المتاحة لم تُستورد.':''));await onImported?.()}
      }
    }catch(e){if(kind==='apply')setPreview(null);setMessage(e.message)}
    finally{running.current=false;setBusy(false)}
  }
  return <div className="admin-catalog-backup form">
    <h2>بيانات ونسخ المتجر</h2>
    <div className="catalog-backup-block"><h3>تصدير الكتالوج</h3><p>يتضمن بيانات التطبيقات والتصنيفات والوسوم وإعدادات الرئيسية ومراجع التنزيل والصور. لا يحتوي ملفات APK أو الصور الفعلية أو حسابات المستخدمين أو مفاتيح الخدمة.</p><button type="button" className="primary" disabled={busy} onClick={()=>execute('export')}><Download size={18}/> تنزيل JSON</button><small>هذا الملف خاص بالإدارة، وليس نسخة استعادة كاملة.</small></div>
    <div className="catalog-backup-block"><h3>استيراد تطبيقات جديدة</h3><p>يُستورد الاسم والوصف ومعرّف الرابط والمنصات وروابطها والتصنيفات الموجودة فقط. تُنشأ مسودات جديدة دون نقل ملكية أو مصادر APK أو صور أو تغيير بيانات حالية. راجع الروابط وأضف الصور والمصادر من المحرر.</p><label className="secondary catalog-file-picker"><Upload size={18}/> اختيار ملف كتالوج<input type="file" accept=".json,application/json" disabled={busy} onChange={openFile}/></label>
      {fileName&&<><p>{fileName} · {apps.length} تطبيق · {picked.length} محدد (حتى {IMPORT_LIMIT})</p>{apps.length>0&&<>
        <div className="admin-notice-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>{setPreview(null);setPicked(visible.map((_,i)=>page*IMPORT_LIMIT+i))}}>تحديد الصفحة</button><button type="button" className="secondary" disabled={busy||!picked.length} onClick={()=>{setPicked([]);setPreview(null)}}>إلغاء التحديد</button></div>
        <div className="catalog-import-list">{visible.map((a,i)=>{const index=page*IMPORT_LIMIT+i;return <label key={index}><input type="checkbox" checked={picked.includes(index)} disabled={busy||!picked.includes(index)&&picked.length>=IMPORT_LIMIT} onChange={()=>toggle(index)}/><span><b>{a.name}</b><small dir="ltr">{a.slug}</small></span></label>})}</div>
        <div className="admin-notice-actions"><button type="button" className="secondary" disabled={busy||page===0} onClick={()=>setPage(x=>x-1)}>السابق</button><small>{page+1} / {Math.ceil(apps.length/IMPORT_LIMIT)}</small><button type="button" className="secondary" disabled={busy||(page+1)*IMPORT_LIMIT>=apps.length} onClick={()=>setPage(x=>x+1)}>التالي</button></div>
        <button type="button" className="secondary" disabled={busy||!picked.length} onClick={()=>execute('preview')}>معاينة الاستيراد</button>
      </>}</>}
      {preview&&<div className="catalog-preview"><b>{preview.items.length-preview.blocked} جاهز · {preview.blocked} متعارض</b>{preview.items.map((item,i)=><div className="review-row" key={i}><span>{item.name} <small>{item.reason?reasons[item.reason]||'غير صالح':'مسودة جديدة'}{item.missing_categories?.length?' · تصنيفات غير متاحة (لن تُستورد): '+item.missing_categories.join('، '):''}</small></span>{item.reason&&<button type="button" className="secondary" disabled={busy} onClick={()=>toggle(picked[i])}>إزالة من الاختيار</button>}</div>)}<button type="button" className="primary" disabled={busy||!!preview.blocked} onClick={()=>execute('apply')}>إنشاء المسودات المحددة</button></div>}
    </div>
    {message&&<p className="message" role="status">{message}</p>}
    <div className="catalog-backup-block"><h3>النسخة الاحتياطية الكاملة</h3><p>تحتاج نسخة خاصة لقاعدة البيانات وملفات التخزين وإعدادات الخدمة، ثم اختبار استعادة مستقل. لا يمكن استعادة ملف الكتالوج فوق الإنتاج.</p><a className="secondary" href="https://github.com/khaled3afan/syrian-app-store/blob/release/v2.0/docs/project-memory/BACKUP-RESTORE.md" target="_blank" rel="noreferrer">دليل النسخ والاستعادة</a></div>
  </div>
}
