import {useEffect,useMemo,useRef,useState} from 'react'
import {ArrowUp,ArrowDown,Plus,Trash2,GripVertical} from 'lucide-react'
import {HomePage} from '../pages/HomePage.jsx'
import {appPlatforms} from '../features/catalog.js'
import {platformMatches} from '../features/devicePlatform.js'
import {reorderSections,categoryLabel} from '../features/categoryHierarchy.js'
import {buildHomeLayout,SECTION_LABELS,THEMES,normalizeHomeSettings,HOME_LAYOUTS,HOME_DEFAULT_LAYOUTS,HOME_SOURCES,MAX_CUSTOM_SECTIONS} from '../features/homeLayout.js'
const THEME_LABELS={sage:'أخضر',sand:'رملي',lilac:'بنفسجي',blue:'أزرق',rose:'وردي'}
function AppPicker({apps,selected,onChange}){
  const [query,setQuery]=useState('')
  const shown=apps.filter(a=>a.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  return <div className="home-app-picker"><label>البحث عن تطبيق<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="اسم التطبيق"/></label><small>{selected.length} تطبيق محدد (حتى 50)</small><div className="home-app-picker-list">{shown.map(a=><label key={a.id}><input type="checkbox" checked={selected.includes(a.id)} disabled={!selected.includes(a.id)&&selected.length>=50} onChange={e=>onChange(e.target.checked?[...selected,a.id]:selected.filter(id=>id!==a.id))}/>{a.name}</label>)}{!shown.length&&<p>لا توجد تطبيقات مطابقة.</p>}</div></div>
}
function LayoutSelect({value,onChange}){
  return <div><label>طريقة العرض<select value={value} onChange={e=>onChange(e.target.value)}>{Object.entries(HOME_LAYOUTS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><div className={'home-layout-preview preview-'+value} aria-hidden="true">{[0,1,2,3].map(i=><span key={i}><i/><b/></span>)}</div></div>
}
export function HomeSettingsEditor({settings,available,apps,categories,rankings={},onSave}){
  const [draft,setDraft]=useState(()=>normalizeHomeSettings(settings))
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const addedSection=useRef(null)
  const dragRef=useRef(null)
  const [dropKey,setDropKey]=useState(null)
  const [previewOpen,setPreviewOpen]=useState(false)
  const [previewPlatform,setPreviewPlatform]=useState('all')
  const [baseline,setBaseline]=useState(()=>normalizeHomeSettings(settings))
  const dirty=JSON.stringify(draft)!==JSON.stringify(baseline)
  const publishedKey=JSON.stringify(normalizeHomeSettings(settings))
  const previewApps=useMemo(()=>apps.filter(a=>platformMatches(appPlatforms(a),previewPlatform,'all')),[apps,previewPlatform])
  const previewLayout=buildHomeLayout(previewApps,categories,{...rankings,settings:draft})
  function dragTarget(e){
    return document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-section-key]')?.dataset.sectionKey||null
  }
  function clearDrag(){dragRef.current=null;setDropKey(null)}
  function beginDrag(e,key){
    if(e.button!==0||saving)return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current={key,pointer:e.pointerId}
    setDropKey(key)
  }
  function dragMove(e){
    if(dragRef.current?.pointer!==e.pointerId)return
    setDropKey(dragTarget(e))
    if(e.clientY<70)window.scrollBy(0,-18)
    else if(e.clientY>window.innerHeight-70)window.scrollBy(0,18)
  }
  function endDrag(e){
    if(dragRef.current?.pointer!==e.pointerId)return
    const from=dragRef.current.key,to=dragTarget(e)
    clearDrag()
    if(to)setDraft(d=>({...d,sections:reorderSections(d.sections,from,to)}))
  }
  useEffect(()=>{if(addedSection.current){const el=document.getElementById(addedSection.current);el?.scrollIntoView({block:'start',behavior:'smooth'});el?.querySelector('input[type=text],input:not([type])')?.focus({preventScroll:true});addedSection.current=null}},[draft.sections])
  useEffect(()=>{const next=JSON.parse(publishedKey);setDraft(old=>JSON.stringify(old)===JSON.stringify(baseline)?next:old);setBaseline(next)},[publishedKey])
  useEffect(()=>{if(!dirty)return;const guard=e=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard)},[dirty])
  const changeSection=(index,patch)=>setDraft(d=>({...d,sections:d.sections.map((s,i)=>i===index?{...s,...patch}:s)}))
  const move=(index,delta)=>setDraft(d=>{const sections=[...d.sections];const target=index+delta;if(target<0||target>=sections.length)return d;[sections[index],sections[target]]=[sections[target],sections[index]];return {...d,sections}})
  const update=(index,patch)=>setDraft(d=>({...d,collections:d.collections.map((c,i)=>i===index?{...c,...patch}:c)}))
  const add=()=>setDraft(d=>({...d,collections:[...d.collections,{id:crypto.randomUUID(),title:'',slug:categories[0]?.slug||'',theme:'sage',appIds:[]}]}))
  const addSection=()=>{const key='custom-'+crypto.randomUUID();addedSection.current=key;setDraft(d=>({...d,sections:[...d.sections,{key,visible:true,title:'',description:'',source:'manual',slug:'',appIds:[],layout:'grid',limit:6}]}))}
  const save=async e=>{e.preventDefault();if(saving)return;
    if(draft.sections.some(s=>s.key.startsWith('custom-')&&(!s.title.trim()||(s.source==='category'&&!s.slug)))){setMessage('أكمل عنوان القسم والتصنيف المحدد قبل الحفظ.');return}
    const config=normalizeHomeSettings(draft)
    if(new TextEncoder().encode(JSON.stringify(config)).length>28000){setMessage('حجم الإعدادات كبير. قلّل عدد التطبيقات المختارة أو الأقسام.');return}
    setSaving(true);setMessage('');try{await onSave(config);setBaseline(config);setDraft(config);setMessage('تم نشر إعدادات الرئيسية لجميع الزوار.')}catch{setMessage('تعذر حفظ الإعدادات. أعد المحاولة.')}finally{setSaving(false)}}
  return <form className="home-settings-editor form" onSubmit={save}>
    <h2>تخصيص الصفحة الرئيسية</h2>
    {!available?<p className="notice" role="status">إعدادات الرئيسية المشتركة غير متاحة حالياً. أعد تحميل الصفحة.</p>:<>
      <p>رتّب الأقسام بالسحب أو الأسهم. لن تظهر التغييرات للزوار قبل الحفظ.</p>
      <div className="home-preview-toolbar"><button type="button" className="secondary" onClick={()=>setPreviewOpen(x=>!x)} aria-expanded={previewOpen}>{previewOpen?'إخفاء المعاينة':'معاينة مباشرة للمسودة'}</button>{dirty&&<span role="status">تغييرات غير محفوظة</span>}{previewOpen&&<label>منصة المعاينة<select value={previewPlatform} onChange={e=>setPreviewPlatform(e.target.value)}><option value="all">الجميع</option><option value="android">Android</option><option value="ios">iOS</option><option value="web">ويب</option></select></label>}</div>
      <div className={"home-editor-workspace"+(previewOpen?" with-preview":"")}>
      {previewOpen&&<div className="home-editor-preview"><div inert><HomePage preview homeLayout={previewLayout} apps={previewApps} categoriesView={categories} platform={previewPlatform} device="all" onPlatformChange={()=>{}} searchBox={<input aria-label="بحث" placeholder="ابحث عن تطبيق…"/>}/></div></div>}
      <fieldset className="home-editor-fields" disabled={saving}>
      <button type="button" className="secondary home-add-section" disabled={draft.sections.filter(s=>s.key.startsWith('custom-')).length>=MAX_CUSTOM_SECTIONS} onClick={addSection}><Plus size={18}/> إضافة قسم جديد</button>
      <div className="home-editor-sections">{draft.sections.map((s,i)=>{
        const custom=s.key.startsWith('custom-'), title=custom?s.title||'قسم جديد':SECTION_LABELS[s.key]
        return <div className={"home-editor-section"+(dropKey===s.key?" drop-target":"")} key={s.key} id={s.key} data-section-key={s.key}>
          <div className="home-editor-row"><button type="button" className="secondary home-drag-handle" aria-label={'اسحب '+title} title="اسحب لإعادة الترتيب، أو استخدم الأسهم" onPointerDown={e=>beginDrag(e,s.key)} onPointerMove={dragMove} onPointerUp={endDrag} onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}><GripVertical size={18}/></button><label><input type="checkbox" checked={s.visible} onChange={e=>changeSection(i,{visible:e.target.checked})}/>{title}</label><button type="button" className="secondary" disabled={i===0} aria-label={'رفع '+title} onClick={()=>move(i,-1)}><ArrowUp size={18}/></button><button type="button" className="secondary" disabled={i===draft.sections.length-1} aria-label={'خفض '+title} onClick={()=>move(i,1)}><ArrowDown size={18}/></button>{custom&&<button type="button" className="reject" aria-label={'إزالة '+title} onClick={()=>setDraft(d=>({...d,sections:d.sections.filter(x=>x.key!==s.key)}))}><Trash2 size={18}/></button>}</div>
          {custom?<div className="home-section-fields">
            <label>عنوان القسم<input type="text" required maxLength={100} value={s.title} onChange={e=>changeSection(i,{title:e.target.value})} placeholder="مثلاً: تطبيقات للطلاب"/></label>
            <label>الوصف (اختياري)<input maxLength={160} value={s.description} onChange={e=>changeSection(i,{description:e.target.value})}/></label>
            <div className="form-row"><label>محتوى القسم<select value={s.source} onChange={e=>changeSection(i,{source:e.target.value,slug:e.target.value==='category'?(categories[0]?.slug||''):'',appIds:[]})}>{Object.entries(HOME_SOURCES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>عدد العناصر في الرئيسية<select value={s.limit} onChange={e=>changeSection(i,{limit:Number(e.target.value)})}>{[4,6,8,12].map(n=><option key={n} value={n}>{n}</option>)}</select></label></div>
            {s.source==='category'&&<label>التصنيف<select required value={s.slug} onChange={e=>changeSection(i,{slug:e.target.value})}><option value="">اختر تصنيفاً</option>{categories.map(c=><option key={c.slug} value={c.slug}>{categoryLabel(c,categories)}</option>)}</select></label>}
            {s.source==='manual'&&<AppPicker apps={apps} selected={s.appIds} onChange={appIds=>changeSection(i,{appIds})}/>}
            <LayoutSelect value={s.layout} onChange={layout=>changeSection(i,{layout})}/>
            <small>الأقسام التي لا تحتوي تطبيقات متوافقة مع منصة الزائر لا تظهر.</small>
          </div>:HOME_DEFAULT_LAYOUTS[s.key]&&<div className="home-section-fields"><LayoutSelect value={s.layout||HOME_DEFAULT_LAYOUTS[s.key]} onChange={layout=>changeSection(i,{layout})}/></div>}
        </div>
      })}</div>
      <h3>مجموعات التطبيقات</h3>
      {draft.collections.map((c,i)=><fieldset key={c.id} className="home-editor-collection"><label>عنوان المجموعة<input required maxLength={100} value={c.title} onChange={e=>update(i,{title:e.target.value})}/></label><div className="form-row"><label>المجال<select value={c.slug} onChange={e=>update(i,{slug:e.target.value,appIds:[]})}><option value="">اختيار تطبيقات يدويًا</option>{categories.map(x=><option key={x.slug} value={x.slug}>{categoryLabel(x,categories)}</option>)}</select></label><label>اللون<select value={c.theme} onChange={e=>update(i,{theme:e.target.value})}>{THEMES.map(t=><option key={t} value={t}>{THEME_LABELS[t]}</option>)}</select></label></div>
        {!c.slug&&<label>التطبيقات المختارة<select multiple size={5} value={c.appIds} onChange={e=>update(i,{appIds:Array.from(e.target.selectedOptions,x=>x.value)})}>{apps.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select><small>يمكن اختيار أكثر من تطبيق. المجموعة الفارغة لا تظهر للزوار.</small></label>}
        <button type="button" className="reject" onClick={()=>setDraft(d=>({...d,collections:d.collections.filter(x=>x.id!==c.id)}))}><Trash2 size={16}/> إزالة المجموعة</button>
      </fieldset>)}
      <button type="button" className="secondary" disabled={draft.collections.length>=20} onClick={add}><Plus size={16}/> إضافة مجموعة</button>
      </fieldset>
      </div>
      <div className="home-editor-actions"><button type="submit" className="primary" disabled={saving}>{saving?'جارٍ الحفظ...':'حفظ ونشر الرئيسية'}</button><button type="button" className="secondary" disabled={saving} onClick={()=>{if(confirm("استعادة الترتيب الافتراضي في المسودة؟"))setDraft(normalizeHomeSettings(null))}}>استعادة الترتيب الافتراضي</button><button type="button" className="secondary" disabled={saving||!dirty} onClick={()=>{if(confirm("تجاهل التغييرات غير المحفوظة؟"))setDraft(baseline)}}>تجاهل المسودة</button></div>
      {message&&<p className="message" role="status">{message}</p>}
    </>}
  </form>
}
