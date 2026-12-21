import { normalize, publicName } from './marketplaceHelpers.js'

export function searchCatalog(query, apps, categoriesView, developers) {
    const q=normalize(query)
    if (q.length<2) return []
    const results=[]
    apps.filter(a=>[a.name,a.tagline,a.description,a.original_developer_name,a.developer?.full_name,a.developer?.organization_name].some(v=>normalize(v).includes(q))).slice(0,6).forEach(a=>results.push({type:'app',title:a.name,subtitle:a.category?.name_ar||'تطبيق',href:'#/app/'+encodeURIComponent(a.slug),icon:'▣'}))
    categoriesView.filter(c=>normalize(c.name_ar).includes(q)).slice(0,3).forEach(c=>results.push({type:'category',title:c.name_ar,subtitle:'تصنيف',href:'#/category/'+c.slug,icon:c.icon||'▦'}))
    developers.filter(d=>normalize(publicName(d)).includes(q)).slice(0,3).forEach(d=>results.push({type:'developer',title:publicName(d),subtitle:'مطور تطبيقات',href:'#/developer-profile/'+d.id,icon:'♙'}))
    if ('متجر تطبيقات سوريا'.includes(q) && apps.some(a=>a.listing_source==='admin')) results.push({type:'publisher',title:'متجر تطبيقات سوريا',subtitle:'الناشر · تطبيقات أضافتها الإدارة',href:'#/publisher',icon:'▦'})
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
