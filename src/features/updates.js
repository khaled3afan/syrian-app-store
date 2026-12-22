import {publishedReleases} from './releases.js'

export function favoriteUpdates(apps, sources, legacy, savedAt={}, readAt=0){
  const byApp=new Map(apps.map(app=>[app.id,app]))
  const grouped=new Map()
  for(const [rows,kind] of [[sources,'app_download_sources'],[legacy,'app_versions']]){
    for(const row of rows||[]){
      if(row.status!=='published'||!byApp.has(row.app_id))continue
      if(!grouped.has(row.app_id))grouped.set(row.app_id,{app_download_sources:[],app_versions:[]})
      grouped.get(row.app_id)[kind].push(row)
    }
  }
  return [...grouped].flatMap(([id,rows])=>publishedReleases(rows).filter(r=>r.publishedAt).map(r=>{
    const time=Date.parse(r.publishedAt)
    return {...r,app:byApp.get(id),time,id:JSON.stringify([id,r.key,r.publishedAt]),unread:time>Math.max(readAt,Date.parse(savedAt[id])||0)&&Boolean(savedAt[id])}
  })).sort((a,b)=>b.time-a.time).slice(0,100)
}

export function updateReadKey(userId){return 'syrian-app-store:updates-read:'+userId}
export function readUpdateTime(storage,userId){
  try{const value=Number(storage.getItem(updateReadKey(userId)));return Number.isFinite(value)&&value>=0?value:0}catch{return 0}
}
