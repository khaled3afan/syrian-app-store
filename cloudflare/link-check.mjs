// Only known public providers are contacted by the server. Never follow redirects.
export function trustedLink(value){
  if(typeof value!=='string'||value.length>2048)return null
  try{
    const u=new URL(value)
    if(u.protocol!=='https:'||u.port||u.username||u.password)return null
    const host=u.hostname,path=u.pathname
    if(!(
      (host==='play.google.com'&&path==='/store/apps/details'&&/^[a-zA-Z0-9_.]+$/.test(u.searchParams.get('id')||''))||
      (host==='apps.apple.com'&&/^\/[a-z]{2}\/(?:app)\/.+\/id\d+\/?$/i.test(path))||
      (['t.me','telegram.me'].includes(host)&&/^\/(?:[a-zA-Z0-9_]+|\+[a-zA-Z0-9_-]+)(?:\/\d+)?\/?$/.test(path))||
      (host==='github.com'&&/^\/[\w.-]+\/[\w.-]+\/releases\/(?:latest|tag\/[^/]+|download\/[^/]+\/[^/]+|latest\/download\/[^/]+)\/?$/.test(path))
    ))return null
    u.hash=''
    return u.href
  }catch{return null}
}
export function classifyLink(status){
  if(status>=200&&status<300)return 'responsive'
  if([404,410].includes(status))return 'not_found'
  if(status>=300&&status<400)return 'redirect'
  if([401,403,429].includes(status))return 'restricted'
  return 'unknown'
}
export async function checkTrustedLink(value,fetcher=fetch){
  const url=trustedLink(value)
  if(!url)return {state:'manual'}
  try{
    const r=await fetcher(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(7000)})
    return {state:classifyLink(r.status),status:r.status}
  }catch{return {state:'unknown'}}
}
