export const defaults = [
  ['خدمات حكومية','government','🏛️'],['مصارف ومحافظ','finance','💳'],['تسوق','shopping','🛍️'],
  ['توصيل ونقل','delivery','🚚'],['تعليم','education','🎓'],['أخبار وإعلام','news','📰'],
  ['اتصالات','communication','📱'],['خدمات','services','🧰'],['أدوات','tools','⚙️'],['ألعاب','games','🎮']
]
export const platformNames = { android:'Android', ios:'Apple', web:'موقع ويب' }
export const blankForm = () => ({
  name:'', tagline:'', description:'', category_id:'', category_ids:[], icon_url:'', website_url:'',
  original_developer_name:'', version_name:'1.0', release_notes:'', apk_url:'', apk_file:null,
  platforms:{
    android:{enabled:true,store_url:''},
    ios:{enabled:false,store_url:''},
    web:{enabled:false,website_url:''}
  }
})
export const slug = s => s.toLowerCase().trim().replace(/[^a-z0-9\u0600-\u06ff]+/g,'-').replace(/^-|-$/g,'')
export const initials = s => (s || '؟').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('')
export const normalize = s => String(s || '').toLocaleLowerCase('ar').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/[ً-ْ]/g,'').trim()
export const publicName = d => d?.organization_name || d?.full_name || 'مطور التطبيق'
export const readAppRoute = (currentLocation = globalThis.location) => {
  const raw = currentLocation.hash || ''
  const authText = currentLocation.search + '&' + raw
  const isRecoveryCallback = /(?:^|[&#?])type=recovery(?:&|$)/i.test(authText)
  const isExpiredRecovery = /error_code=otp_expired/i.test(authText) || (/error=access_denied/i.test(authText) && /type=recovery/i.test(authText))
  if (isRecoveryCallback || isExpiredRecovery || raw.includes('#/reset-password')) return 'reset-password'
  const routePart = raw.split('#')[1]?.replace(/^\/?/, '') || ''
  return routePart.split(/[?&]/)[0] || 'home'
}


// Downloads and external navigation must use ordinary web URLs.
export function safeExternalUrl(value) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value.trim())
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
    return url.href
  } catch {
    return null
  }
}
