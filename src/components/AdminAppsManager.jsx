import {useEffect,useRef,useState} from 'react'
import {Grid2X2,List,Search} from 'lucide-react'
import {AppIcon} from './AppIcon.jsx'
import {appCategoryIds,appStatusLabels,filterAdminApps,bulkEligibility,applyBulkApps,BULK_LIMIT} from '../features/adminApps.js'

export function AdminAppsManager({client,apps,categories,query,setQuery,status,setStatus,downloads,onEdit,onSources,onFeatured,onRestore,onArchive,onChanged,editorOpen,busy,onBusy,staffPermissions=null}){
  const [view,setView]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 750px)').matches?'cards':'table'),[category,setCategory]=useState('all'),[sort,setSort]=useState('recent')
  const [selected,setSelected]=useState({}),[action,setAction]=useState(''),[categoryId,setCategoryId]=useState(''),[message,setMessage]=useState('')
  const lock=useRef(false),master=useRef(null)
  const rows=filterAdminApps(apps,{query,status,category,sort})
  const chosen=rows.filter(a=>selected[a.id]===a.updated_at)
  const allSelected=rows.length>0&&chosen.length===rows.length
  const names=new Map(categories.map(c=>[c.id,c.name_ar]))
  const counts=new Map()
  for(const event of downloads)counts.set(event.app_id,(counts.get(event.app_id)||0)+1)
  const staff=staffPermissions!==null,canModerate=!staff||staffPermissions.includes('moderate_apps'),canCategorize=!staff||staffPermissions.includes('categories')
  const isCategory=action==='category_add'||action==='category_replace'
  const enabled=(isCategory?canCategorize:canModerate)&&bulkEligibility(chosen,action)&&(!isCategory||categories.some(c=>c.id===categoryId&&c.is_active))
  useEffect(()=>{setSelected({});setAction('');setCategoryId('')},[query,status,category])
  useEffect(()=>{if(master.current)master.current.indeterminate=chosen.length>0&&!allSelected},[chosen.length,allSelected])
  function toggle(app){
    setSelected(old=>{
      const next={...old}
      if(next[app.id]===app.updated_at)delete next[app.id]
      else if(chosen.length<BULK_LIMIT)next[app.id]=app.updated_at
      return next
    })
  }
  function selectAll(){
    setSelected(allSelected||chosen.length===Math.min(rows.length,BULK_LIMIT)?{}:Object.fromEntries(rows.slice(0,BULK_LIMIT).map(a=>[a.id,a.updated_at])))
  }
  async function execute(){
    if(lock.current||busy||editorOpen||!enabled)return
    const label={archive:'أرشفة التطبيقات (دون حذف الملفات)',publish:'نشر التطبيقات وروابطها الجاهزة (دون فحص APK)',category_add:'تغيير التصنيف الرئيسي مع إبقاء التصنيفات الأخرى',category_replace:'استبدال جميع التصنيفات بالتصنيف المختار'}[action]
    if(!window.confirm(label+' — '+chosen.length+' تطبيق. هل تريد المتابعة؟'))return
    lock.current=true;onBusy(true);setMessage('')
    try{
      const count=await applyBulkApps(client,chosen,action,isCategory?categoryId:null)
      setSelected({});setAction('');setCategoryId('');setMessage('تم تنفيذ العملية على '+count+' تطبيق.')
    }catch(error){setSelected({});setMessage(error.message)}
    finally{try{await onChanged()}finally{lock.current=false;onBusy(false)}}
  }
  const selection=app=><input type="checkbox" aria-label={'تحديد '+app.name} checked={selected[app.id]===app.updated_at} disabled={busy||editorOpen||!app.updated_at||(selected[app.id]!==app.updated_at&&chosen.length>=BULK_LIMIT)} onChange={()=>toggle(app)}/>
  const title=app=><div className="admin-catalog-app"><AppIcon key={app.icon_url||app.id} name={app.name} url={app.icon_url}/><div><strong>{app.name}</strong><small>{app.listing_source==='admin'?'إضافة إدارية':app.developer?.organization_name||app.developer?.full_name||app.original_developer_name||'رفع مطور'}</small></div></div>
  const categoryText=app=>appCategoryIds(app).map(id=>names.get(id)).filter(Boolean).join('، ')||'بلا تصنيف'
  const state=app=><span className={'admin-app-state state-'+app.status}>{appStatusLabels[app.status]||app.status}</span>
  const controls=app=>staff?(app.status==='published'?<a className="secondary" href={'#/app/'+app.slug}>عرض</a>:null):<div className="review-actions admin-catalog-actions">
    {app.status==='published'&&<a className="secondary" href={'#/app/'+app.slug}>عرض</a>}
    <button type="button" className="approve" disabled={busy} onClick={()=>onEdit(app)}>تعديل</button>
    <button type="button" className="secondary" disabled={busy} onClick={()=>onSources(app)}>المصادر</button>
    <details className="admin-app-more"><summary>خيارات</summary><div>
      <button type="button" className="secondary" disabled={busy} onClick={()=>onFeatured(app)}>{app.is_featured?'إلغاء التمييز':'تمييز'}</button>
      {app.status==='published'?<button type="button" className="reject" disabled={busy} onClick={()=>onArchive(app.id)}>أرشفة</button>:<button type="button" className="secondary" disabled={busy} onClick={()=>onRestore(app)}>{app.status==='archived'?'إعادة نشر':app.status==='draft'?'نشر المسودة':'إعادة للمراجعة'}</button>}
    </div></details>
  </div>
  return <div className="admin-catalog">
    <div className="admin-catalog-heading"><h2>إدارة التطبيقات <small>({apps.length})</small></h2><div className="admin-view-toggle" aria-label="طريقة العرض"><button type="button" aria-pressed={view==='table'} className={view==='table'?'active':''} onClick={()=>setView('table')}><List size={17}/> جدول</button><button type="button" aria-pressed={view==='cards'} className={view==='cards'?'active':''} onClick={()=>setView('cards')}><Grid2X2 size={17}/> بطاقات</button></div></div>
    <div className="admin-catalog-filters">
      <label className="admin-search"><Search size={17}/><input aria-label="بحث التطبيقات" placeholder="ابحث بالاسم أو المطور أو المعرّف" value={query} onChange={e=>setQuery(e.target.value)} disabled={busy}/></label>
      <label>الحالة<select value={status} onChange={e=>setStatus(e.target.value)} disabled={busy}><option value="all">كل الحالات</option>{Object.entries(appStatusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>التصنيف<select value={category} onChange={e=>setCategory(e.target.value)} disabled={busy}><option value="all">كل التصنيفات</option><option value="none">بلا تصنيف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_ar}</option>)}</select></label>
      <label>الترتيب<select value={sort} onChange={e=>setSort(e.target.value)} disabled={busy}><option value="recent">الأحدث</option><option value="name">الاسم</option></select></label>
    </div>
    <div className="admin-bulk-bar"><label><input ref={master} type="checkbox" checked={allSelected} disabled={busy||editorOpen||!rows.length} onChange={selectAll}/> تحديد {rows.length>BULK_LIMIT?'أول 50':'الكل'}</label><span>{chosen.length} محدد من {rows.length}</span>
      {chosen.length>0&&<><select aria-label="العملية الجماعية" value={action} disabled={busy} onChange={e=>setAction(e.target.value)}><option value="">اختر العملية</option>{canModerate&&<><option value="publish" disabled={!bulkEligibility(chosen,'publish')}>نشر</option><option value="archive" disabled={!bulkEligibility(chosen,'archive')}>أرشفة</option></>}{canCategorize&&<><option value="category_add">تغيير الرئيسي وإبقاء البقية</option><option value="category_replace">استبدال التصنيفات</option></>}</select>
      {isCategory&&<select aria-label="التصنيف الجديد" value={categoryId} onChange={e=>setCategoryId(e.target.value)} disabled={busy}><option value="">اختر التصنيف</option>{categories.filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name_ar}</option>)}</select>}
      <button type="button" className="primary" disabled={busy||editorOpen||!enabled} onClick={execute}>{busy?'جارٍ التنفيذ...':'تنفيذ'}</button><button type="button" className="secondary" disabled={busy} onClick={()=>setSelected({})}>إلغاء التحديد</button></>}
    </div>
    {editorOpen&&<small>أغلق محرر التطبيق ومصادره قبل تنفيذ العمليات الجماعية.</small>}
    {chosen.length>0&&chosen.some(a=>a.status==='draft')&&<small>نشر المسودات من محرر كل تطبيق، وليس من العمليات الجماعية.</small>}
    {message&&<p className="message" role="status">{message}</p>}
    {!rows.length?<p className="empty">لا توجد تطبيقات مطابقة.</p>:view==='table'?<div className="admin-table-scroll"><table className="admin-catalog-table"><thead><tr><th scope="col">تحديد</th><th scope="col">التطبيق</th><th scope="col">الحالة</th><th scope="col">التصنيفات</th>{!staff&&<th scope="col">التنزيلات</th>}<th scope="col">الإدارة</th></tr></thead><tbody>{rows.map(app=><tr key={app.id} className={selected[app.id]===app.updated_at?'selected':''}><td>{selection(app)}</td><td>{title(app)}{app.is_featured&&<small>مميز</small>}</td><td>{state(app)}</td><td>{categoryText(app)}</td>{!staff&&<td>{counts.get(app.id)||0}</td>}<td>{controls(app)}</td></tr>)}</tbody></table></div>:<div className="admin-catalog-cards">{rows.map(app=><article key={app.id} className={selected[app.id]===app.updated_at?'selected':''}><div className="admin-catalog-card-heading">{selection(app)}{title(app)}{state(app)}</div><small>{categoryText(app)} {!staff&&<>· {counts.get(app.id)||0} تنزيل مسجل</>} {app.is_featured?'· مميز':''}</small>{controls(app)}</article>)}</div>}
  </div>
}
