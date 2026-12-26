import {safeExternalUrl} from './marketplaceHelpers.js'

// An availability check only. It does not inspect the APK or claim safety.
export async function draftPublicationProblem(links,sources,hostedExists){
  if(!links?.length)return 'أضف منصات التطبيق وروابطها من المحرر أولاً.'
  for(const link of links){
    if(!['android','ios','web'].includes(link.platform))return 'منصة غير صالحة.'
    const url=link.platform==='web'?link.website_url:link.store_url
    if(safeExternalUrl(url))continue
    if(link.platform!=='android')return 'أكمل روابط المنصات قبل النشر.'
    let hasSource=false
    for(const source of (sources||[]).filter(x=>x.platform==='android'&&x.status==='published')){
      if(source.source_type==='external_file'&&safeExternalUrl(source.external_url)){hasSource=true;break}
      if(source.source_type==='hosted_file'&&source.storage_path&&await hostedExists(source.storage_path)){hasSource=true;break}
    }
    if(!hasSource)return 'أضف رابط Google Play أو مصدر APK متاحاً قبل النشر.'
  }
  return null
}
