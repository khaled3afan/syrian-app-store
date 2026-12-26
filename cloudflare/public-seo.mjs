const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const plain=value=>String(value??'').replace(/\s+/g,' ').trim()
const name='متجر تطبيقات سوريا'
const headers={'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8'}
function indexable(env,url){
  try{return new URL(env.PUBLIC_SITE_URL).origin===url.origin&&new URL(env.PUBLIC_SITE_URL).pathname==='/'}catch{return false}
}
function imageUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}}
const href=(kind,slug)=>'/'+kind+'/'+encodeURIComponent(slug)
function render(html,{title,description,url,image,content,index}){
  const tags='<meta name="robots" content="'+(index?'index,follow':'noindex,follow')+'"><meta name="description" content="'+escape(description)+'"><meta property="og:title" content="'+escape(title)+'"><meta property="og:description" content="'+escape(description)+'"><meta property="og:type" content="website"><meta property="og:url" content="'+escape(url)+'"><link rel="canonical" href="'+escape(url)+'">'+(image?'<meta property="og:image" content="'+escape(image)+'">':'')+'<meta name="twitter:card" content="summary">'
  return html.replace(/<title>[\s\S]*?<\/title>/i,()=>'<title>'+escape(title)+'</title>').replace(/<meta\s+(?:name="description"|property="og:[^"]+")[^>]*>/gi,'').replace('</head>',()=>tags+'</head>').replace('<div id="root"></div>',()=>'<div id="root">'+content+'</div>')
}
async function query(env,table,params,fetcher){
  if(!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)throw Error('missing public database configuration')
  const url=new URL('/rest/v1/'+table,env.SUPABASE_URL)
  if(url.protocol!=='https:')throw Error('invalid database URL')
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,value)
  const response=await fetcher(url,{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Accept:'application/json'},signal:AbortSignal.timeout(8000)})
  if(!response.ok)throw Error('public query failed')
  const rows=await response.json()
  if(!Array.isArray(rows))throw Error('invalid public response')
  return rows
}
async function allSlugs(env,table,filter,fetcher){
  const out=[]
  for(let offset=0;offset<49000;offset+=500){
    const rows=await query(env,table,{select:'slug',...filter,order:'slug.asc',limit:'500',offset:String(offset)},fetcher)
    out.push(...rows.map(x=>x.slug))
    if(rows.length<500)break
  }
  return out
}
export async function publicSeo(request,env,fetcher=fetch){
  const url=new URL(request.url),index=indexable(env,url)
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405})
  const respond=(body,status=200,extra={})=>new Response(request.method==='HEAD'?null:body,{status,headers:{...headers,...extra,...(!index||status!==200?{'X-Robots-Tag':'noindex'}:{})}})
  if(url.pathname==='/robots.txt')return respond(index?'User-agent: *\nAllow: /\nSitemap: '+url.origin+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n',200,{'Content-Type':'text/plain; charset=utf-8'})
  if(url.pathname==='/sitemap.xml'){
    if(!index)return respond('Not found',404)
    try{
      const [apps,categories]=await Promise.all([allSlugs(env,'apps',{status:'eq.published'},fetcher),allSlugs(env,'categories',{is_active:'eq.true'},fetcher)])
      const urls=['/',...apps.map(s=>href('app',s)),...categories.map(s=>href('category',s))].slice(0,50000)
      return respond('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(p=>'<url><loc>'+escape(url.origin+p)+'</loc></url>').join('')+'</urlset>',200,{'Content-Type':'application/xml; charset=utf-8'})
    }catch{return respond('Sitemap temporarily unavailable',503)}
  }
  const match=url.pathname.match(/^\/(app|category)\/([^/]+)\/?$/)
  if(!match)return respond('Not found',404)
  let slug
  try{slug=decodeURIComponent(match[2]);if(!slug||slug.length>200||slug.includes('/'))throw Error()}catch{return respond('Not found',404)}
  try{
    const asset=await env.ASSETS.fetch(new URL('/',url))
    if(!asset.ok)throw Error('asset unavailable')
    const html=await asset.text()
    const kind=match[1],canonical=url.origin+href(kind,slug)
    let row,content,title,description,image
    if(kind==='app'){
      ;[row]=await query(env,'apps',{select:'name,slug,tagline,description,icon_url',status:'eq.published',slug:'eq.'+slug,limit:'1'},fetcher)
      if(row){
        title=row.name+' | '+name;description=plain(row.tagline||row.description||name).slice(0,170);image=imageUrl(row.icon_url)
        content='<main dir="rtl"><a href="/">'+name+'</a><h1>'+escape(row.name)+'</h1><p>'+escape(row.tagline)+'</p><p>'+escape(row.description)+'</p></main>'
      }
    }else{
      ;[row]=await query(env,'categories',{select:'id,name_ar,slug',is_active:'eq.true',slug:'eq.'+slug,limit:'1'},fetcher)
      if(row){
        const apps=await query(env,'apps',{select:'name,slug',status:'eq.published',category_id:'eq.'+row.id,order:'name.asc',limit:'100'},fetcher)
        title=row.name_ar+' | '+name;description='اكتشف التطبيقات والخدمات في تصنيف '+row.name_ar
        content='<main dir="rtl"><a href="/">'+name+'</a><h1>'+escape(row.name_ar)+'</h1><p>'+escape(description)+'</p><ul>'+apps.map(a=>'<li><a href="'+escape(href('app',a.slug))+'">'+escape(a.name)+'</a></li>').join('')+'</ul></main>'
      }
    }
    return respond(render(html,{title:title||'الصفحة غير موجودة | '+name,description:description||'الصفحة غير متاحة',url:canonical,image,content:content||'<main><h1>الصفحة غير موجودة</h1><a href="/">العودة للمتجر</a></main>',index:index&&!!row}),row?200:404)
  }catch{return respond('الخدمة غير متاحة مؤقتاً. حاول لاحقاً.',503)}
}
