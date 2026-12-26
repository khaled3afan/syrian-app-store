export const rootCategories=categories=>categories.filter(c=>!c.parent_id)
export const childCategories=(categories,id)=>id?categories.filter(c=>c.parent_id===id):[]
export function categoryMatches(app,slug,categories=[]){
  const category=categories.find(c=>c.slug===slug)
  const targets=category?[category,...childCategories(categories,category.id)]:[{slug}]
  return targets.some(c=>app.category?.slug===c.slug||app.categories?.some(x=>x.slug===c.slug)||!!c.id&&(app.category_id===c.id||app.category_ids?.includes(c.id)))
}
export function categoryLabel(category,categories){
  const parent=categories.find(c=>c.id===category.parent_id)
  return parent?parent.name_ar+' / '+category.name_ar:category.name_ar
}
export function reorderSections(sections,fromKey,toKey){
  const from=sections.findIndex(s=>s.key===fromKey),to=sections.findIndex(s=>s.key===toKey)
  if(from<0||to<0||from===to)return sections
  const next=[...sections]
  next.splice(to,0,next.splice(from,1)[0])
  return next
}
