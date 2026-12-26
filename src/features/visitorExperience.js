import {normalize} from './marketplaceHelpers.js'
import {appPlatforms} from './catalog.js'
import {categoryMatches} from './categoryHierarchy.js'
import {platformMatches} from './devicePlatform.js'

const searchable=value=>normalize(String(value||'').normalize('NFKC')).replace(/ـ/g,'').replace(/\s+/g,' ')
export function appSuggestions(query,apps,limit=6){
  const q=searchable(query);if(q.length<2)return []
  const words=q.split(' ')
  return apps.filter(app=>!app.status||app.status==='published').map((app,index)=>{
    const name=searchable(app.name)
    const score=name===q?4:name.startsWith(q)?3:name.includes(q)?2:words.every(w=>name.includes(w)||(w.startsWith('ال')&&w.length>=5&&name.includes(w.slice(2))))?1:0
    return {app,index,score}
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit).map(x=>x.app)
}
export function relatedCatalogApps(detail,apps,categories,{preference='all',device='all',limit=4}={}){
  if(!detail)return []
  const current=apps.find(a=>a.id===detail.id)
  const subject={...detail,category_ids:current?.category_ids||detail.category_ids,categories:current?.categories||detail.categories}
  const candidates=apps.filter(a=>a.id!==detail.id&&a.status!== 'draft'&&(!a.status||a.status==='published')&&platformMatches(appPlatforms(a),preference,device))
  const eligible=new Map(candidates.map(a=>[a.id,a]))
  const result=[]
  for(const id of Array.isArray(detail.related_app_ids)?detail.related_app_ids:[]){
    if(eligible.has(id)){result.push(eligible.get(id));eligible.delete(id)}
  }
  const direct=new Set([subject.category_id,...(subject.category_ids||[])].filter(Boolean))
  const subjects=categories.filter(c=>categoryMatches(subject,c.slug,categories))
  const ranks=[...eligible.values()].map((a,index)=>{
    const ids=[a.category_id,...(a.category_ids||[])].filter(Boolean)
    const exact=ids.some(id=>direct.has(id))
    const shared=subjects.some(c=>categoryMatches(a,c.slug,categories))
    const developer=!!subject.developer_id&&a.developer_id===subject.developer_id
    return {a,index,score:(exact?4:shared?2:0)+(developer?1:0)}
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index)
  return [...result,...ranks.map(x=>x.a)].slice(0,limit)
}

export function appShareUrl(slug,location=globalThis.location){
  if(typeof slug!=='string'||!slug.trim())return ''
  const url=new URL(location.href)
  url.search='';url.hash='/app/'+encodeURIComponent(slug)
  return url.href
}
export async function shareAppLink(app,{navigator=globalThis.navigator,location=globalThis.location,copyOnly=false}={}){
  const url=appShareUrl(app.slug,location)
  if(!url)throw Error('رابط التطبيق غير متاح.')
  if(!copyOnly&&typeof navigator?.share==='function'){
    try{await navigator.share({title:app.name,url});return 'shared'}catch(e){if(e?.name==='AbortError')return 'cancelled'}
  }
  if(navigator?.clipboard?.writeText){
    try{await navigator.clipboard.writeText(url);return 'copied'}catch{/* manual copy fallback */}
  }
  return 'manual'
}
