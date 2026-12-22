export function appNameKey(name){
  return String(name||'').normalize('NFKC').toLowerCase().replace(/[أإآ]/g,'ا').replace(/[ً-ْـ]/g,'').trim().replace(/\s+/gu,' ')
}
export function findDuplicateApp(name,apps,exceptId=null){
  const key=appNameKey(name)
  return key?apps.find(a=>a.id!==exceptId&&a.status!=='archived'&&appNameKey(a.name)===key):undefined
}
export function duplicateAppError(error){return error?.code==='23505'&&String(error.message||'').includes('app_name_conflict')}
