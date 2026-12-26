import {safeExternalUrl} from './marketplaceHelpers.js'

export function supportedStoreUrl(value) {
  const url=safeExternalUrl(value)
  if(!url)return false
  const u=new URL(url)
  return u.protocol==='https:'&&!u.port&&((u.hostname==='play.google.com'&&u.pathname==='/store/apps/details'&&!!u.searchParams.get('id'))||(u.hostname==='apps.apple.com'&&u.pathname.includes('/app/')&&/\/id\d+(?:\/|$)/.test(u.pathname)))
}
export function splitImageLinks(text) {
  return String(text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
}
function imageKey(value) {
  const url=safeExternalUrl(value)
  if(!url)return 'invalid:'+value
  const u=new URL(url)
  if(u.hostname==='play-lh.googleusercontent.com')return u.hostname+u.pathname.split('=')[0]
  if(/^is\d+(?:-ssl)?\.mzstatic\.com$/i.test(u.hostname))return 'mzstatic'+u.pathname.replace(/\/\d+x\d+[^/]*\.(?:jpg|jpeg|png|webp)$/i,'')
  return url
}
export function mergeMediaDraft(draft,media,replace=false) {
  const incoming=(Array.isArray(media?.screenshots)?media.screenshots:[]).map(safeExternalUrl).filter(Boolean)
  const prior=splitImageLinks(draft.screenshots_text)
  const combined=replace&&incoming.length?incoming:[...prior,...incoming]
  const seen=new Set()
  const links=combined.filter(url=>{const key=imageKey(url);if(seen.has(key))return false;seen.add(key);return true})
  return {...draft,icon_url:safeExternalUrl(media?.icon_url)||draft.icon_url||'',screenshots_text:links.join('\n')}
}

export const importableTextFields=['name','tagline','description','original_developer_name']
export function mergeStoreText(draft,metadata,selected=[]) {
  const next={...draft}
  for(const field of importableTextFields){
    if(selected.includes(field)&&typeof metadata?.[field]==='string'&&metadata[field].trim())next[field]=metadata[field].trim()
  }
  return next
}
