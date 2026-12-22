export function favoriteIds(rows){
  return [...new Set((rows||[]).map(r=>r?.app_id).filter(id=>typeof id==='string'&&id))]
}
export function changeFavorite(ids,id,saved){
  return saved?[id,...ids.filter(x=>x!==id)]:ids.filter(x=>x!==id)
}
export function favoriteCatalog(ids,apps){
  const catalog=new Map(apps.map(app=>[app.id,app]))
  const items=ids.map(id=>catalog.get(id)).filter(Boolean)
  return {items,unavailable:ids.length-items.length}
}
