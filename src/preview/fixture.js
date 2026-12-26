// Synthetic examples only. This module is excluded from the normal build.
const stamp='2026-12-20T10:00:00Z'
export const categories=[
 ['finance','مصارف ومحافظ','💳'],['wallet','محافظ إلكترونية','👛','finance'],
 ['government','خدمات حكومية','🏛️'],['education','تعليم','🎓'],['communication','اتصالات','📱'],
 ['shopping','تسوق','🛍️'],['delivery','توصيل ونقل','🚚'],['tools','أدوات','⚙️']
].map(([slug,name_ar,icon,parent],i)=>({id:'category-'+slug,slug,name_ar,icon,parent_id:parent?'category-'+parent:null,is_active:true,sort_order:i}))
const samples=[
 ['demo-wallet','محفظتي التجريبية','إدارة المصروفات والتحويلات','wallet','android','ios'],
 ['demo-services','خدمات المواطن','دليل المعاملات والخدمات','government','web'],
 ['demo-learn','خطوة للتعلّم','دروس ومهارات رقمية','education','android','web'],
 ['demo-chat','تواصل','دليل خدمات التواصل','communication','android','ios'],
 ['demo-market','سوق الحي','تسوّق من المتاجر القريبة','shopping','android'],
 ['demo-move','درب','دليل التنقل والمواصلات','delivery','android'],
 ['demo-notes','مفكرة روزنامة','نظّم مهامك وملاحظاتك','tools','ios'],
 ['demo-calc','حاسبة يومية','أداة حسابية سريعة','tools','web'],
 ['demo-draft','تطبيق مسودة','مثال لمسودة غير منشورة','tools','android'],
 ['demo-pending','تطبيق ينتظر المراجعة','مثال لطلب مطور جديد','education','android']
]
export const demoUser={id:'demo-administrator',email:'admin@preview.invalid',user_metadata:{full_name:'مدير المعاينة'}}
export function createFixture(){
 const apps=samples.map(([slug,name,tagline,cat,...platforms],i)=>({
  id:'app-'+slug,slug,name,tagline,description:tagline+'. هذه بيانات اصطناعية لتجربة تصميم متجر تطبيقات سوريا ووظائفه؛ لا يمثل هذا الإدراج تطبيقاً حقيقياً.',
  category_id:'category-'+cat,listing_source:'admin',original_developer_name:'ناشر تجريبي',platform:platforms[0],status:i===8?'draft':i===9?'pending':'published',
  is_featured:i===0,created_at:new Date(Date.parse(stamp)-i*86400000).toISOString(),updated_at:stamp,related_app_ids:i===0?['app-demo-calc']:[],submitted_by:demoUser.id
 }))
 const app_platforms=samples.flatMap(([slug,,,,...platforms])=>platforms.map(platform=>({id:slug+'-'+platform,app_id:'app-'+slug,platform,store_url:platform==='web'?null:'https://example.invalid/store',website_url:platform==='web'?'https://example.invalid/':null})))
 return {apps,categories:structuredClone(categories),app_platforms,app_categories:apps.map(a=>({app_id:a.id,category_id:a.category_id})),app_download_sources:[],app_versions:[],app_screenshots:[],app_tags:[],tags:[{id:'demo-tag',name:'تطبيق سوري',slug:'syrian',is_active:true,created_at:stamp}],developer_directory:[],developers:[],profiles:[{id:demoUser.id,full_name:'مدير المعاينة',role:'admin',created_at:stamp}],store_staff:[],store_home_settings:[{id:1,config:{}}],promoted_apps:[{id:'demo-promo',app_id:apps[2].id,placement:'trending',sort_order:0,is_active:true}],app_download_events:apps.slice(0,6).flatMap((a,i)=>Array.from({length:8-i},()=>({app_id:a.id}))),app_reports:[{id:'demo-report',app_id:apps[0].id,reason:'broken_link',details:'بلاغ اصطناعي لاختبار لوحة الإدارة',status:'open',created_at:stamp}],app_change_requests:[],app_transfer_requests:[],favorites:[],admin_activity:[]}
}
