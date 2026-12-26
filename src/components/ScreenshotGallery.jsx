import {useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight,X,ZoomIn} from 'lucide-react'
import {GalleryZoomImage} from './GalleryZoomImage.jsx'
import {galleryImages,galleryStep,gallerySwipe,PREVIEW_COUNT} from '../features/gallery.js'

export function ScreenshotGallery({screenshots,name}) {
  const [selected,setSelected]=useState(null)
  const [failed,setFailed]=useState([])
  const [limit,setLimit]=useState(PREVIEW_COUNT)
  const dialog=useRef(null)
  const trigger=useRef(null)
  const touch=useRef(null)
  const images=galleryImages(screenshots,failed)
  const index=images.findIndex(s=>s.url===selected)
  const active=images[index]
  useEffect(()=>{
    const el=dialog.current
    if(active&&el&&!el.open)el.showModal()
    else if(!active&&el?.open)el.close()
  },[active])
  const omit=url=>{setFailed(old=>old.includes(url)?old:[...old,url]);setSelected(old=>old===url?null:old)}
  const validateImage=(e,url)=>{if(e.currentTarget.naturalWidth<100||e.currentTarget.naturalHeight<100)omit(url)}
  const close=()=>setSelected(null)
  const step=delta=>setSelected(images[galleryStep(index,delta,images.length)]?.url??null)
  if(!images.length)return screenshots?.length?<section className="screenshots"><h3>لقطات الشاشة</h3><p className="notice" role="status">لا توجد لقطات شاشة صالحة للعرض حالياً.</p></section>:null
  return <section className="screenshots gallery" aria-label="لقطات الشاشة">
    <div className="gallery-heading"><h3>لقطات الشاشة <small>({images.length})</small></h3>{images.length>1&&<small>اسحب للتصفح</small>}</div>
    <div className="gallery-strip">{images.slice(0,limit).map((s,i)=><button className="gallery-thumb" key={s.url} type="button" aria-label={`تكبير لقطة الشاشة ${i+1} من ${images.length}`} onClick={e=>{trigger.current=e.currentTarget;setSelected(s.url)}}><img src={s.url} alt={s.alt_text||`لقطة ${i+1} من ${name}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onLoad={e=>validateImage(e,s.url)} onError={()=>omit(s.url)}/><span aria-hidden="true"><ZoomIn size={15}/></span></button>)}</div>
    {limit<images.length&&<button type="button" className="secondary gallery-more" onClick={()=>setLimit(n=>n+PREVIEW_COUNT)}>عرض المزيد من الصور ({images.length-limit})</button>}
    <dialog ref={dialog} className="gallery-dialog" aria-label={'لقطات '+name} onClose={()=>{setSelected(null);trigger.current?.focus({preventScroll:true})}} onCancel={close} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?1:-1)}}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
      {active&&<div className="gallery-view"><header><span role="status">{index+1} / {images.length}</span><button type="button" aria-label="إغلاق" onClick={close}><X/></button></header><GalleryZoomImage key={active.url} image={active} alt={active.alt_text||`لقطة ${index+1} من ${name}`} onUnavailable={()=>omit(active.url)} onTouchStart={e=>{touch.current=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null}} onTouchCancel={()=>{touch.current=null}} onTouchEnd={e=>{const point=e.changedTouches[0];const delta=gallerySwipe(touch.current,point&&{x:point.clientX,y:point.clientY});touch.current=null;if(delta)step(delta)}}/><div className="gallery-navigation"><button type="button" aria-label="السابقة" onClick={()=>step(-1)} disabled={images.length<2}><ChevronRight/> السابقة</button><button type="button" aria-label="التالية" onClick={()=>step(1)} disabled={images.length<2}>التالية <ChevronLeft/></button></div></div>}
    </dialog>
  </section>
}
