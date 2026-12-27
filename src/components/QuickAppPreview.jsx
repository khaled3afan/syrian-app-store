import {createContext,useContext,useEffect,useRef,useState} from 'react'
import {Eye,X,Share2,Copy} from 'lucide-react'
import {AppIcon} from './AppIcon.jsx'
import {appPlatforms} from '../features/catalog.js'
import {platformNames} from '../features/marketplaceHelpers.js'
import {appShareUrl,shareAppLink} from '../features/visitorExperience.js'

const QuickPreviewContext=createContext(null)
export function ShareControls({app}){
  const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
  async function share(copyOnly){
    if(busy)return;setBusy(true);setStatus('')
    try{const result=await shareAppLink(app,{copyOnly});setStatus(result==='copied'?'تم نسخ الرابط.':result==='manual'?'manual':'')}
    catch{setStatus('تعذرت المشاركة.')}
    finally{setBusy(false)}
  }
  return <div className="share-controls"><button type="button" className="secondary" disabled={busy} onClick={()=>share(false)}><Share2 size={18}/> مشاركة</button><button type="button" className="secondary" disabled={busy} onClick={()=>share(true)}><Copy size={17}/> نسخ الرابط</button>{status==='manual'?<label className="share-fallback">انسخ الرابط يدويًا<input dir="ltr" readOnly value={appShareUrl(app.slug)} onFocus={e=>e.target.select()}/></label>:status&&<small role="status">{status}</small>}</div>
}
export function QuickCard({app,children,mini=false,feature=false}){
  const open=useContext(QuickPreviewContext)
  if(!open)return children
  return <div className={'quick-card-wrap'+(mini?' mini':'')+(feature?' feature-quick-card':'')}>{children}<button type="button" className="quick-card-button" aria-label={'معاينة '+app.name} title="معاينة سريعة" onClick={()=>open(app.id)}><Eye size={16} aria-hidden="true"/><span>معاينة</span></button></div>
}
export function QuickPreviewProvider({apps,route,children}){
  const [id,setId]=useState(null)
  // A preview is tied to the route that opened it; never carry it into a detail page.
  const app=id?.route===route?apps.find(a=>a.id===id.appId):null
  const dialog=useRef(null),trigger=useRef(null)
  const close=()=>setId(null)
  useEffect(()=>{setId(null)},[route])
  useEffect(()=>{
    const el=dialog.current
    if(app&&el&&!el.open)el.showModal()
    if(!app&&el?.open)el.close()
    if(!app&&trigger.current?.isConnected){trigger.current.focus({preventScroll:true});trigger.current=null}
  },[app])
  return <QuickPreviewContext.Provider value={id=>{trigger.current=document.activeElement;setId({appId:id,route})}}>{children}
    <dialog className="app-quick-dialog" ref={dialog} aria-labelledby="quick-title" onCancel={close} onClose={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
      {app&&<div className="app-quick-content"><div className="quick-top"><AppIcon name={app.name} url={app.icon_url} large/><div><h2 id="quick-title">{app.name}</h2><small>{app.original_developer_name||app.developer?.organization_name||app.developer?.full_name||app.category?.name_ar||'تطبيق'}</small></div><button type="button" className="secondary quick-close" aria-label="إغلاق المعاينة" onClick={close} autoFocus><X size={20}/></button></div>
      <div className="detail-facts">{appPlatforms(app).map(p=><span key={p}>{platformNames[p]}</span>)}</div><p>{app.tagline}</p><p className="quick-description">{app.description||'لا يوجد وصف إضافي.'}</p>
      <a className="primary quick-full" href={'#/app/'+encodeURIComponent(app.slug)} onClick={close}>التفاصيل ومصادر التنزيل ←</a><ShareControls key={app.id} app={app}/></div>}
    </dialog>
  </QuickPreviewContext.Provider>
}
