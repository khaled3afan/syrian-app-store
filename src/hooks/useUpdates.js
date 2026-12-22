import {useEffect,useMemo,useState} from 'react'
import {favoriteUpdates,readUpdateTime,updateReadKey} from '../features/updates.js'
const initial=owner=>({owner,signature:'',status:'loading',sources:[],legacy:[]})
export function useUpdates(client,userId,favorites,apps,route){
  const ids=favorites.ids
  const signature=JSON.stringify(ids)
  const [state,setState]=useState(()=>initial(null))
  const [retry,setRetry]=useState(0)
  const [read,setRead]=useState({owner:null,time:0})
  useEffect(()=>{
    if(!userId)return
    let time=0
    try{time=readUpdateTime(window.localStorage,userId)}catch{}
    setRead({owner:userId,time})
  },[userId])
  useEffect(()=>{
    if(!userId)return
    const refresh=()=>setRetry(n=>n+1)
    window.addEventListener('focus',refresh)
    return ()=>window.removeEventListener('focus',refresh)
  },[userId])
  useEffect(()=>{
    let active=true
    if(!client||!userId||favorites.status!=='ready')return
    setState({...initial(userId),signature})
    async function load(){
      try{
        const sources=[],legacy=[]
        const selected=JSON.parse(signature)
        for(let i=0;i<selected.length;i+=40){
          const batch=selected.slice(i,i+40)
          const base='app_id,version_name,release_notes,status,published_at'
          const results=await Promise.all([
            client.from('app_download_sources').select(base+',platform').in('app_id',batch).eq('status','published').not('published_at','is',null).order('published_at',{ascending:false}).limit(150),
            client.from('app_versions').select(base).in('app_id',batch).eq('status','published').not('published_at','is',null).order('published_at',{ascending:false}).limit(150)
          ])
          if(!active)return
          for(const result of results)if(result.error)throw result.error
          sources.push(...(results[0].data||[]));legacy.push(...(results[1].data||[]))
        }
        if(active)setState({owner:userId,signature,status:'ready',sources,legacy})
      }catch{if(active)setState({...initial(userId),signature,status:'error'})}
    }
    load()
    return ()=>{active=false}
  },[client,userId,signature,favorites.status,retry,route==='updates'])
  const current=state.owner===userId&&state.signature===signature?state:initial(userId)
  const items=useMemo(()=>favoriteUpdates(apps,current.sources,current.legacy,favorites.savedAt,read.owner===userId?read.time:0),[apps,current.sources,current.legacy,favorites.savedAt,read,userId])
  const ready=current.status==='ready'&&read.owner===userId&&favorites.status==='ready'
  function markRead(){
    if(!ready||!items.length)return
    const time=Math.max(read.time,...items.map(x=>x.time))
    setRead({owner:userId,time})
    try{window.localStorage.setItem(updateReadKey(userId),String(time))}catch{}
  }
  return {items,status:!userId?'idle':favorites.status==='error'?'error':ready?'ready':current.status==='error'?'error':'loading',unread:ready?items.filter(x=>x.unread).length:0,markRead,reload:()=>{if(favorites.status==='error')favorites.reload();setRetry(n=>n+1)}}
}
