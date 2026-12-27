import {useEffect,useState} from 'react'
import {House,LayoutGrid,ClipboardList,MoreHorizontal,Users,UserRoundCog,Activity,Database,FolderTree,Flag,Tags,Megaphone,PanelsTopLeft,Code2} from 'lucide-react'

const PRIMARY=[['overview','نظرة عامة',House],['applications','التطبيقات',LayoutGrid],['requests','الطلبات والمراجعات',ClipboardList]]
const SECONDARY=[['home','إدارة الرئيسية',PanelsTopLeft],['developers','المطورون',Code2],['categories','التصنيفات',FolderTree],['reports','البلاغات',Flag],['promotions','الترويج',Megaphone],['tags','الوسوم',Tags],['users','المستخدمون',Users],['staff','الموظفون',UserRoundCog],['activity','السجل',Activity],['backup','البيانات والنسخ',Database]]
export const adminTabLabel=tab=>[...PRIMARY,...SECONDARY].find(([key])=>key===tab)?.[1]||'نظرة عامة'

export function AdminNavigation({tab,onChange,busy,dirty,requests,reports}){
  const [more,setMore]=useState(false)
  const secondaryActive=SECONDARY.some(([key])=>key===tab)
  useEffect(()=>{setMore(false)},[tab])
  useEffect(()=>{
    if(!more)return
    const handle=e=>{if(e.key==='Escape')setMore(false)}
    window.addEventListener('keydown',handle)
    return()=>window.removeEventListener('keydown',handle)
  },[more])
  const button=([key,label,Icon])=><button type="button" key={key} className={tab===key?'active':''} aria-current={tab===key?'page':undefined} disabled={busy} onClick={()=>{onChange(key);setMore(false)}}><Icon size={20} aria-hidden="true"/><span>{label}{key==='applications'&&dirty?' •':''}</span>{((key==='requests'&&requests>0)||(key==='reports'&&reports>0))&&<b className="admin-nav-count">{key==='requests'?requests:reports}</b>}</button>
  return <nav className="admin-tabs admin-navigation" aria-label="أقسام لوحة الإدارة" data-more={more}>
    <div className="admin-nav-heading">مساحة العمل</div><div className="admin-primary-menu">{PRIMARY.map(button)}
      <button className={'admin-more-toggle'+(secondaryActive||more?' active':'')} type="button" aria-expanded={more} aria-controls="admin-extra-menu" onClick={()=>setMore(v=>!v)}><MoreHorizontal size={23}/><span>المزيد</span></button>
    </div>
    <div id="admin-extra-menu" className="admin-secondary-menu">{SECONDARY.map(button)}<a className="admin-exit-link" href="#/">العودة إلى المتجر ←</a></div>
  </nav>
}
