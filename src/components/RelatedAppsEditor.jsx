import {useMemo,useState} from 'react'
import {normalize} from '../features/marketplaceHelpers.js'

export function RelatedAppsEditor({apps,appId,selected,onChange}){
  const [query,setQuery]=useState('')
  const candidates=useMemo(()=>apps.filter(a=>a.id!==appId&&a.status==='published'),[apps,appId])
  const eligible=candidates.filter(a=>normalize(a.name).includes(normalize(query))).slice(0,100)
  const title=id=>candidates.find(a=>a.id===id)?.name||'تطبيق غير منشور أو غير متاح'
  function move(i,delta){const next=[...selected];const j=i+delta;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j],next[i]];onChange(next)}
  return <div className="related-editor form">
    <small>تظهر الاختيارات اليدوية أولاً حسب ترتيبها، ثم تكملها التطبيقات المشابهة تلقائيًا. يُخفى غير المتوافق مع منصة الزائر. يمكن اختيار حتى 8 تطبيقات.</small>
    {selected.map((id,i)=><div className="review-row" key={id}><b>{title(id)}</b><div className="review-actions"><button type="button" className="secondary" disabled={i===0} onClick={()=>move(i,-1)} aria-label="رفع الترتيب">↑</button><button type="button" className="secondary" disabled={i===selected.length-1} onClick={()=>move(i,1)} aria-label="خفض الترتيب">↓</button><button type="button" className="reject" onClick={()=>onChange(selected.filter(x=>x!==id))}>إزالة</button></div></div>)}
    <label>البحث في التطبيقات المنشورة<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="اسم التطبيق"/></label>
    <div className="catalog-import-list">{eligible.filter(a=>!selected.includes(a.id)).map(a=><button type="button" className="secondary" key={a.id} disabled={selected.length>=8} onClick={()=>onChange([...selected,a.id])}>+ {a.name}</button>)}</div>
    {!!selected.length&&<button type="button" className="secondary" onClick={()=>onChange([])}>العودة للاختيار التلقائي</button>}
  </div>
}
