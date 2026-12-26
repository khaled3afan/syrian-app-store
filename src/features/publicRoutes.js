// GitHub Pages retains hash URLs. Cloudflare's root deployment supports clean URLs.
export function cleanRoute(pathname,base='/'){
  if(!pathname?.startsWith(base))return null
  const path=pathname.slice(base.length).replace(/\/$/,'')
  return /^(app|category)\/[^/]+$/.test(path)?path:null
}
export function publicAppUrl(slug,location,base){
  const url=new URL(location.href)
  const root=base|| (url.pathname.startsWith('/syrian-app-store/')?'/syrian-app-store/':'/')
  url.pathname=root;url.search='';url.hash=''
  if(root==='/')url.pathname='/app/'+encodeURIComponent(slug)
  else url.hash='/app/'+encodeURIComponent(slug)
  return url.href
}
