// Device detection is a presentation hint, never an authorization or security check.
const VALID = ['auto','all','android','ios','web']
const STORAGE_KEY='syrian-app-store-platform'
export function detectDevicePlatform(nav=globalThis.navigator){
  const ua=String(nav?.userAgent||'')
  const hint=String(nav?.userAgentData?.platform||'')
  if(/android/i.test(hint)||/android/i.test(ua))return 'android'
  if(/^(ios|ipados)$/i.test(hint)||/iPhone|iPad|iPod/i.test(ua))return 'ios'
  // iPadOS can advertise itself as a Mac when requesting desktop sites.
  if((/Mac/i.test(hint)||/Mac/i.test(nav?.platform||'')||/Macintosh/i.test(ua))&&Number(nav?.maxTouchPoints)>1)return 'ios'
  return 'all'
}
export function normalizePlatformPreference(value){return VALID.includes(value)?value:'auto'}
export function readPlatformPreference(storage){
  try{return normalizePlatformPreference((storage??globalThis.localStorage)?.getItem(STORAGE_KEY))}catch{return 'auto'}
}
export function savePlatformPreference(value,storage){
  try{(storage??globalThis.localStorage)?.setItem(STORAGE_KEY,normalizePlatformPreference(value))}catch{/* private browsing/storage restrictions */}
}
export function allowedPlatforms(preference='auto',device='all'){
  const value=normalizePlatformPreference(preference)
  if(value==='all'||(value==='auto'&&!['android','ios'].includes(device)))return null
  return value==='auto'?[device,'web']:[value]
}
export function platformMatches(platforms,preference='auto',device='all'){
  const allowed=allowedPlatforms(preference,device)
  return !allowed||platforms.some(p=>allowed.includes(p))
}
export function preferenceLabel(device){
  return device==='android'?'تلقائي (Android والويب)':device==='ios'?'تلقائي (iPhone وiPad والويب)':'تلقائي (جميع المنصات)'
}
export function splitPlatformItems(items,preference='auto',device='all'){
  const allowed=allowedPlatforms(preference,device)
  const ordered=[...items].sort((a,b)=>{
    const rank=p=>p===device?0:p==='web'?1:2
    return rank(a.platform)-rank(b.platform)
  })
  return {primary:allowed?ordered.filter(x=>allowed.includes(x.platform)):ordered,others:allowed?ordered.filter(x=>!allowed.includes(x.platform)):[]}
}
