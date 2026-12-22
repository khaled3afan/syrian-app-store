import {appPlatforms} from './catalog.js'

export const HOME_SECTION_ORDER=['featured','categories','recommended','collections','web','popular','new']
export const SECTION_LABELS={featured:'البطاقة المميزة',categories:'التصنيفات',recommended:'تطبيقات مختارة',collections:'مجموعات حسب الاحتياج',web:'خدمات الويب فقط',popular:'الأكثر رواجاً',new:'أضيف حديثاً'}
export const HOME_LAYOUTS={grid:'شبكة مربعات',list:'قائمة',shelf:'شريط أفقي قابل للتمرير',ranked:'قائمة مرقّمة'}
export const HOME_DEFAULT_LAYOUTS={recommended:'grid',web:'shelf',popular:'ranked',new:'shelf'}
export const HOME_SOURCES={manual:'تطبيقات مختارة يدوياً',category:'تصنيف محدد',all:'جميع التطبيقات',new:'الأحدث',popular:'الأكثر رواجاً',recommended:'ترشيحات المتجر',web:'خدمات الويب فقط'}
export const MAX_CUSTOM_SECTIONS=12
const isCustomKey=key=>typeof key==='string'&&/^custom-[a-z0-9-]{1,53}$/.test(key)
const idsFrom=(value,max=50)=>[...new Set((Array.isArray(value)?value:[]).filter(id=>typeof id==='string'&&id.length>0&&id.length<=80))].slice(0,max)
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
  let customCount=0
  for(const s of Array.isArray(raw.sections)?raw.sections:[]){
    if(!s||seen.has(s.key))continue
    if(HOME_SECTION_ORDER.includes(s.key)){
      const section={key:s.key,visible:s.visible!==false}
      if(HOME_DEFAULT_LAYOUTS[s.key]&&Object.hasOwn(HOME_LAYOUTS,s.layout))section.layout=s.layout
      sections.push(section);seen.add(s.key)
    }else if(isCustomKey(s.key)&&customCount<MAX_CUSTOM_SECTIONS){
      const title=clean(s.title,100)
      if(!title)continue
      const source=Object.hasOwn(HOME_SOURCES,s.source)?s.source:'manual'
      sections.push({key:s.key,visible:s.visible!==false,title,description:clean(s.description,160),source,
        slug:source==='category'?clean(s.slug,80):'',appIds:source==='manual'?idsFrom(s.appIds):[],
        layout:Object.hasOwn(HOME_LAYOUTS,s.layout)?s.layout:'grid',limit:[4,6,8,12].includes(s.limit)?s.limit:6})
      seen.add(s.key);customCount++
    }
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
export function customSectionApps(section,apps,categories,{trending=[],promoted=[],popular=[],newest=[]}={}){
  if(!section)return []
  const eligible=new Set(apps.map(a=>a.id))
  const keep=items=>unique(items.filter(a=>eligible.has(a.id)))
  switch(section.source){
    case 'manual':return section.appIds.map(id=>apps.find(a=>a.id===id)).filter(Boolean)
    case 'category':return collectionApps({...section,appIds:[]},apps,categories)
    case 'all':return apps
    case 'new':return keep(newest)
    case 'popular':return keep(popular)
    case 'recommended':return keep([...promoted,...trending])
    case 'web':return apps.filter(isWebOnly)
    default:return []
  }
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
  const sectionLayouts={...HOME_DEFAULT_LAYOUTS,...Object.fromEntries(config.sections.filter(s=>s.layout&&HOME_SECTION_ORDER.includes(s.key)).map(s=>[s.key,s.layout]))}
  const customSections=config.sections.filter(s=>s.visible&&isCustomKey(s.key)).map(s=>({...s,items:customSectionApps(s,apps,categories,{trending,promoted,popular,newest}).slice(0,s.limit)}))
  return {sectionLayouts,customSections,sectionOrder:config.sections.filter(s=>s.visible).map(s=>s.key),featured:chosen[0]||fresh[0]||apps[0]||null,featureChosen:chosen.length>0,
    recommended:recommended.slice(0,6),collections,web:apps.filter(isWebOnly).slice(0,8),popular:eligible(popular).slice(0,5),newest:fresh.slice(0,8)}
}
