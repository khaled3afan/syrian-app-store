import {useEffect,useState} from 'react'
import {loadOriginalImage,originalImageUrl} from '../features/imageMedia.js'

export function GalleryZoomImage({image,alt,onUnavailable,...touchProps}){
  const [full,setFull]=useState(null)
  const [previewFailed,setPreviewFailed]=useState(false)
  const original=originalImageUrl(image.url,image.original_url)
  const [state,setState]=useState(original?'loading':'fallback')
  useEffect(()=>{
    if(!original)return
    return loadOriginalImage(original,{onReady:url=>{setFull(url);setState('ready')},onFallback:()=>setState('fallback')})
  },[original])
  useEffect(()=>{
    if(previewFailed&&state==='fallback'&&!full)onUnavailable()
  },[previewFailed,state,full,onUnavailable])
  function failed(){
    if(full){setFull(null);setState('fallback')}
    else setPreviewFailed(true)
  }
  return <>
    <img src={full||image.url} alt={alt} decoding="async" draggable="false" referrerPolicy="no-referrer"
      onLoad={e=>{if(e.currentTarget.naturalWidth<100||e.currentTarget.naturalHeight<100)failed()}}
      onError={failed} {...touchProps}/>
    {original&&<small className="gallery-quality" role="status">{state==='loading'?'جارٍ تحميل الصورة الأوضح…':state==='ready'?'الصورة الأصلية':'النسخة المضغوطة'}</small>}
  </>
}
