import {createFixture,demoUser} from './fixture.js'
const unavailable='هذه العملية غير متاحة في المعاينة الاصطناعية؛ لا يتم الاتصال بالخدمة الفعلية.'
const ok=(data=null)=>({data,error:null})
const fail=(message=unavailable)=>({data:null,error:{message,code:'PREVIEW_ONLY'}})
// In-memory query adapter. It never calls fetch or persists data.
// Read/write behavior is deliberately limited; real Auth and RLS are not simulated.
export function createPreviewClient(){
 const rows=createFixture(),listeners=new Set()
 let admin=false
 const session=()=>admin?{user:demoUser,access_token:'synthetic-preview-only'}:null
 const emit=()=>listeners.forEach(fn=>fn(admin?'SIGNED_IN':'SIGNED_OUT',session()))
 const setRole=role=>{admin=role==='admin';emit()}
 const relation=(table,row)=>{
  const byApp=key=>(rows[key]||[]).filter(x=>x.app_id===row.id)
  return table==='apps'?{...row,category:rows.categories.find(c=>c.id===row.category_id)||null,app_platforms:byApp('app_platforms'),app_categories:byApp('app_categories'),app_download_sources:byApp('app_download_sources'),app_versions:byApp('app_versions'),app_screenshots:byApp('app_screenshots'),app_tags:byApp('app_tags')}:
   ['app_reports','app_download_sources','app_versions','app_change_requests','app_transfer_requests'].includes(table)?{...row,app:rows.apps.find(a=>a.id===row.app_id)||null}:row
 }
 const writeTables=new Set(['apps','app_categories','app_platforms','app_screenshots','app_tags','store_home_settings','categories','tags','favorites','app_reports','promoted_apps'])
 function query(table){
  let predicates=[],orders=[],max=Infinity,one=false,action='read',payload,returning=false
  const allowed=()=>Object.hasOwn(rows,table)
  const chain={
   select(){returning=true;return chain},eq(k,v){predicates.push(r=>r[k]===v);return chain},neq(k,v){predicates.push(r=>r[k]!==v);return chain},
   in(k,values){predicates.push(r=>values.includes(r[k]));return chain},is(k,v){predicates.push(r=>(r[k]??null)===v);return chain},
   not(k,op,v){if(op==='is')predicates.push(r=>(r[k]??null)!==v);return chain},
   order(k,{ascending=true}={}){orders.push([k,ascending]);return chain},limit(n){max=n;return chain},abortSignal(){return chain},
   maybeSingle(){one=true;return chain},single(){one=true;return chain},
   insert(v){action='insert';payload=v;return chain},update(v){action='update';payload=v;return chain},delete(){action='delete';return chain},
   upsert(v){action='upsert';payload=v;return chain},
   then(resolve,reject){return Promise.resolve().then(()=>{
    if(!allowed())return action==='read'?ok(one?null:[]):fail()
    const data=rows[table],matches=r=>predicates.every(p=>p(r))
    let result=data.filter(matches)
    if(action!=='read'){
      if(!writeTables.has(table)||(!admin&&table!=='app_reports'))return fail()
      if(action==='insert'||action==='upsert'){
       result=(Array.isArray(payload)?payload:[payload]).map(item=>({...item,id:item.id??crypto.randomUUID(),created_at:item.created_at??new Date().toISOString(),updated_at:new Date().toISOString()}))
       if(action==='upsert'){for(const item of result){const i=data.findIndex(x=>x.id===item.id);if(i>=0)data[i]={...data[i],...item};else data.push(item)}}else data.push(...result)
      }else if(action==='update'){for(const row of result)Object.assign(row,payload,{updated_at:new Date().toISOString()})}
      else if(action==='delete'){rows[table]=data.filter(r=>!matches(r))}
      if(!returning)return ok()
    }
    if(!admin&&table==='apps')result=result.filter(r=>r.status==='published')
    result=[...result].sort((a,b)=>{for(const [k,asc] of orders){const v=String(a[k]??'').localeCompare(String(b[k]??''));if(v)return asc?v:-v}return 0}).slice(0,max).map(r=>structuredClone(relation(table,r)))
    return ok(one?result[0]??null:result)
   }).then(resolve,reject)}
  }
  return chain
 }
 const rpc=(name,args={})=>{
  const chain={abortSignal(){return chain},then(resolve,reject){return Promise.resolve().then(()=>{
   if(name==='admin_save_catalog_app'&&admin){
    const app=rows.apps.find(a=>a.id===args.p_app_id)
    if(!app||app.updated_at!==args.p_expected_updated_at)return fail('catalog_stale')
    const fields=args.p_fields,platforms=args.p_platforms,categories=args.p_categories,tags=args.p_tags,shots=args.p_screenshots
    if(!fields?.name||!Array.isArray(platforms)||!platforms.length||!Array.isArray(categories)||!Array.isArray(tags)||categories.some(id=>!rows.categories.some(c=>c.id===id))||tags.some(id=>!rows.tags.some(t=>t.id===id)))return fail('catalog_invalid_fields')
    const replace=(table,items)=>{rows[table]=[...rows[table].filter(x=>x.app_id!==app.id),...items.map(x=>({...x,app_id:app.id,id:x.id||crypto.randomUUID()}))]}
    Object.assign(app,fields,{category_id:categories[0]||null,platform:platforms.length>1?'multi':platforms[0].platform,updated_at:new Date().toISOString()})
    replace('app_categories',categories.map(category_id=>({category_id})))
    replace('app_tags',tags.map(tag_id=>({tag_id})))
    replace('app_platforms',platforms)
    if(shots!==null)replace('app_screenshots',shots.map((shot,sort_order)=>({...shot,sort_order,alt_text:fields.name})))
    return ok(app.id)
   }
   if(name==='admin_publish_catalog_app'&&admin){
    const app=rows.apps.find(a=>a.id===args.p_app_id)
    if(!app||app.status!==args.p_expected_status||!['draft','pending','archived'].includes(app.status))return fail('catalog_stale')
    const links=rows.app_platforms.filter(x=>x.app_id===app.id)
    if(!links.length||links.some(p=>!(p.platform==='web'?p.website_url:p.store_url)))return fail('catalog_missing_download')
    Object.assign(app,{status:'published',updated_at:new Date().toISOString(),reviewed_at:new Date().toISOString(),rejection_reason:null})
    return ok(app.id)
   }
   if(name==='submit_guest_report'){rows.app_reports.push({id:crypto.randomUUID(),app_id:args.p_app_id,reason:args.p_reason,details:args.p_details,status:'open',created_at:new Date().toISOString()});return ok()}
   if(name==='admin_notice_feed'&&admin){const items=rows.app_reports.map(r=>({notice_key:'report:'+r.id,kind:'report',title:rows.apps.find(a=>a.id===r.app_id)?.name||'بلاغ تجريبي',tab:'reports',created_at:r.created_at,is_read:(args.p_seen||[]).includes('report:'+r.id)}));return ok({items,unread:items.filter(x=>!x.is_read).length,total:items.length,as_of:new Date().toISOString()})}
   return fail()
  }).then(resolve,reject)}}
  return chain
 }
 return {setRole,client:{from:query,rpc,auth:{
  getSession:async()=>ok({session:session()}),onAuthStateChange(fn){listeners.add(fn);queueMicrotask(()=>{if(listeners.has(fn))fn('INITIAL_SESSION',session())});return {data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}}},
  signOut:async()=>{setRole('visitor');return ok()},signInWithPassword:async()=>fail(),signUp:async()=>fail(),resetPasswordForEmail:async()=>fail(),updateUser:async()=>fail()
 },functions:{invoke:async()=>fail()},storage:{from:()=>({createSignedUrl:async()=>fail(),upload:async()=>fail(),remove:async()=>fail()})}}}
}
const demo=createPreviewClient()
export const supabase=demo.client
export const isSupabaseConfigured=true
export const previewMode=true
export const setDemoRole=demo.setRole
