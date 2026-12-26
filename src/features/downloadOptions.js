import {safeExternalUrl} from './marketplaceHelpers.js'
import {splitPlatformItems} from './devicePlatform.js'
const VALID=['android','ios','web']
function storeLabel(url,platform){
  const host=new URL(url).hostname
  if(platform==='android'&&host==='play.google.com')return 'Google Play'
  if(platform==='ios'&&host==='apps.apple.com')return 'App Store'
  return platform==='web'?'فتح الموقع':'رابط المتجر'
}
export function buildDownloadOptions(app){
  const groups=new Map()
  const add=(platform,option)=>{
    if(!VALID.includes(platform))return
    if(!groups.has(platform))groups.set(platform,{platform,options:[]})
    const list=groups.get(platform).options
    if(!list.some(o=>option.url&&o.url===option.url||option.source?.id&&o.source?.id===option.source.id))list.push(option)
  }
  for(const row of app?.app_platforms||[]){
    const store=safeExternalUrl(row.store_url),website=safeExternalUrl(row.website_url)
    if(store)add(row.platform,{key:'store:'+row.platform,kind:'external',url:store,label:storeLabel(store,row.platform)})
    if(website)add(row.platform,{key:'website:'+row.platform,kind:'external',url:website,label:'زيارة الموقع'})
  }
  for(const s of app?.app_download_sources||[]){
    if(s.status!=='published')continue
    const hosted=s.source_type==='hosted_file'&&s.storage_path&&s.platform==='android'
    const url=safeExternalUrl(s.external_url)
    if(!hosted&&!url)continue
    add(s.platform,{key:'source:'+s.id,kind:hosted?'apk':'external',url:hosted?null:url,source:s,label:s.label||(hosted?'تحميل ملف APK مباشر':s.platform==='android'?'تنزيل APK (رابط خارجي)':'رابط تنزيل خارجي'),version:s.version_name})
  }
  for(const group of groups.values()){
    group.options.sort((a,b)=>Number(b.key===app?.primary_download_key)-Number(a.key===app?.primary_download_key))
  }
  return [...groups.values()]
}
export function downloadGroups(app,preference,device){
  const groups=splitPlatformItems(buildDownloadOptions(app),preference,device)
  groups.primary.sort((a,b)=>Number(b.options[0]?.key===app?.primary_download_key)-Number(a.options[0]?.key===app?.primary_download_key))
  return groups
}

export function mainDownloadOption(app,preference,device){
  const {primary}=downloadGroups(app,preference,device)
  const chosen=primary.find(g=>g.options[0]?.key===app?.primary_download_key)
  const group=chosen||primary[0]
  return group?{...group.options[0],platform:group.platform}:null
}
