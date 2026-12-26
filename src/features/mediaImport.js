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
  const icon=safeExternalUrl(media?.icon_url),incomingKeys=new Set(incoming.map(imageKey))
  const marked=[...(draft.imported_media||[]),...links.filter(url=>incomingKeys.has(imageKey(url))).map(safeExternalUrl),...(icon?[icon]:[])].filter(Boolean)
  return {...draft,icon_url:icon||draft.icon_url||'',screenshots_text:links.join('\n'),imported_media:[...new Set(marked)]}
}

export const importableTextFields=['name','tagline','description','original_developer_name']
export function mergeStoreText(draft,metadata,selected=[]) {
  const next={...draft}
  for(const field of importableTextFields){
    if(selected.includes(field)&&typeof metadata?.[field]==='string'&&metadata[field].trim())next[field]=metadata[field].trim()
  }
  return next
}

// The listing URL is a separate explicit selection; do not remove other configured platforms.
export function mergeNewAppStoreDraft(draft,media,selected=[],sourceUrl=''){
  let next=mergeStoreText(draft,media?.metadata,selected)
  if(selected.includes('icon')&&safeExternalUrl(media?.icon_url))next={...next,icon_url:safeExternalUrl(media.icon_url),imported_media:[...new Set([...(next.imported_media||[]),safeExternalUrl(media.icon_url)])]}
  if(selected.includes('screenshots')){
    const merged=mergeMediaDraft(next,{screenshots:media?.screenshots})
    next={...next,screenshots_text:merged.screenshots_text,imported_media:merged.imported_media}
  }
  if(selected.includes('store_link')&&supportedStoreUrl(sourceUrl)){
    const url=new URL(sourceUrl)
    const platform=url.hostname==='play.google.com'?'android':'ios'
    const other=platform==='android'?'ios':'android'
    const platforms={...next.platforms,[platform]:{...next.platforms[platform],enabled:true,store_url:url.href}}
    // The initial empty Android toggle should not block an Apple-only import.
    if(other==='android'&&!platforms.android.store_url&&!next.apk_file&&!next.apk_url)platforms.android={...platforms.android,enabled:false}
    next={...next,platforms}
  }
  if(selected.includes('package_id')){
    // The suggestion is derived separately; it is never used as the APK version.
    next={...next,package_id:typeof media?.metadata?.package_id==='string'?media.metadata.package_id:''}
  }
  return next
}

// Compare original store URLs, not stored compressed previews. Keep existing media references.
function currentImageKey(url,original){return imageKey(original||url)}
export function storeUpdateDiff(draft,media,replace=false){
  const changes=importableTextFields.filter(field=>{
    const value=media?.metadata?.[field]
    return typeof value==='string'&&value.trim()&&value.trim()!==String(draft[field]||'').trim()
  })
  const icon=safeExternalUrl(media?.icon_url)
  if(icon&&(draft.manual_icon||imageKey(icon)!==currentImageKey(draft.icon_url,draft.icon_url===draft.saved_icon_url?draft.saved_icon_original_url:null)))changes.push('icon')
  const existing=splitImageLinks(draft.screenshots_text)
  const byKey=new Map(existing.map(url=>[currentImageKey(url,draft.saved_screenshot_originals?.[url]),url]))
  const incoming=new Map()
  for(const value of media?.screenshots||[]){
    const url=safeExternalUrl(value)
    if(url&&!incoming.has(imageKey(url)))incoming.set(imageKey(url),url)
  }
  const newUrls=[...incoming].filter(([key])=>!byKey.has(key)).map(([,url])=>url)
  const next=replace&&incoming.size?[...incoming].map(([key,url])=>byKey.get(key)||url):[...existing,...newUrls]
  if(next.join('\n')!==existing.join('\n'))changes.push('screenshots')
  return {changes,icon,newUrls,screenshots:next}
}
export function applyStoreUpdate(draft,media,selected=[],replace=false){
  const delta=storeUpdateDiff(draft,media,replace)
  const keys=selected.filter(key=>delta.changes.includes(key))
  let next=mergeStoreText(draft,media?.metadata,keys)
  const imported=new Set(draft.imported_media||[])
  if(keys.includes('icon')){
    next={...next,icon_url:delta.icon,manual_icon:null}
    imported.add(delta.icon)
  }
  if(keys.includes('screenshots')){
    next={...next,screenshots_text:delta.screenshots.join('\n')}
    delta.newUrls.forEach(url=>imported.add(url))
  }
  return {...next,imported_media:[...imported]}
}
export function storeListingKey(value){
  if(!supportedStoreUrl(value))return null
  const u=new URL(value)
  return u.hostname==='play.google.com'?'android:'+u.searchParams.get('id'):'ios:'+u.pathname.match(/\/id(\d+)(?:\/|$)/)[1]
}
