import { useState } from 'react'
import { ChevronDown, Eye } from 'lucide-react'
import { safeExternalUrl } from '../features/marketplaceHelpers.js'
import { splitImageLinks } from '../features/mediaImport.js'

export function AdminEditorSection({ title, description, initiallyOpen=false, children }) {
  const [open,setOpen]=useState(initiallyOpen)
  return <details className="app-editor-section" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><span><b>{title}</b>{description&&<small>{description}</small>}</span><ChevronDown size={20} aria-hidden="true"/></summary>
    <div className="app-editor-section-body">{children}</div>
  </details>
}

export function AdminDraftPreview({ draft, platformNames }) {
  const [visible,setVisible]=useState(false)
  const icon=safeExternalUrl(draft.icon_url)
  const screenshots=splitImageLinks(draft.screenshots_text).map(safeExternalUrl).filter(Boolean)
  const platforms=Object.entries(draft.platforms||{}).filter(([,p])=>p.enabled).map(([platform])=>platformNames[platform])
  return <>
    <button type="button" className="secondary editor-preview-toggle" aria-expanded={visible} onClick={()=>setVisible(v=>!v)}><Eye size={18} aria-hidden="true"/>{visible?'إخفاء المعاينة':'معاينة قبل الحفظ'}</button>
    {visible&&<section className="draft-preview" aria-label="معاينة مسودة التطبيق">
      <small>معاينة محلية — لا تنشر التعديلات</small>
      <div className="detail-top"><div className="app-icon large">{icon?<img src={icon} alt=""/>:(draft.name||'ت').slice(0,1)}</div><div><h2>{draft.name||'اسم التطبيق'}</h2><p>{draft.original_developer_name}</p><p>{platforms.join(' · ')}</p></div></div>
      <p>{draft.tagline}</p>
      {!!screenshots.length&&<div className="screenshot-editor-preview">{screenshots.map((url,i)=><img key={i} src={url} alt={'لقطة '+(i+1)}/>)}</div>}
      <div className="description"><h3>حول التطبيق</h3><p>{draft.description||'لا يوجد وصف بعد.'}</p></div>
    </section>}
  </>
}
