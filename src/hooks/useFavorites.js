import {useCallback,useEffect,useRef,useState} from 'react'
import {favoriteIds,changeFavorite} from '../features/favorites.js'

const empty=owner=>({owner,ids:[],savedAt:{},status:owner?'loading':'idle',error:'',mutationError:'',pending:[]})
export function useFavorites(client,userId){
  const [state,setState]=useState(()=>empty(null))
  const generation=useRef(0)
  const locks=useRef(new Set())
  const load=useCallback(async()=>{
    const version=++generation.current
    locks.current.clear()
    setState(empty(userId))
    if(!client||!userId)return
    try{
      const {data,error}=await client.from('favorites').select('app_id,created_at').eq('user_id',userId).order('created_at',{ascending:false})
      if(version!==generation.current)return
      if(error)throw error
      setState({...empty(userId),ids:favoriteIds(data),savedAt:Object.fromEntries((data||[]).map(r=>[r.app_id,r.created_at])),status:'ready'})
    }catch{
      if(version===generation.current)setState({...empty(userId),status:'error',error:'تعذر تحميل المفضلة. أعد المحاولة.'})
    }
  },[client,userId])
  useEffect(()=>{load();return ()=>{generation.current++;locks.current.clear()}},[load])
  const current=state.owner===userId?state:empty(userId)
  async function toggle(id){
    if(!client||!userId||current.status!=='ready'||locks.current.has(id))return
    const version=generation.current,save=!current.ids.includes(id)
    locks.current.add(id)
    setState(s=>s.owner===userId?{...s,pending:[...s.pending,id],mutationError:''}:s)
    try{
      const result=save?await client.from('favorites').insert({user_id:userId,app_id:id}).select('created_at').single():await client.from('favorites').delete().eq('user_id',userId).eq('app_id',id)
      if(result.error)throw result.error
      if(version===generation.current)setState(s=>s.owner===userId?{...s,ids:changeFavorite(s.ids,id,save),savedAt:save?{...s.savedAt,[id]:result.data?.created_at||new Date().toISOString()}:Object.fromEntries(Object.entries(s.savedAt).filter(([key])=>key!==id))}:s)
    }catch{
      if(version===generation.current)setState(s=>s.owner===userId?{...s,mutationError:'تعذر تحديث المفضلة. حاول مجدداً.'}:s)
    }finally{
      if(version===generation.current){locks.current.delete(id);setState(s=>s.owner===userId?{...s,pending:s.pending.filter(x=>x!==id)}:s)}
    }
  }
  return {...current,toggle,reload:load}
}
