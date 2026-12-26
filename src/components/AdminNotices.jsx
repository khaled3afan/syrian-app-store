import {useEffect,useRef,useState} from 'react'
import {Bell} from 'lucide-react'
import {fetchNoticeFeed,noticeKeys,newlyUnread,noticeLabels} from '../features/adminNotices.js'

export function AdminNotices({client,revision,onOpen}){
  const [feed,setFeed]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState(false)
  const [permission,setPermission]=useState(()=>typeof Notification==='undefined'?'unsupported':Notification.permission)
  const alive=useRef(false),pending=useRef(false),seenBefore=useRef(null),permissionRef=useRef(permission)
  permissionRef.current=permission
  async function load(seen=[]){
    if(pending.current||!alive.current)return
    pending.current=true;setBusy(true);setError('')
    try{
      const result=await fetchNoticeFeed(client,seen)
      if(!alive.current)return
      const newKeys=seen.length?[]:newlyUnread(seenBefore.current?.keys??null,result).filter(key=>{const item=result.items.find(x=>x.notice_key===key);return Date.parse(item.created_at)>Date.parse(seenBefore.current?.asOf)})
      seenBefore.current={keys:new Set(noticeKeys(result)),asOf:result.as_of}
      setFeed(result)
      if(newKeys.length&&permissionRef.current==='granted'){
        const title='متجر تطبيقات سوريا'
        const options={body:'توجد مهام جديدة تحتاج إلى متابعة في لوحة الإدارة.',tag:'store-admin-tasks'}
        try{new Notification(title,options)}catch{
          // Mobile browsers typically require an existing service worker.
          try{const registration=await navigator.serviceWorker?.getRegistration();if(alive.current&&registration)await registration.showNotification(title,options)}catch{/* inline inbox remains available */}
        }
      }
    }catch(e){if(alive.current)setError(e.message)}
    finally{pending.current=false;if(alive.current)setBusy(false)}
  }
  useEffect(()=>{
    alive.current=true;load()
    const tick=()=>{if(document.visibilityState==='visible')load()}
    const timer=setInterval(tick,60_000)
    document.addEventListener('visibilitychange',tick)
    return()=>{alive.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[client])
  useEffect(()=>{load()},[revision])
  async function enable(){try{setPermission(await Notification.requestPermission())}catch{setPermission('unsupported')}}
  return <section className="panel admin-notice-panel">
    <div className="review-row"><button type="button" className="secondary admin-notice-toggle" aria-expanded={open} onClick={()=>{setOpen(x=>!x);if(!open)load()}}><Bell size={18}/> الإشعارات {feed&&<strong className="notice-counter">{feed.unread}</strong>}</button><small>{feed?feed.total+' مهمة مفتوحة':busy?'جارٍ التحميل…':'الإشعارات غير متاحة'}</small></div>
    {error&&<p className="notice" role="status">{error} <button type="button" className="text-button" disabled={busy} onClick={()=>load()}>إعادة المحاولة</button></p>}
    {open&&<div className="admin-notice-content">
      <div className="admin-notice-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>load()}>تحديث</button><button type="button" className="secondary" disabled={busy||!noticeKeys(feed).length} onClick={()=>load(noticeKeys(feed))}>تحديد المعروض كمقروء</button>{permission==='default'&&<button type="button" className="secondary" onClick={enable}>تفعيل إشعارات المتصفح</button>}</div>
      {permission==='denied'&&<small>إشعارات المتصفح محظورة؛ يمكن تغيير الإذن من إعداداته.</small>}
      {permission==='unsupported'&&<small>هذا المتصفح لا يدعم إشعارات الصفحة.</small>}
      {feed?.items.map(item=><div key={item.notice_key} className={'admin-notice-item'+(item.is_read?' read':'')}><div><strong>{noticeLabels[item.kind]||'مهمة إدارية'}</strong><small>{item.title} · {new Date(item.created_at).toLocaleDateString('ar')}</small></div><button type="button" className="secondary" disabled={busy} onClick={()=>{if(!item.is_read)load([item.notice_key]);onOpen(item.tab)}}>فتح القسم</button>{!item.is_read&&<button type="button" className="text-button" disabled={busy} onClick={()=>load([item.notice_key])}>مقروء</button>}</div>)}
      {feed&&!feed.items.length&&<p>لا توجد مهام مفتوحة.</p>}
      {feed?.total>feed?.items.length&&<small>يُعرض أحدث 100 مهمة مع تقديم غير المقروءة.</small>}
      <small>تتحدّث القائمة كل دقيقة أثناء فتح اللوحة. القراءة لا تغلق المهمة. لا توجد إشعارات خلفية عند إغلاق المتجر.</small>
    </div>}
  </section>
}
