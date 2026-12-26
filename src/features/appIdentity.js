export function appNameKey(name){
  return String(name||'').normalize('NFKC').toLowerCase().replace(/[أإآ]/g,'ا').replace(/[ً-ْـ]/g,'').trim().replace(/\s+/gu,' ')
}
export function findDuplicateApp(name,apps,exceptId=null){
  const key=appNameKey(name)
  return key?apps.find(a=>a.id!==exceptId&&a.status!=='archived'&&appNameKey(a.name)===key):undefined
}
export function duplicateAppError(error){return error?.code==='23505'&&String(error.message||'').includes('app_name_conflict')}

// Newly created administrative listings get a stable, readable URL.
// Existing slugs are never normalized or changed by this helper.
export function validAppSlug(value){
  return typeof value==='string'&&value.length<=160&&/^[a-z0-9\u0621-\u064a][a-z0-9_\u0621-\u064a]*(?:[.-][a-z0-9\u0621-\u064a][a-z0-9_\u0621-\u064a]*)*$/u.test(value)
}
export function suggestedAppSlug(name,packageId=''){
  const id=String(packageId||'').trim().toLowerCase()
  if(/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(id)&&id.length<=160)return id
  return String(name||'').normalize('NFKC').toLowerCase().replace(/[ً-ْـ]/g,'')
    .replace(/[^a-z0-9\u0621-\u064a]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,160).replace(/-+$/,'')
}
export function slugConflict(value,apps,exceptId=null){
  return apps.some(a=>a.id!==exceptId&&typeof a.slug==='string'&&a.slug.toLowerCase()===value.toLowerCase())
}
