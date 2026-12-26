import {useEffect,useState,useRef} from 'react'
import {Sun,Moon,Monitor} from 'lucide-react'
import {readTheme,saveTheme,normalizeTheme,resolveTheme} from '../features/theme.js'

export function useStoreTheme(){
  const [preference,setPreference]=useState(()=>readTheme())
  useEffect(()=>{
    const media=window.matchMedia?.('(prefers-color-scheme: dark)')
    const apply=()=>{const effective=resolveTheme(preference,media?.matches);document.documentElement.dataset.theme=effective;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',effective==='dark'?'#12241e':'#123c30')}
    apply();media?.addEventListener?.('change',apply);return()=>media?.removeEventListener?.('change',apply)
  },[preference])
  return {preference,change:value=>{const next=normalizeTheme(value);setPreference(next);saveTheme(next)}}
}
export function ThemeControl({preference,change}){
  const details=useRef(null)
  const ModeIcon=preference==='auto'?Monitor:preference==='dark'?Moon:Sun
  return <details ref={details} className="theme-control"><summary aria-label="مظهر المتجر" title="مظهر المتجر"><ModeIcon size={20}/></summary>
    <div className="theme-options"><b>مظهر المتجر</b>{[['auto','تلقائي حسب الجهاز',Monitor],['light','فاتح',Sun],['dark','داكن',Moon]].map(([value,label,Icon])=><label key={value}><input type="radio" name="store-theme" checked={preference===value} onChange={()=>{change(value);details.current.open=false}}/><Icon size={17}/>{label}</label>)}</div>
  </details>
}
