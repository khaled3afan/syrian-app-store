import {useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,X,ZoomIn} from 'lucide-react'
import {safeExternalUrl} from '../features/marketplaceHelpers.js'

export function ScreenshotGallery({screenshots,name}) {
  const [index,setIndex]=useState(null)
  const [failed,setFailed]=useState([])
  const dialog=useRef(null)
  const images=[...(screenshots||[])].sort((a,b)=>a.sort_order-b.sort_order).filter(s=>safeExternalUrl(s.image_url)&&!failed.includes(s.id))
  useEffect(()=>{
    const el=dialog.current
    if(index!==null&&el&&!el.open)el.showModal()
    else if(index===null&&el?.open)el.close()
  },[index])
  if(!images.length)return null
  const active=images[index]
  const step=delta=>setIndex(i=>(i+delta+images.length)%images.length)
  return <section className="screenshots gallery">
    <h3>لقطات الشاشة <small>({images.length})</small></h3>
    <div className="gallery-strip">{images.map((s,i)=><button className="gallery-thumb" key={s.id} type="button" aria-label={'تكبير لقطة الشاشة '+(i+1)} onClick={()=>setIndex(i)}><img src={safeExternalUrl(s.image_url)} alt={s.alt_text||name} loading="lazy" decoding="async" onError={()=>setFailed(old=>[...old,s.id])}/><span><ZoomIn size={15}/></span></button>)}</div>
    <dialog ref={dialog} className="gallery-dialog" aria-label={'لقطات '+name} onClose={()=>setIndex(null)} onCancel={()=>setIndex(null)} onKeyDown={e=>{if(e.key==='ArrowLeft')step(1);if(e.key==='ArrowRight')step(-1)}} onClick={e=>{if(e.target===e.currentTarget)setIndex(null)}}>
      {active&&<div className="gallery-view"><header><span>{index+1} / {images.length}</span><button type="button" aria-label="إغلاق" onClick={()=>setIndex(null)}><X/></button></header><img src={safeExternalUrl(active.image_url)} alt={active.alt_text||name}/><div className="gallery-navigation"><button type="button" aria-label="السابقة" onClick={()=>step(-1)} disabled={images.length<2}><ChevronRight/> السابقة</button><button type="button" aria-label="التالية" onClick={()=>step(1)} disabled={images.length<2}>التالية <ChevronLeft/></button></div></div>}
    </dialog>
  </section>
}
