import {cleanRoute} from './publicRoutes.js'
export const defaults = [
  ['خدمات حكومية','government','🏛️'],['مصارف ومحافظ','finance','💳'],['تسوق','shopping','🛍️'],
  ['توصيل ونقل','delivery','🚚'],['تعليم','education','🎓'],['أخبار وإعلام','news','📰'],
  ['اتصالات','communication','📱'],['خدمات','services','🧰'],['أدوات','tools','⚙️'],['ألعاب','games','🎮']
]
export const platformNames = { android:'Android', ios:'Apple', web:'موقع ويب' }
export const blankForm = () => ({
  name:'', tagline:'', description:'', category_id:'', category_ids:[], icon_url:'', website_url:'',
  original_developer_name:'', screenshots_text:'', slug_override:null, package_id:'', version_name:'', release_notes:'', apk_url:'', apk_file:null,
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
  return routePart.split(/[?&]/)[0] || (!raw&&cleanRoute(currentLocation.pathname,import.meta.env?.BASE_URL||'/')) || 'home'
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

export function normalizeSha256(value) {
  const clean = typeof value === 'string' ? value.trim().toLowerCase().replace(/:/g, '') : ''
  return /^[a-f0-9]{64}$/.test(clean) ? clean : null
}
export function validateApkReview({sha256,signature,note,confirmed}) {
  const hash = normalizeSha256(sha256), signer = normalizeSha256(signature)
  const summary = String(note || '').trim()
  if (!confirmed || !hash || !signer || summary.length < 10 || summary.length > 2000) return null
  return { reviewed_sha256:hash, reviewed_signature_sha256:signer, review_note:summary }
}
export const reportReasons = {
  fake:'تطبيق أو ناشر مزيّف',malware:'اشتباه بملف ضار',broken_link:'رابط تنزيل معطّل',copyright:'انتهاك حقوق الملكية',other:'سبب آخر'
}
export function validateReport(reason,details) {
  if (!Object.hasOwn(reportReasons,reason)) return null
  const description = String(details || '').trim()
  if (description.length > 2000 || (reason === 'other' && !description)) return null
  return { reason, details:description || null }
}
export function publicDeveloperFor(app, directory) {
  return directory.find(d=>d.id===app.developer_id) || null
}
