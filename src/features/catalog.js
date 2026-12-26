import {categoryMatches} from './categoryHierarchy.js'
import { normalize, publicName } from './marketplaceHelpers.js'
import { platformMatches } from './devicePlatform.js'

export function searchCatalog(query, apps, categoriesView, developers, {includeApps=true}={}) {
    const q=normalize(query)
    if (q.length<2) return []
    const results=[]
    if(includeApps)filterCatalogApps(apps,{query,categories:categoriesView}).slice(0,6).forEach(a=>results.push({type:'app',title:a.name,subtitle:a.category?.name_ar||'تطبيق',href:'#/app/'+encodeURIComponent(a.slug),icon:'▣'}))
    categoriesView.filter(c=>normalize(c.name_ar).includes(q)).slice(0,3).forEach(c=>results.push({type:'category',title:c.name_ar,subtitle:'تصنيف',href:'#/category/'+c.slug,icon:c.icon||'▦'}))
    developers.filter(d=>normalize(publicName(d)).includes(q)).slice(0,3).forEach(d=>results.push({type:'developer',title:publicName(d),subtitle:'مطور تطبيقات',href:'#/developer-profile/'+d.id,icon:'♙'}))
    if (normalize('متجر تطبيقات سوريا').includes(q) && apps.some(a=>a.listing_source==='admin')) results.push({type:'publisher',title:'متجر تطبيقات سوريا',subtitle:'الناشر · تطبيقات أضافتها الإدارة',href:'#/publisher',icon:'▦'})
    return results.slice(0,9)
}

export function buildHomeSections(apps, categoriesView, popularApps, newApps, trendingApps) {
    const used=new Set(); const sections=[]
    const add=(key,title,subtitle,items)=>{const unique=(items||[]).filter(app=>!used.has(app.id)).slice(0,6);unique.forEach(app=>used.add(app.id));if(unique.length)sections.push({key,title,subtitle,items:unique})}
    add('trending','اختيارات المتجر','تطبيقات اختارتها إدارة المتجر',trendingApps)
    const government=categoriesView.find(c=>c.slug==='government'||c.name_ar.includes('حكومي'))
    const communication=categoriesView.find(c=>c.slug==='communication'||c.name_ar.includes('اتصالات'))
    if(government)add('government','تطبيقات حكومية','الخدمات والمنصات الرسمية',apps.filter(a=>(a.category_ids||[]).includes(government.id)||a.category_id===government.id))
    add('popular','الأكثر نقرًا على التنزيل','بحسب نقرات التنزيل المسجلة، لا التثبيتات',popularApps)
    if(communication)add('communication','تطبيقات الاتصالات والشبكة','الاتصالات والخدمات الرقمية',apps.filter(a=>(a.category_ids||[]).includes(communication.id)||a.category_id===communication.id))
    categoriesView.filter(c=>c.id!==government?.id&&c.id!==communication?.id).forEach(c=>add(c.slug,c.name_ar,'تطبيقات ضمن هذا المجال',apps.filter(a=>(a.category_ids||[]).includes(c.id)||a.category_id===c.id)))
    add('new','أُضيفت حديثاً','أحدث التطبيقات المنشورة',newApps)
    return sections
}

// Search each word across the public catalog; prioritize a close name match.
export function filterCatalogApps(apps, {query='',category='all',platform='all',device='all',sort='relevance',counts={},categories=[]} = {}) {
    const searchText=value=>normalize(String(value||'').normalize('NFKC')).replace(/ـ/g,'').replace(/\s+/g,' ')
    const q=searchText(query), words=q.split(/\s+/).filter(Boolean)
    const matches=(field,word)=>field.includes(word)||(word.startsWith('ال')&&word.length>=5&&field.includes(word.slice(2)))
    const ranked=apps.filter(a=>{
        if(category!=='all' && !categoryMatches(a,category,categories))return false
        if(!platformMatches(appPlatforms(a),platform,device))return false
        const fields=[a.name,a.tagline,a.description,a.original_developer_name,a.developer?.full_name,a.developer?.organization_name,a.category?.name_ar,...(a.categories||[]).map(c=>c.name_ar),...categories.filter(c=>categoryMatches(a,c.slug,categories)).map(c=>c.name_ar)].map(searchText)
        return words.every(word=>fields.some(f=>matches(f,word)))
    }).map((app,index)=>{
        const name=searchText(app.name)
        return {app,index,score:!q?0:name===q?4:name.startsWith(q)?3:name.includes(q)?2:words.every(w=>matches(name,w))?1:0}
    })
    ranked.sort((a,b)=>{
        if(sort==='name')return a.app.name.localeCompare(b.app.name,'ar')||a.index-b.index
        if(sort==='new')return (Date.parse(b.app.created_at)||0)-(Date.parse(a.app.created_at)||0)||a.index-b.index
        if(sort==='popular')return (counts[b.app.id]||0)-(counts[a.app.id]||0)||a.index-b.index
        return b.score-a.score||a.index-b.index
    })
    return ranked.map(x=>x.app)
}

export function appPlatforms(app) {
    const platforms=(app.app_platforms||[]).map(p=>p.platform)
    return [...new Set((platforms.length?platforms:[app.platform]).filter(p=>['android','ios','web'].includes(p)))]
}

export function browseQuery(route) {
    if(!route.startsWith('search/'))return ''
    try{return decodeURIComponent(route.slice(7))}catch{return ''}
}

export function browsePath(query) {
    const q=String(query||'').trim()
    return q?'#/search/'+encodeURIComponent(q):'#/browse'
}

// Scoped lists must not advertise categories that are absent from their own results.
export function catalogSearchScope(scope, apps, categories) {
    const labels={category:'هذا التصنيف',group:'هذه المجموعة',section:'هذا القسم',web:'خدمات الويب',publisher:'تطبيقات هذا الناشر'}
    const label=labels[scope]||''
    if(!label)return {label:'',categories,showCategory:true,showPlatform:true,showDirectory:true}
    const available=categories.filter(c=>apps.some(a=>categoryMatches(a,c.slug,categories)))
    return {label,categories:available,showCategory:scope!=='category'&&available.length>1,showPlatform:scope!=='web',showDirectory:false}
}
