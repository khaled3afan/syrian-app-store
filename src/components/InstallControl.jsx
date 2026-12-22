import {useEffect,useState} from 'react'
import {Download, X} from 'lucide-react'
export function InstallControl(){
  const [prompt,setPrompt]=useState(null)
  const [open,setOpen]=useState(false)
  const [installed,setInstalled]=useState(()=>typeof window!=='undefined'&&(window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true))
  useEffect(()=>{
    const capture=e=>{e.preventDefault();setPrompt(e)}
    const done=()=>{setInstalled(true);setOpen(false);setPrompt(null)}
    window.addEventListener('beforeinstallprompt',capture)
    window.addEventListener('appinstalled',done)
    return ()=>{window.removeEventListener('beforeinstallprompt',capture);window.removeEventListener('appinstalled',done)}
  },[])
  if(installed)return null
  async function install(){
    if(!prompt){setOpen(v=>!v);return}
    const pending=prompt;setPrompt(null)
    try{await pending.prompt();const choice=await pending.userChoice;if(choice.outcome==='accepted')setInstalled(true)}catch{setOpen(true)}
  }
  return <div className="install-control"><button className="secondary" type="button" onClick={install}><Download size={18}/> تثبيت المتجر</button>{open&&<div className="install-instructions"><button className="text-button" aria-label="إغلاق" onClick={()=>setOpen(false)}><X size={18}/></button><strong>إضافة المتجر إلى الشاشة الرئيسية</strong><p>Android: افتح قائمة المتصفح وابحث عن «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</p><p>iPhone وiPad: افتح الموقع في Safari، واضغط مشاركة، ثم «إضافة إلى الشاشة الرئيسية».</p><small>قد تختلف الخيارات حسب المتصفح والجهاز. يتطلب تصفح التطبيقات اتصالاً بالإنترنت.</small></div>}</div>
}
