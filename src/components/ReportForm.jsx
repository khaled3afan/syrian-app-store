import { useState } from 'react'
import { reportReasons, validateReport } from '../features/marketplaceHelpers.js'

export function ReportForm({canReport,requestLogin,onReport}) {
  const [open,setOpen]=useState(false)
  const [reason,setReason]=useState(''), [details,setDetails]=useState('')
  const [busy,setBusy]=useState(false), [error,setError]=useState('')
  async function send(e){
    e.preventDefault()
    if(!validateReport(reason,details)){setError('اختر سبب البلاغ وأضف التفاصيل عند اختيار سبب آخر.');return}
    setBusy(true);setError('')
    try {
      if(await onReport(reason,details)){setOpen(false);setReason('');setDetails('')}
    } finally {setBusy(false)}
  }
  return <>
    <button type="button" className="secondary" onClick={()=>canReport?setOpen(!open):requestLogin()}>إبلاغ عن التطبيق</button>
    {open&&canReport&&<form className="form inline-form report-form" onSubmit={send}>
      <label>سبب البلاغ<select required value={reason} onChange={e=>setReason(e.target.value)}><option value="">اختر السبب</option>{Object.entries(reportReasons).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label>التفاصيل (لا تكتب معلومات خاصة)<textarea rows={3} maxLength={2000} required={reason==='other'} value={details} onChange={e=>setDetails(e.target.value)}/></label>
      {error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'جارٍ الإرسال...':'إرسال البلاغ'}</button>
      <button type="button" className="secondary" onClick={()=>setOpen(false)}>إلغاء</button>
    </form>}
  </>
}
