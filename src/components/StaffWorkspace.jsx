import {useEffect,useRef,useState} from 'react'
import {STAFF_PERMISSIONS,permissionList,confirmedRpc} from '../features/staffAccess.js'
import {AdminAppsManager} from './AdminAppsManager.jsx'
import {reportReasons} from '../features/marketplaceHelpers.js'

export function StaffAccessEditor({client,users}){
  const [rows,setRows]=useState([]),[target,setTarget]=useState(''),[draft,setDraft]=useState([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const lock=useRef(false)
  async function load(){const {data,error}=await client.from('store_staff').select('user_id,permissions');if(error)setMessage('تعذر تحميل صلاحيات الموظفين؛ تحقق من ترحيل الإصدار.');else setRows(data||[])}
  useEffect(()=>{load()},[client])
  async function save(){
    if(lock.current||!target)return
    if(!window.confirm(draft.length?'حفظ صلاحيات الموظف المحددة؟':'إلغاء جميع صلاحيات الموظف؟'))return
    lock.current=true;setBusy(true);setMessage('')
    try{await confirmedRpc(client,'set_store_staff',{p_user_id:target,p_permissions:draft});await load();setMessage('تم حفظ الصلاحيات.')}
    catch(e){setMessage('تعذر الحفظ: '+e.message)}finally{lock.current=false;setBusy(false)}
  }
  return <div className="form"><h2>صلاحيات الموظفين</h2><p>اختر حساباً مسجلاً؛ لا تمنحه صلاحيات المدير أو التخزين.</p><label>الحساب<select value={target} disabled={busy} onChange={e=>{setTarget(e.target.value);setDraft(permissionList(rows.find(r=>r.user_id===e.target.value)?.permissions));setMessage('')}}><option value="">اختر موظفاً</option>{users.filter(u=>u.role==='user').map(u=><option key={u.id} value={u.id}>{u.full_name||u.id} {rows.some(r=>r.user_id===u.id)?' — موظف':''}</option>)}</select></label>
  {target&&<>{Object.entries(STAFF_PERMISSIONS).map(([key,label])=><label className="platform-check" key={key}><input type="checkbox" checked={draft.includes(key)} disabled={busy} onChange={e=>setDraft(old=>e.target.checked?[...old,key]:old.filter(v=>v!==key))}/>{label}</label>)}<button type="button" className="primary" disabled={busy} onClick={save}>{busy?'جارٍ الحفظ...':'حفظ الصلاحيات'}</button></>}
  {message&&<p role="status">{message}</p>}</div>
}

export function DeveloperTrustEditor({client,developer,onChanged}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const lock=useRef(false)
  if(developer.status!=='approved')return null
  async function save(verified,trusted){
    if(lock.current)return
    if(!window.confirm(trusted?'السماح للمطور الموثق بنشر تطبيقاته وروابطها وملفاتها مباشرة؟':'تغيير حالة توثيق أو ثقة المطور؟'))return
    lock.current=true;setBusy(true);setMessage('')
    try{await confirmedRpc(client,'set_developer_trust',{p_id:developer.id,p_verified:verified,p_trusted:trusted},developer.id);await onChanged()}
    catch(e){setMessage('تعذر حفظ الحالة: '+e.message)}finally{setBusy(false);lock.current=false}
  }
  return <div className="review-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>save(!developer.is_verified,false)}>{developer.is_verified?'إلغاء التوثيق':'توثيق المطور'}</button>{developer.is_verified&&<button type="button" className="secondary" disabled={busy} onClick={()=>save(true,!developer.is_trusted)}>{developer.is_trusted?'إلغاء النشر المباشر':'السماح بالنشر المباشر'}</button>}{developer.is_trusted&&<small>ناشر موثوق</small>}{message&&<small role="status">{message}</small>}</div>
}
const entityLabels={apps:'التطبيقات',app_download_sources:'مصادر التنزيل',app_versions:'الإصدارات',app_platforms:'المنصات',app_screenshots:'اللقطات',app_categories:'تصنيفات التطبيقات',app_tags:'وسوم التطبيقات',categories:'التصنيفات',tags:'الوسوم',developers:'المطورون',store_staff:'صلاحيات الموظفين',app_reports:'البلاغات',app_change_requests:'طلبات التعديل',app_transfer_requests:'طلبات النقل',store_home_settings:'الرئيسية',promoted_apps:'الترويج'}
export function AdminActivity({client,users,apps}){
  const [rows,setRows]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  async function load(){setBusy(true);setError('');try{const {data,error}=await client.from('admin_activity').select('*').order('id',{ascending:false}).limit(100);if(error)throw error;setRows(data||[])}catch{setError('تعذر تحميل السجل؛ تحقق من ترحيل الإصدار.')}finally{setBusy(false)}}
  useEffect(()=>{load()},[client])
  return <><h2>سجل النشاط</h2><p>آخر 100 عملية مسجلة منذ تفعيل السجل، دون تخزين محتوى الحقول الخاصة.</p><button type="button" className="secondary" disabled={busy} onClick={load}>تحديث السجل</button>{error&&<p role="status">{error}</p>}{rows.map(r=><div className="review-row" key={r.id}><div><strong>{({INSERT:'إضافة',UPDATE:'تعديل',DELETE:'حذف'})[r.action]} · {entityLabels[r.entity]||r.entity}</strong><small>{apps.find(a=>a.id===r.app_id)?.name||r.entity_id||''}</small><small>{users.find(u=>u.id===r.actor_id)?.full_name||r.actor_id||'النظام'} · {new Date(r.created_at).toLocaleString('ar')}</small>{r.previous_status!==r.next_status&&<small>{r.previous_status||'—'} ← {r.next_status||'—'}</small>}<small dir="ltr">{r.changed_fields?.join(', ')}</small></div></div>)}{!busy&&!error&&!rows.length&&<p>لا توجد عمليات مسجلة بعد.</p>}</>
}

export function StaffWorkspace({client,userId}){
  const [permissions,setPermissions]=useState([]),[catalog,setCatalog]=useState({apps:[],categories:[]}),[reports,setReports]=useState([]),[loading,setLoading]=useState(true),[message,setMessage]=useState(''),[query,setQuery]=useState(''),[status,setStatus]=useState('all'),[busy,setBusy]=useState(false)
  const generation=useRef(0),lock=useRef(false)
  async function load(){
    const current=++generation.current
    setLoading(true);setMessage('')
    try{
      const {data,error}=await client.from('store_staff').select('permissions').eq('user_id',userId).maybeSingle()
      if(error)throw error
      const rights=permissionList(data?.permissions)
      const [nextCatalog,nextReports]=await Promise.all([
        rights.some(p=>p==='categories'||p==='moderate_apps')?confirmedRpc(client,'staff_catalog',{}):{apps:[],categories:[]},
        rights.includes('reports')?confirmedRpc(client,'staff_reports',{}):[]
      ])
      if(current!==generation.current)return
      setPermissions(rights);setCatalog(nextCatalog);setReports(nextReports)
    }catch{if(current===generation.current){setPermissions([]);setCatalog({apps:[],categories:[]});setReports([]);setMessage('تعذر التحقق من الصلاحيات أو تم إلغاؤها.')}}
    finally{if(current===generation.current)setLoading(false)}
  }
  useEffect(()=>{load();return()=>{generation.current++}},[client,userId])
  async function report(row,next){
    if(lock.current)return
    lock.current=true;setBusy(true)
    try{await confirmedRpc(client,'staff_report_status',{p_id:row.id,p_expected:row.status,p_status:next},row.id);await load()}
    catch(e){await load();setMessage('تعذر تحديث البلاغ: '+e.message)}finally{lock.current=false;setBusy(false)}
  }
  return <main className="inner"><div className="page-title"><h1>لوحة الموظف</h1><p>المهام المتاحة حسب صلاحيات المدير.</p></div><button type="button" className="secondary" disabled={busy||loading} onClick={load}>تحديث الصلاحيات والبيانات</button>{message&&<p role="status">{message}</p>}{loading?<p>جارٍ التحقق...</p>:!permissions.length?<p className="panel">لا توجد صلاحيات موظف لهذا الحساب.</p>:<>
  {permissions.some(p=>p==='categories'||p==='moderate_apps')&&<section className="panel admin-panel"><AdminAppsManager client={client} apps={catalog.apps} categories={catalog.categories} query={query} setQuery={setQuery} status={status} setStatus={setStatus} downloads={[]} staffPermissions={permissions} editorOpen={false} busy={busy} onBusy={setBusy} onChanged={load}/></section>}
  {permissions.includes('reports')&&<section className="panel admin-panel"><h2>البلاغات المفتوحة</h2>{reports.map(r=><div className="review-row" key={r.id}><div><strong>{r.app_name}</strong><small>{reportReasons[r.reason]||r.reason} · {r.details||'دون تفاصيل'}</small></div><div className="review-actions">{r.status==='open'&&<button type="button" disabled={busy} onClick={()=>report(r,'reviewing')}>قيد المتابعة</button>}<button type="button" disabled={busy} onClick={()=>report(r,'resolved')}>تم الحل</button><button type="button" disabled={busy} onClick={()=>report(r,'dismissed')}>إغلاق</button></div></div>)}{!reports.length&&<p>لا توجد بلاغات مفتوحة.</p>}</section>}
  </>}</main>
}
