import {splitPlatformItems} from './devicePlatform.js'

const platforms=['android','ios','web']
const clean=value=>typeof value==='string'?value.trim():''
const publishedTime=row=>Date.parse(row.published_at)||0

// Metadata only: this list never exposes storage paths or creates download links.
// Legacy app_versions has no platform column; do not guess one.
export function publishedReleases(app){
  const rows=[
    ...(app?.app_download_sources||[]).map(row=>({...row,platform:platforms.includes(row.platform)?row.platform:null})),
    ...(app?.app_versions||[]).map(row=>({...row,platform:null}))
  ].filter(row=>row.status==='published'&&(clean(row.version_name)||clean(row.release_notes)))
    .sort((a,b)=>publishedTime(b)-publishedTime(a))
  const result=new Map()
  for(const row of rows){
    const version=clean(row.version_name),note=clean(row.release_notes)
    const key=JSON.stringify([row.platform,version||note])
    const existing=result.get(key)
    if(existing){
      if(note&&!existing.notes.includes(note))existing.notes.push(note)
    }else result.set(key,{key,platform:row.platform,version,notes:note?[note]:[],publishedAt:publishedTime(row)?row.published_at:null})
  }
  return [...result.values()]
}
export function releaseGroups(app,preference,device){
  const releases=publishedReleases(app)
  const known=splitPlatformItems(releases.filter(r=>r.platform),preference,device)
  return {...known,unknown:releases.filter(r=>!r.platform)}
}
