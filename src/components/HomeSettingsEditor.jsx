import {useEffect,useState} from 'react'
import {ArrowUp,ArrowDown,Plus,Trash2} from 'lucide-react'
import {SECTION_LABELS,THEMES,normalizeHomeSettings} from '../features/homeLayout.js'
const THEME_LABELS={sage:'أخضر',sand:'رملي',lilac:'بنفسجي',blue:'أزرق',rose:'وردي'}
export function HomeSettingsEditor({settings,available,apps,categories,onSave}){
  const [draft,setDraft]=useState(()=>normalizeHomeSettings(settings))
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{setDraft(normalizeHomeSettings(settings))},[settings])
  const changeSection=(index,patch)=>setDraft(d=>({...d,sections:d.sections.map((s,i)=>i===index?{...s,...patch}:s)}))
  const move=(index,delta)=>setDraft(d=>{const sections=[...d.sections];const target=index+delta;if(target<0||target>=sections.length)return d;[sections[index],sections[target]]=[sections[target],sections[index]];return {...d,sections}})
  const update=(index,patch)=>setDraft(d=>({...d,collections:d.collections.map((c,i)=>i===index?{...c,...patch}:c)}))
  const add=()=>setDraft(d=>({...d,collections:[...d.collections,{id:crypto.randomUUID(),title:'',slug:categories[0]?.slug||'',theme:'sage',appIds:[]}]}))
  const save=async e=>{e.preventDefault();if(saving)return;setSaving(true);setMessage('');try{await onSave(normalizeHomeSettings(draft));setMessage('تم نشر إعدادات الرئيسية لجميع الزوار.')}catch{setMessage('تعذر حفظ الإعدادات. أعد المحاولة.')}finally{setSaving(false)}}
  return <form className="home-settings-editor form" onSubmit={save}>
    <h2>تخصيص الصفحة الرئيسية</h2>
    {!available?<p className="notice" role="status">إعدادات الرئيسية المشتركة غير متاحة حالياً. أعد تحميل الصفحة.</p>:<>
      <p>رتّب الأقسام أو أخفها، ثم احفظ التغييرات لنشرها لجميع الزوار.</p>
      <div className="home-editor-sections">{draft.sections.map((s,i)=><div className="home-editor-row" key={s.key}><label><input type="checkbox" checked={s.visible} onChange={e=>changeSection(i,{visible:e.target.checked})}/>{SECTION_LABELS[s.key]}</label><button type="button" className="secondary" disabled={i===0} aria-label={'رفع '+SECTION_LABELS[s.key]} onClick={()=>move(i,-1)}><ArrowUp size={18}/></button><button type="button" className="secondary" disabled={i===draft.sections.length-1} aria-label={'خفض '+SECTION_LABELS[s.key]} onClick={()=>move(i,1)}><ArrowDown size={18}/></button></div>)}</div>
      <h3>مجموعات التطبيقات</h3>
      {draft.collections.map((c,i)=><fieldset key={c.id} className="home-editor-collection"><label>عنوان المجموعة<input required maxLength={100} value={c.title} onChange={e=>update(i,{title:e.target.value})}/></label><div className="form-row"><label>المجال<select value={c.slug} onChange={e=>update(i,{slug:e.target.value,appIds:[]})}><option value="">اختيار تطبيقات يدويًا</option>{categories.map(x=><option key={x.slug} value={x.slug}>{x.name_ar}</option>)}</select></label><label>اللون<select value={c.theme} onChange={e=>update(i,{theme:e.target.value})}>{THEMES.map(t=><option key={t} value={t}>{THEME_LABELS[t]}</option>)}</select></label></div>
        {!c.slug&&<label>التطبيقات المختارة<select multiple size={5} value={c.appIds} onChange={e=>update(i,{appIds:Array.from(e.target.selectedOptions,x=>x.value)})}>{apps.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select><small>يمكن اختيار أكثر من تطبيق. المجموعة الفارغة لا تظهر للزوار.</small></label>}
        <button type="button" className="reject" onClick={()=>setDraft(d=>({...d,collections:d.collections.filter(x=>x.id!==c.id)}))}><Trash2 size={16}/> إزالة المجموعة</button>
      </fieldset>)}
      <button type="button" className="secondary" disabled={draft.collections.length>=20} onClick={add}><Plus size={16}/> إضافة مجموعة</button>
      <div className="home-editor-actions"><button type="submit" className="primary" disabled={saving}>{saving?'جارٍ الحفظ...':'حفظ ونشر الرئيسية'}</button><button type="button" className="secondary" disabled={saving} onClick={()=>setDraft(normalizeHomeSettings(null))}>استعادة الترتيب الافتراضي</button></div>
      {message&&<p className="message" role="status">{message}</p>}
    </>}
  </form>
}
