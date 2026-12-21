import { useState } from 'react'
import { validateApkReview } from '../features/marketplaceHelpers.js'

export function HostedApkReview({onDownload,onReview}) {
  const [expanded,setExpanded]=useState(false)
  const [sha256,setSha256]=useState(''), [signature,setSignature]=useState('')
  const [note,setNote]=useState(''), [confirmed,setConfirmed]=useState(false)
  const [busy,setBusy]=useState(false), [error,setError]=useState('')
  async function submit(e){
    e.preventDefault()
    const review={sha256,signature,note,confirmed}
    if(!validateApkReview(review)){setError('أدخل بصمتي SHA-256 صحيحتين وملخصاً للفحص وأكّد المراجعة.');return}
    setBusy(true);setError('')
    try{if(await onReview(review))setExpanded(false)}
    finally{setBusy(false)}
  }
  return <div className="apk-review">
    <button type="button" className="secondary" onClick={onDownload}>تنزيل للفحص</button>
    <button type="button" className="approve" onClick={()=>setExpanded(!expanded)}>تسجيل المراجعة</button>
    {expanded&&<form className="form inline-form" onSubmit={submit}>
      <p>افحص الملف خارج المتجر وتحقق من الناشر وتوقيعه قبل الاعتماد. ستُقارن بصمة الملف المدخلة بالنسخة المرفوعة قبل النشر. تسجيل البصمة ليس فحصاً للبرمجيات الضارة.</p>
      <label>بصمة الملف SHA-256<input required dir="ltr" value={sha256} onChange={e=>setSha256(e.target.value)}/></label>
      <label>بصمة شهادة التوقيع SHA-256<input required dir="ltr" value={signature} onChange={e=>setSignature(e.target.value)}/></label>
      <label>ملخص المراجعة العام (لا تكتب معلومات خاصة)<textarea required minLength={10} maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label>
      <label><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> تحققت من المصدر والتوقيع وفحصت الملف يدوياً.</label>
      {error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'جارٍ التحقق من الملف...':'اعتماد الملف ونشره'}</button>
    </form>}
  </div>
}
