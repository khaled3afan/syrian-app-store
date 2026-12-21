// Shared layout configuration for the storefront; distinct sections may overlap.
export const HOME_SECTION_ORDER=['featured','categories','recommended','collections','popular','new']
export const COLLECTIONS=[
  {slug:'government',title:'أنجز معاملاتك الحكومية',description:'الخدمات والمعاملات الرسمية',theme:'sage'},
  {slug:'finance',title:'أدر أموالك من هاتفك',description:'المصارف والمحافظ الرقمية',theme:'sand'},
  {slug:'education',title:'تعلّم وطوّر مهاراتك',description:'تطبيقات للطلاب والتعلّم',theme:'lilac'},
  {slug:'communication',title:'ابقَ على اتصال',description:'الاتصالات والخدمات الرقمية',theme:'blue'},
  {slug:'health',title:'اعتنِ بصحتك',description:'الخدمات والتطبيقات الصحية',theme:'rose'}
]
const unique=items=>[...new Map(items.map(a=>[a.id,a])).values()]
export function buildHomeLayout(apps,categories, {trending=[],promoted=[],popular=[],newest=[]}={}){
  const visible=new Set(apps.map(a=>a.id))
  const eligible=items=>unique(items.filter(a=>visible.has(a.id)))
  const chosen=eligible(trending)
  const fresh=eligible(newest)
  const recommended=eligible([...promoted,...trending]).filter(a=>a.id!==chosen[0]?.id)
  const collections=COLLECTIONS.flatMap(c=>{
    const category=categories.find(x=>x.slug===c.slug)
    if(!category)return []
    const items=apps.filter(a=>a.category?.slug===c.slug||a.categories?.some(x=>x.slug===c.slug)||category.id&&(a.category_id===category.id||a.category_ids?.includes(category.id)))
    return items.length?[{...c,items:items.slice(0,3),count:items.length}]:[]
  })
  return {featured:chosen[0]||fresh[0]||apps[0]||null,featureChosen:chosen.length>0,
    recommended:recommended.slice(0,6),collections,popular:eligible(popular).slice(0,5),newest:fresh.slice(0,8)}
}
