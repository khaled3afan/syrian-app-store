import {useId,useMemo,useState} from 'react'
import {Search} from 'lucide-react'
import {appSuggestions} from '../features/visitorExperience.js'
import {AppIcon} from './AppIcon.jsx'

export function AppSearch({query,onChange,apps,placeholder,label='البحث',onSubmit,onChoose,home=false}){
  const listId=useId(),[focused,setFocused]=useState(false),[active,setActive]=useState(-1)
  const suggestions=useMemo(()=>appSuggestions(query,apps),[query,apps])
  const expanded=focused&&query.trim().length>=2
  const choose=a=>{setFocused(false);setActive(-1);onChoose?.(a)}
  const navigate=a=>{choose(a);location.hash='/app/'+encodeURIComponent(a.slug)}
  function keys(e){
    if(e.key==='Escape'){setFocused(false);setActive(-1);return}
    if((e.key==='ArrowDown'||e.key==='ArrowUp')&&suggestions.length){
      e.preventDefault();setFocused(true);setActive(i=>e.key==='ArrowDown'?(i+1)%suggestions.length:i<=0?suggestions.length-1:i-1)
    }else if(e.key==='Enter'&&expanded&&active>=0&&suggestions[active]){
      e.preventDefault();navigate(suggestions[active])
    }
  }
  return <div className="search-wrap app-search-wrap" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)){setFocused(false);setActive(-1)}}}>
    <form role="search" className={home?'search':'catalog-search'} onSubmit={e=>{e.preventDefault();setFocused(false);setActive(-1);onSubmit?.(query)}}>
      <Search size={home?22:20} aria-hidden="true"/><input type="search" role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={listId} aria-activedescendant={expanded&&suggestions[active]?listId+'-'+active:undefined} aria-label={label} value={query} placeholder={placeholder} onFocus={()=>setFocused(true)} onChange={e=>{onChange(e.target.value);setFocused(true);setActive(-1)}} onKeyDown={keys}/>
      {home&&query&&<button type="button" className="clear-search" aria-label="مسح البحث" onClick={()=>{onChange('');setActive(-1)}}>×</button>}
      {home&&<button type="submit">بحث</button>}
    </form>
    {expanded&&<div className="search-results">
      <div id={listId} role="listbox" aria-label="اقتراحات أسماء التطبيقات">{suggestions.map((a,i)=><a href={'#/app/'+encodeURIComponent(a.slug)} key={a.id} id={listId+'-'+i} role="option" aria-selected={i===active} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(a)}><AppIcon name={a.name} url={a.icon_url}/><span><b>{a.name}</b>{suggestions.some(other=>other.id!==a.id&&other.name===a.name)&&<small>{a.original_developer_name||a.tagline||a.slug}</small>}</span><em>←</em></a>)}</div>
      {!suggestions.length&&<div className="search-no-results">لا توجد أسماء مطابقة. {home?'ابحث لعرض النتائج في الوصف والمطور والتصنيف.':'النتائج أدناه تشمل الوصف والمطور والتصنيف.'}</div>}
      {home&&<button type="button" className="all-search-results" onClick={()=>{setFocused(false);onSubmit?.(query)}}>عرض جميع نتائج البحث ←</button>}
    </div>}
  </div>
}
