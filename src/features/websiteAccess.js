import {safeExternalUrl} from './marketplaceHelpers.js'
import {buildDownloadOptions} from './downloadOptions.js'
import {isWebOnly} from './homeLayout.js'

// Prefer the explicitly registered website platform, then the listing URL,
// and finally a published, external web source. Never use a mobile source.
export function websiteAccess(app){
  if(!app||!isWebOnly(app))return null
  const preferred=buildDownloadOptions(app).find(g=>g.platform==='web')?.options.find(o=>o.key===app.primary_download_key)
  if(preferred?.url)return {url:preferred.url,host:new URL(preferred.url).hostname,source:preferred.source||null}
  const candidates=(app.app_platforms||[]).filter(p=>p.platform==='web').flatMap(p=>[p.website_url,p.store_url])
  candidates.push(app.website_url)
  for(const candidate of candidates){
    const url=safeExternalUrl(candidate)
    if(url)return {url,host:new URL(url).hostname,source:null}
  }
  for(const source of app.app_download_sources||[]){
    if(source.platform!=='web'||source.status!=='published'||source.storage_path)continue
    const url=safeExternalUrl(source.external_url)
    if(url)return {url,host:new URL(url).hostname,source}
  }
  return null
}
