import {r2Request} from './apkStorage.js'
import {safeExternalUrl,platformNames} from './marketplaceHelpers.js'
import {trustedLink,classifyLink} from '../../cloudflare/link-check.mjs'

export function externalLinkList(config,rows){
  const links=new Map()
  function add(value,label){
    const url=safeExternalUrl(value)
    if(url&&!links.has(url))links.set(url,{url,label})
  }
  for(const p of config?.app_platforms||[]){
    add(p.store_url,'المتجر الرسمي · '+(platformNames[p.platform]||p.platform))
    add(p.website_url,'الموقع · '+(platformNames[p.platform]||p.platform))
  }
  add(config?.website_url,'الموقع الرسمي')
  for(const s of rows||[])if(s.status!=='archived'&&s.source_type==='external_file')add(s.external_url,s.label||'رابط تنزيل خارجي')
  return [...links.values()]
}
// Unknown publishers stay manual, avoiding a server fetch proxy or requests into local networks.
export async function verifyExternalLink(client,url,request=r2Request){
  if(!trustedLink(url))return {state:'manual'}
  try{
    const result=await request(client,'/check-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url}),signal:AbortSignal.timeout(12000)})
    if(Number.isInteger(result.status))return {state:classifyLink(result.status),status:result.status}
    return {state:result.state==='manual'?'manual':'unknown'}
  }catch{return {state:'unknown'}}
}
export const linkCheckLabels={
  responsive:'استجاب الرابط',
  not_found:'أعاد الخادم نتيجة غير موجود',
  redirect:'إعادة توجيه — تحقق يدويًا من الوجهة',
  restricted:'الخادم قيّد الوصول',
  unknown:'تعذر التحقق آليًا',
  manual:'يتطلب تحققًا يدويًا'
}
