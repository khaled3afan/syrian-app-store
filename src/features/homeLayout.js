import {appPlatforms} from './catalog.js'

export const HOME_SECTION_ORDER=['featured','categories','recommended','collections','web','popular','new']
export const SECTION_LABELS={featured:'البطاقة المميزة',categories:'التصنيفات',recommended:'تطبيقات مختارة',collections:'مجموعات حسب الاحتياج',web:'خدمات الويب فقط',popular:'الأكثر رواجاً',new:'أضيف حديثاً'}
export const THEMES=['sage','sand','lilac','blue','rose']
export const COLLECTIONS=[
  {slug:'government',title:'أنجز معاملاتك الحكومية',theme:'sage'},
  {slug:'finance',title:'أدر أموالك من هاتفك',theme:'sand'},
  {slug:'education',title:'تعلّم وطوّر مهاراتك',theme:'lilac'},
  {slug:'communication',title:'ابقَ على اتصال',theme:'blue'},
  {slug:'health',title:'اعتنِ بصحتك',theme:'rose'}
].map(c=>({...c,id:c.slug,appIds:[]}))
const unique=items=>[...new Map(items.map(a=>[a.id,a])).values()]
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):''
export function normalizeHomeSettings(value){
  const raw=value&&typeof value==='object'?value:{}
  const sections=[],seen=new Set()
  for(const s of Array.isArray(raw.sections)?raw.sections:[]){
    if(!s||!HOME_SECTION_ORDER.includes(s.key)||seen.has(s.key))continue
    seen.add(s.key);sections.push({key:s.key,visible:s.visible!==false})
  }
  for(const key of HOME_SECTION_ORDER)if(!seen.has(key))sections.push({key,visible:true})
  const collections=[],ids=new Set()
  for(const c of (Array.isArray(raw.collections)?raw.collections:COLLECTIONS).slice(0,20)){
    if(!c||typeof c.id!=='string'||!/^[-a-z0-9]{1,60}$/.test(c.id)||ids.has(c.id))continue
    const title=clean(c.title,100),slug=clean(c.slug,80)
    if(!title)continue
    ids.add(c.id)
    collections.push({id:c.id,title,slug,theme:THEMES.includes(c.theme)?c.theme:'sage',appIds:[...new Set((Array.isArray(c.appIds)?c.appIds:[]).filter(id=>typeof id==='string'&&id.length<=80))].slice(0,100)})
  }
  return {sections,collections}
}
export function isWebOnly(app){
  const platforms=appPlatforms(app)
  return platforms.length===1&&platforms[0]==='web'
}
export function collectionApps(collection,apps,categories){
  if(!collection)return []
  if(collection.appIds.length)return collection.appIds.map(id=>apps.find(a=>a.id===id)).filter(Boolean)
  const category=categories.find(c=>c.slug===collection.slug)
  if(!category)return []
  return apps.filter(a=>a.category?.slug===collection.slug||a.categories?.some(x=>x.slug===collection.slug)||category.id&&(a.category_id===category.id||a.category_ids?.includes(category.id)))
}
export function buildHomeLayout(apps,categories, {trending=[],promoted=[],popular=[],newest=[],settings}={}){
  const config=normalizeHomeSettings(settings)
  const visible=new Set(apps.map(a=>a.id))
  const eligible=items=>unique(items.filter(a=>visible.has(a.id)))
  const chosen=eligible(trending)
  const fresh=eligible(newest)
  const recommended=eligible([...promoted,...trending]).filter(a=>a.id!==chosen[0]?.id)
  const collections=config.collections.flatMap(c=>{
    const items=collectionApps(c,apps,categories)
    return items.length?[{...c,items:items.slice(0,3),count:items.length}]:[]
  })
  return {sectionOrder:config.sections.filter(s=>s.visible).map(s=>s.key),featured:chosen[0]||fresh[0]||apps[0]||null,featureChosen:chosen.length>0,
    recommended:recommended.slice(0,6),collections,web:apps.filter(isWebOnly).slice(0,8),popular:eligible(popular).slice(0,5),newest:fresh.slice(0,8)}
}
