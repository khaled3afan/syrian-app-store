import {useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,X,ZoomIn} from 'lucide-react'
import {safeExternalUrl} from '../features/marketplaceHelpers.js'

export function ScreenshotGallery({screenshots,name}) {
  const [selected,setSelected]=useState(null)
  const [failed,setFailed]=useState([])
  const dialog=useRef(null)
  const images=[...(screenshots||[])].sort((a,b)=>a.sort_order-b.sort_order).filter(s=>safeExternalUrl(s.image_url)&&!failed.includes(s.id))
  const index=images.findIndex(s=>s.id===selected)
  const active=images[index]
  useEffect(()=>{
    const el=dialog.current
    if(active&&el&&!el.open)el.showModal()
    else if(!active&&el?.open)el.close()
  },[active])
  const omit=id=>{setFailed(old=>old.includes(id)?old:[...old,id]);setSelected(old=>old===id?null:old)}
  if(!images.length)return screenshots?.length?<section className="screenshots"><h3>لقطات الشاشة</h3><p className="notice">لا توجد لقطات شاشة صالحة للعرض حالياً.</p></section>:null
  const step=delta=>setSelected(images[(index+delta+images.length)%images.length]?.id??null)
  return <section className="screenshots gallery">
    <h3>لقطات الشاشة <small>({images.length})</small></h3>
    <div className="gallery-strip">{images.map((s,i)=><button className="gallery-thumb" key={s.id} type="button" aria-label={'تكبير لقطة الشاشة '+(i+1)} onClick={()=>setSelected(s.id)}><img src={safeExternalUrl(s.image_url)} alt={s.alt_text||name} loading="lazy" decoding="async" onLoad={e=>{if(e.currentTarget.naturalWidth<100||e.currentTarget.naturalHeight<100)omit(s.id)}} onError={()=>omit(s.id)}/><span><ZoomIn size={15}/></span></button>)}</div>
    <dialog ref={dialog} className="gallery-dialog" aria-label={'لقطات '+name} onClose={()=>setSelected(null)} onCancel={()=>setSelected(null)} onKeyDown={e=>{if(e.key==='ArrowLeft')step(1);if(e.key==='ArrowRight')step(-1)}} onClick={e=>{if(e.target===e.currentTarget)setSelected(null)}}>
      {active&&<div className="gallery-view"><header><span>{index+1} / {images.length}</span><button type="button" aria-label="إغلاق" onClick={()=>setSelected(null)}><X/></button></header><img src={safeExternalUrl(active.image_url)} alt={active.alt_text||name}/><div className="gallery-navigation"><button type="button" aria-label="السابقة" onClick={()=>step(-1)} disabled={images.length<2}><ChevronRight/> السابقة</button><button type="button" aria-label="التالية" onClick={()=>step(1)} disabled={images.length<2}>التالية <ChevronLeft/></button></div></div>}
    </dialog>
  </section>
}
