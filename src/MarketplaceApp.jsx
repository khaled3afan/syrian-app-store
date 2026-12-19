import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from './lib/supabase'

const defaults = [
  ['خدمات حكومية','government','🏛️'],['مصارف ومحافظ','finance','💳'],['تسوق','shopping','🛍️'],
  ['توصيل ونقل','delivery','🚚'],['تعليم','education','🎓'],['أخبار وإعلام','news','📰'],
  ['اتصالات','communication','📱'],['خدمات','services','🧰'],['أدوات','tools','⚙️'],['ألعاب','games','🎮']
]
const platformNames = { android:'Android', ios:'Apple', web:'موقع ويب' }
const blankForm = () => ({
  name:'', tagline:'', description:'', category_id:'', category_ids:[], icon_url:'', website_url:'',
  original_developer_name:'', version_name:'1.0', release_notes:'', apk_url:'', apk_file:null,
  platforms:{
    android:{enabled:true,store_url:''},
    ios:{enabled:false,store_url:''},
    web:{enabled:false,website_url:''}
  }
})
const slug = s => s.toLowerCase().trim().replace(/[^a-z0-9\u0600-\u06ff]+/g,'-').replace(/^-|-$/g,'')
const initials = s => (s || '؟').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('')
const normalize = s => String(s || '').toLocaleLowerCase('ar').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/[ً-ْ]/g,'').trim()
const publicName = d => d?.organization_name || d?.full_name || 'مطور التطبيق'
const readAppRoute = () => {
  const raw = location.hash || ''
  const authText = location.search + '&' + raw
  const isRecoveryCallback = /(?:^|[&#?])type=recovery(?:&|$)/i.test(authText)
  const isExpiredRecovery = /error_code=otp_expired/i.test(authText) || (/error=access_denied/i.test(authText) && /type=recovery/i.test(authText))
  if (isRecoveryCallback || isExpiredRecovery || raw.includes('#/reset-password')) return 'reset-password'
  const routePart = raw.split('#')[1]?.replace(/^\/?/, '') || ''
  return routePart.split(/[?&]/)[0] || 'home'
}

function AppCard({app,compact=false,tile=false}) {
  return <a className={'app-card'+(compact?' compact-card':'')+(tile?' app-tile':'')} href={'#/app/'+encodeURIComponent(app.slug)}>
    <span className="app-icon">{app.icon_url?<img src={app.icon_url} alt=""/>:initials(app.name)}</span>
    <span className="app-info"><b>{app.name}</b><small>{app.tagline || app.categories?.[0]?.name_ar || app.category?.name_ar || 'تطبيق سوري'}</small></span>
    <span className="arrow">←</span>
  </a>
}

function AppSection({id,title,subtitle,items,layout='grid',href='#/categories'}) {
  if (!items?.length) return null
  return <section id={id} className="section discovery-section">
    <div className="section-head"><div><small>{subtitle}</small><h2>{title}</h2></div><a href={href}>عرض الكل ←</a></div>
    <div className={layout==='shelf'?'app-shelf':layout==='tile'?'app-tile-grid':layout==='list'?'app-list':layout==='compact'?'app-compact-grid':'app-grid'}>{items.map(app=><AppCard key={app.id} app={app} compact={layout==='shelf'} tile={layout==='tile'}/>)}</div>
  </section>
}

export default function App() {
  const [apps,setApps] = useState([])
  const [categories,setCategories] = useState([])
  const [developers,setDevelopers] = useState([])
  const [promotions,setPromotions] = useState([])
  const [downloadEvents,setDownloadEvents] = useState([])
  const [session,setSession] = useState(null)
  const [authReady,setAuthReady] = useState(false)
  const [profile,setProfile] = useState(null)
  const [developer,setDeveloper] = useState(null)
  const [myApps,setMyApps] = useState([])
  const [adminData,setAdminData] = useState({apps:[],developers:[],sources:[],changes:[],transfers:[],reports:[],versions:[],allApps:[],categories:[],allDevelopers:[],users:[],tags:[]})
  const [adminAppQuery,setAdminAppQuery] = useState('')
  const [adminAppStatus,setAdminAppStatus] = useState('all')
  const [adminTab,setAdminTab] = useState('overview')
  const [adminLoadError,setAdminLoadError] = useState('')
  const [adminUserQuery,setAdminUserQuery] = useState('')
  const [tagForm,setTagForm] = useState({name:'',slug:''})
  const [adminEdit,setAdminEdit] = useState(null)
  const [mediaImportUrl,setMediaImportUrl] = useState('')
  const [mediaImporting,setMediaImporting] = useState(false)
  const [categoryForm,setCategoryForm] = useState({name_ar:'',slug:'',icon:'▦'})
  const [loading,setLoading] = useState(true)
  const [catalogError,setCatalogError] = useState('')
  const [query,setQuery] = useState('')
  const [searchFocus,setSearchFocus] = useState(false)
  const [category,setCategory] = useState('all')
  const [route,setRoute] = useState(readAppRoute)
  const [detail,setDetail] = useState(null)
  const [publicDeveloper,setPublicDeveloper] = useState(null)
  const [message,setMessage] = useState('')
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [fullName,setFullName] = useState('')
  const [authMode,setAuthMode] = useState('login')
  const [loginOpen,setLoginOpen] = useState(false)
  const [devForm,setDevForm] = useState({full_name:'',organization_name:'',phone:'',whatsapp:'',website_url:'',description:''})
  const [form,setForm] = useState(blankForm)
  const [promoAppId,setPromoAppId] = useState('')
  const [promoPlacement,setPromoPlacement] = useState('promoted')
  const [versionTarget,setVersionTarget] = useState(null)
  const [versionDraft,setVersionDraft] = useState({platform:'android',version_name:'',external_url:'',file:null,release_notes:''})
  const [changeDrafts,setChangeDrafts] = useState({})
  const [recoveryPassword,setRecoveryPassword] = useState('')
  const [recoveryBusy,setRecoveryBusy] = useState(false)
  const [recoveryMode,setRecoveryMode] = useState(false)
  const [favorites,setFavorites] = useState([])
  const [profileName,setProfileName] = useState('')
  const [profileSaving,setProfileSaving] = useState(false)
  const authEventVersion = useRef(0)

  const isAdmin = profile?.role === 'admin'
  const isApprovedDeveloper = developer?.status === 'approved'
  const categoriesView = categories.length ? categories : defaults.map(x=>({name_ar:x[0],slug:x[1],icon:x[2]}))

  async function loadProfile(user) {
    if (!user || !supabase) {
      setProfile(null); setProfileName(''); setDeveloper(null); setMyApps([]); setFavorites([])
      return
    }
    const [p,d,f] = await Promise.all([
      supabase.from('profiles').select('id,full_name,role').eq('id',user.id).maybeSingle(),
      supabase.from('developers').select('*').eq('user_id',user.id).maybeSingle(),
      supabase.from('favorites').select('app_id').eq('user_id',user.id)
    ])
    if (p.error) setMessage('تم تسجيل الدخول، لكن تعذر تحميل صلاحيات الحساب: '+p.error.message)
    if (d.error) setMessage('تم تسجيل الدخول، لكن تعذر تحميل بيانات المطور: '+d.error.message)
    setProfile(p.data || null)
    setProfileName(p.data?.full_name || user.user_metadata?.full_name || '')
    setDeveloper(d.data || null)
    setFavorites((f.data || []).map(x=>x.app_id))
  }

  async function refreshCatalog() {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    const [c,a,d,p,e,ac] = await Promise.all([
      supabase.from('categories').select('id,name_ar,slug,icon,sort_order').eq('is_active',true).order('sort_order'),
      supabase.from('apps').select('id,name,slug,tagline,description,icon_url,website_url,privacy_policy_url,category_id,developer_id,listing_source,original_developer_name,platform,is_featured,created_at,category:categories!apps_category_id_fkey(id,name_ar,slug,icon),developer:developers(id,full_name,organization_name),app_platforms(*)').eq('status','published').order('is_featured',{ascending:false}).order('created_at',{ascending:false}),
      supabase.from('developers').select('id,full_name,organization_name,website_url,description').eq('status','approved'),
      supabase.from('promoted_apps').select('id,app_id,placement,sort_order,is_active,starts_at,ends_at').eq('is_active',true).order('sort_order'),
      supabase.from('app_download_events').select('app_id'),
      supabase.from('app_categories').select('app_id,category_id')
    ])
    const categoryRows=!c.error?(c.data||[]):categories
    setCatalogError([c.error&&('التصنيفات: '+c.error.message),a.error&&('التطبيقات: '+a.error.message),ac.error&&('ربط التصنيفات: '+ac.error.message)].filter(Boolean).join(' | '))
    if (!c.error) setCategories(c.data || [])
    if (!a.error) {
      const linksByApp={}
      ;(ac.data||[]).forEach(link=>{(linksByApp[link.app_id] ||= []).push(link.category_id)})
      setApps((a.data || []).map(app=>{const ids=linksByApp[app.id]|| (app.category_id?[app.category_id]:[]);return {...app,category_ids:ids,categories:ids.map(id=>categoryRows.find(c=>c.id===id)).filter(Boolean)}}))
    }
    if (!d.error) setDevelopers(d.data || [])
    if (!p.error) setPromotions(p.data || [])
    if (!e.error) setDownloadEvents(e.data || [])
    setLoading(false)
  }

  async function refreshAdmin() {
    if (!supabase || !isAdmin) return
    const [a,d,s,c,t,r,v,allApps,allCategories,allDevelopers,users,allTags] = await Promise.all([
      supabase.from('apps').select('id,name,slug,tagline,listing_source,original_developer_name,created_at,developer:developers(id,full_name,organization_name)').eq('status','pending').order('created_at'),
      supabase.from('developers').select('*').eq('status','pending').order('created_at'),
      supabase.from('app_download_sources').select('*,app:apps(name)').eq('status','pending').order('created_at'),
      supabase.from('app_change_requests').select('*,app:apps(name),developer:developers(id,full_name,organization_name)').eq('status','pending').order('created_at'),
      supabase.from('app_transfer_requests').select('*,app:apps(name,listing_source),developer:developers(id,full_name,organization_name)').eq('status','pending').order('created_at'),
      supabase.from('app_reports').select('*,app:apps(name)').in('status',['open','reviewing']).order('created_at'),
      supabase.from('app_versions').select('*,app:apps(name)').eq('status','pending').order('created_at'),
      supabase.from('apps').select('id,name,slug,status,listing_source,is_featured,created_at,developer:developers(full_name,organization_name)').order('created_at',{ascending:false}),
      supabase.from('categories').select('id,name_ar,slug,icon,sort_order,is_active').order('sort_order'),
      supabase.from('developers').select('*').order('created_at',{ascending:false}),
      supabase.from('profiles').select('id,full_name,role,created_at').order('created_at',{ascending:false}),
      supabase.from('tags').select('id,name,slug,is_active,created_at').order('name')
    ])
    const failures=[['التطبيقات المعلقة',a],['طلبات المطورين',d],['مصادر التنزيل',s],['طلبات التعديل',c],['طلبات النقل',t],['البلاغات',r],['الإصدارات',v],['قائمة التطبيقات',allApps],['التصنيفات',allCategories],['المطورون',allDevelopers],['المستخدمون',users],['الوسوم',allTags]].filter(([,result])=>result.error)
    setAdminLoadError(failures.map(([label,result])=>label+': '+result.error.message).join(' | '))
    setAdminData({apps:a.data||[],developers:d.data||[],sources:s.data||[],changes:c.data||[],transfers:t.data||[],reports:r.data||[],versions:v.data||[],allApps:allApps.data||[],categories:allCategories.data||[],allDevelopers:allDevelopers.data||[],users:users.data||[],tags:allTags.data||[]})
  }

  useEffect(() => {
    refreshCatalog()
    if (!supabase) { setAuthReady(true); return }
    let active = true
    const recoveryMarker = 'syrian-app-store-recovery'
    const recoveryCallback = /(?:^|[&#?])type=recovery(?:&|$)/i.test(location.search + '&' + (location.hash || ''))
    if (recoveryCallback) {
      setRecoveryMode(true)
      sessionStorage.setItem(recoveryMarker, '1')
      setRoute('reset-password')
    } else if (sessionStorage.getItem(recoveryMarker) === '1' && location.hash === '#/reset-password') {
      setRecoveryMode(true)
      setRoute('reset-password')
    }

    // Supabase emits INITIAL_SESSION when the listener is attached. Use one
    // auth event stream instead of racing getSession() against the listener.
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event,next) => {
      if (!active) return
      const version = ++authEventVersion.current
      setSession(next || null)

      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true)
        sessionStorage.setItem(recoveryMarker, '1')
        setAuthMode('recovery')
        setLoginOpen(false)
        setRoute('reset-password')
        history.replaceState(null, '', location.pathname + '?auth=reset#/reset-password')
      }

      if (event === 'SIGNED_OUT' || !next?.user) {
        setRecoveryMode(false)
        sessionStorage.removeItem(recoveryMarker)
        setProfile(null)
        setProfileName('')
        setDeveloper(null)
        setMyApps([])
        setFavorites([])
        setAuthReady(true)
        return
      }

      // Refreshing an access token must not clear the loaded profile or make
      // protected routes briefly appear unauthorized.
      if (event === 'TOKEN_REFRESHED') {
        setAuthReady(true)
        return
      }

      setAuthReady(false)
      queueMicrotask(async () => {
        if (!active || version !== authEventVersion.current) return
        try {
          await loadProfile(next.user)
        } catch (error) {
          if (active && version === authEventVersion.current) {
            setProfile(null)
            setDeveloper(null)
            setMessage('تعذر تحميل بيانات الحساب: ' + (error?.message || 'خطأ غير معروف'))
          }
        } finally {
          if (active && version === authEventVersion.current) setAuthReady(true)
        }
      })
    })

    return () => { active = false; subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!authReady) return
    const redirectHome = (notice) => {
      setMessage(notice)
      setRoute('home')
      history.replaceState(null, '', location.pathname + location.search + '#/')
    }
    if (route === 'admin' && (!session || !isAdmin)) {
      redirectHome(session ? 'هذا القسم مخصص لحسابات الإدارة فقط.' : 'سجّل الدخول أولاً للوصول إلى لوحة الإدارة.')
      return
    }
    if (route === 'dashboard' && !session) {
      redirectHome('سجّل الدخول أولاً للوصول إلى حسابك.')
      return
    }
    if (route === 'reset-password' && !recoveryMode) {
      redirectHome('لا توجد عملية استعادة كلمة مرور نشطة. يمكنك طلب رابط جديد من تسجيل الدخول.')
    }
  }, [authReady, route, session, isAdmin, recoveryMode])

  useEffect(() => { if (isAdmin) refreshAdmin() }, [isAdmin])
  useEffect(() => {
    const sync = () => setRoute(readAppRoute())
    window.addEventListener('hashchange',sync)
    return () => window.removeEventListener('hashchange',sync)
  }, [])
  useEffect(() => {
    const authText = location.search + '&' + (location.hash || '')
    if (/error_code=otp_expired/i.test(authText)) {
      setRoute('reset-password')
      setMessage('انتهت صلاحية رابط الاستعادة أو سبق استخدامه. اطلب رابطاً جديداً وافتح أحدث رسالة وصلتك.')
    } else if (/error=access_denied/i.test(authText) && /type=recovery/i.test(authText)) {
      setRoute('reset-password')
      setMessage('تعذر التحقق من رابط الاستعادة. اطلب رابطاً جديداً وحاول مرة أخرى.')
    }
  }, [])

  // Every route change should start at the top, including app-to-app navigation from related apps.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [route])

  useEffect(() => {
    if (!searchFocus || route !== 'home') return
    document.querySelector('.store-hero .search input')?.focus()
    setSearchFocus(false)
  }, [route, searchFocus])

  useEffect(() => {
    async function loadMyApps() {
      if (!developer || !session || !supabase) { setMyApps([]); return }
      const {data} = await supabase.from('apps').select('*,category:categories(name_ar,slug),app_platforms(*),app_download_sources(*)').eq('developer_id',developer.id).order('created_at',{ascending:false})
      setMyApps(data || [])
    }
    loadMyApps()
  }, [developer,session,route])

  useEffect(() => {
    async function loadDetail() {
      if (!route.startsWith('app/') || !supabase) { setDetail(null); return }
      const {data} = await supabase.from('apps').select('*,category:categories!apps_category_id_fkey(id,name_ar,slug),developer:developers(id,full_name,organization_name,website_url,description),app_platforms(*),app_download_sources(*),app_screenshots(*),app_versions(*),app_tags(tag:tags(name,slug))').eq('slug',decodeURIComponent(route.slice(4))).eq('status','published').maybeSingle()
      setDetail(data || null)
    }
    loadDetail()
  }, [route])

  useEffect(() => {
    async function loadDeveloperPage() {
      if (!route.startsWith('developer-profile/') || !supabase) { setPublicDeveloper(null); return }
      const id=route.slice('developer-profile/'.length)
      const {data}=await supabase.from('developers').select('id,full_name,organization_name,website_url,description').eq('id',id).eq('status','approved').maybeSingle()
      setPublicDeveloper(data || null)
    }
    loadDeveloperPage()
  },[route])

  const eventCounts = useMemo(() => downloadEvents.reduce((acc,event)=>{acc[event.app_id]=(acc[event.app_id]||0)+1;return acc},{}),[downloadEvents])
  const searchResults = useMemo(() => {
    const q=normalize(query)
    if (q.length<2) return []
    const results=[]
    apps.filter(a=>[a.name,a.tagline,a.description,a.original_developer_name,a.developer?.full_name,a.developer?.organization_name].some(v=>normalize(v).includes(q))).slice(0,6).forEach(a=>results.push({type:'app',title:a.name,subtitle:a.category?.name_ar||'تطبيق',href:'#/app/'+encodeURIComponent(a.slug),icon:'▣'}))
    categoriesView.filter(c=>normalize(c.name_ar).includes(q)).slice(0,3).forEach(c=>results.push({type:'category',title:c.name_ar,subtitle:'تصنيف',href:'#/category/'+c.slug,icon:c.icon||'▦'}))
    developers.filter(d=>normalize(publicName(d)).includes(q)).slice(0,3).forEach(d=>results.push({type:'developer',title:publicName(d),subtitle:'مطور تطبيقات',href:'#/developer-profile/'+d.id,icon:'♙'}))
    if ('متجر تطبيقات سوريا'.includes(q) && apps.some(a=>a.listing_source==='admin')) results.push({type:'publisher',title:'متجر تطبيقات سوريا',subtitle:'الناشر · تطبيقات أضافتها الإدارة',href:'#/publisher',icon:'▦'})
    return results.slice(0,9)
  },[query,apps,categoriesView,developers])

  const popularApps = useMemo(()=>downloadEvents.length?[...apps].sort((a,b)=>(eventCounts[b.id]||0)-(eventCounts[a.id]||0)).filter(a=>(eventCounts[a.id]||0)>0).slice(0,6):[],[apps,eventCounts,downloadEvents])
  const newApps = useMemo(()=>[...apps].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,6),[apps])
  const trendingApps = useMemo(()=>{
    const ids=promotions.filter(p=>p.placement==='trending').sort((a,b)=>a.sort_order-b.sort_order).map(p=>p.app_id)
    const chosen=ids.map(id=>apps.find(a=>a.id===id)).filter(Boolean)
    return chosen.length?chosen:apps.filter(a=>a.is_featured).slice(0,6)
  },[promotions,apps])
  const promotedApps = useMemo(()=>{
    const ids=promotions.filter(p=>p.placement==='promoted').sort((a,b)=>a.sort_order-b.sort_order).map(p=>p.app_id)
    return ids.map(id=>apps.find(a=>a.id===id)).filter(Boolean)
  },[promotions,apps])
  const homeSections = useMemo(()=>{
    const used=new Set(); const sections=[]
    const add=(key,title,subtitle,items)=>{const unique=(items||[]).filter(app=>!used.has(app.id)).slice(0,6);unique.forEach(app=>used.add(app.id));if(unique.length)sections.push({key,title,subtitle,items:unique})}
    add('trending','اختيارات المتجر','تطبيقات اختارتها إدارة المتجر',trendingApps)
    const government=categoriesView.find(c=>c.slug==='government'||c.name_ar.includes('حكومي'))
    const communication=categoriesView.find(c=>c.slug==='communication'||c.name_ar.includes('اتصالات'))
    if(government)add('government','تطبيقات حكومية','الخدمات والمنصات الرسمية',apps.filter(a=>(a.category_ids||[]).includes(government.id)||a.category_id===government.id))
    add('popular','الأكثر تحميلاً','بحسب عمليات التنزيل المسجلة فعلياً',popularApps)
    if(communication)add('communication','تطبيقات الاتصالات والشبكة','الاتصالات والخدمات الرقمية',apps.filter(a=>(a.category_ids||[]).includes(communication.id)||a.category_id===communication.id))
    categoriesView.filter(c=>c.id!==government?.id&&c.id!==communication?.id).forEach(c=>add(c.slug,c.name_ar,'تطبيقات ضمن هذا المجال',apps.filter(a=>(a.category_ids||[]).includes(c.id)||a.category_id===c.id)))
    add('new','أُضيفت حديثاً','أحدث التطبيقات المنشورة',newApps)
    return sections
  },[apps,categoriesView,popularApps,newApps,promotedApps,trendingApps])

  async function signIn(e) {
    e.preventDefault(); setMessage('')
    const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password})
    setMessage(error?error.message:'تم تسجيل الدخول.')
    if(!error) {
      setLoginOpen(false)
      setRecoveryMode(false)
      sessionStorage.removeItem('syrian-app-store-recovery')
      if (new URLSearchParams(location.search).has('auth')) {
        const cleanUrl = new URL(location.href)
        cleanUrl.searchParams.delete('auth')
        history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + (location.hash || '#/'))
      }
    }
  }
  async function signUp(e) {
    e.preventDefault(); setMessage('')
    const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{full_name:fullName},emailRedirectTo:location.origin+location.pathname}})
    setMessage(error?error.message:(data.session?'تم إنشاء الحساب وتسجيل الدخول.':'تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده.'))
    if(!error && data.session) setLoginOpen(false)
  }
  async function sendRecovery(e) {
    e.preventDefault(); setMessage(''); if(!supabase){setMessage('خدمة الحساب غير متاحة حالياً.');return} setRecoveryBusy(true)
    try { const redirectUrl=new URL(location.href); redirectUrl.searchParams.set('auth','reset'); redirectUrl.hash=''; const redirectTo=redirectUrl.toString(); const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo}); setMessage(error?'تعذر إرسال رابط الاستعادة: '+error.message:'إذا كان البريد مسجلاً فسيصلك رابط استعادة كلمة المرور. افتح الرابط من نفس المتصفح لإكمال العملية.') }
    catch(error){setMessage('حدث خطأ أثناء إرسال الرابط: '+(error?.message||'حاول مجدداً.'))} finally{setRecoveryBusy(false)}
  }
  async function updatePassword(e) {
    e.preventDefault(); setMessage(''); if(!supabase){setMessage('خدمة الحساب غير متاحة حالياً.');return} if(recoveryPassword.length<8){setMessage('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');return} setRecoveryBusy(true)
    try { const {data:{session:activeSession},error:sessionError}=await supabase.auth.getSession(); if(sessionError){setMessage('تعذر التحقق من جلسة الاستعادة: '+sessionError.message);return} if(!activeSession){setMessage('رابط استعادة كلمة المرور غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً من خيار «نسيت كلمة المرور؟».');return} const {data,error}=await supabase.auth.updateUser({password:recoveryPassword}); if(error){setMessage('تعذر تحديث كلمة المرور: '+error.message);return} if(!data?.user){setMessage('لم يتم تأكيد تحديث كلمة المرور. أعد فتح رابط الاستعادة الذي وصلك بالبريد.');return} setMessage('تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.'); setRecoveryPassword(''); setAuthMode('login'); setRecoveryMode(false); sessionStorage.removeItem('syrian-app-store-recovery'); await supabase.auth.signOut(); setSession(null);setProfile(null);setDeveloper(null);setMyApps([]);setFavorites([]);setRoute('home');const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('auth');history.replaceState(null,'',cleanUrl.pathname+cleanUrl.search+'#/');setLoginOpen(true) }
    catch(error){setMessage('حدث خطأ أثناء تحديث كلمة المرور: '+(error?.message||'حاول مجدداً.'))} finally{setRecoveryBusy(false)}
  }

  async function applyDeveloper(e) {
    e.preventDefault(); setMessage('')
    const payload={...devForm,full_name:devForm.full_name.trim(),organization_name:devForm.organization_name.trim()||null,phone:devForm.phone.trim()||null,whatsapp:devForm.whatsapp.trim()||null,website_url:devForm.website_url.trim()||null,user_id:session.user.id,status:'pending'}
    const {error}=await supabase.from('developers').insert(payload)
    setMessage(error?'تعذر إرسال الطلب: '+error.message:'تم إرسال طلب اعتماد المطور. ستصلك النتيجة بعد المراجعة.')
    if(!error) await loadProfile(session.user)
  }

  async function submitApp(e) {
    e.preventDefault(); setMessage('')
    const selected=Object.entries(form.platforms).filter(([,v])=>v.enabled).map(([key])=>key)
    if(!selected.length){setMessage('اختر منصة واحدة على الأقل.');return}
    if(selected.includes('android')&&!form.platforms.android.store_url.trim()&&!form.apk_url.trim()&&!form.apk_file){setMessage('أضف رابط Google Play أو رابط/ملف APK لتطبيق Android.');return}
    if(selected.includes('ios')&&!form.platforms.ios.store_url.trim()){setMessage('أضف رابط App Store لتطبيق Apple.');return}
    if(selected.includes('web')&&!form.platforms.web.website_url.trim()){setMessage('أضف رابط الموقع الإلكتروني.');return}
    if(!isAdmin&&!isApprovedDeveloper){setMessage('يجب اعتماد حساب المطور أولاً.');return}
    const status=isAdmin?'published':'pending'
    const appPayload={
      name:form.name.trim(),slug:slug(form.name)+'-'+Math.random().toString(36).slice(2,7),
      tagline:form.tagline.trim()||null,description:form.description.trim(),category_id:form.category_ids?.[0]||form.category_id||null,
      platform:selected.length>1?'multi':selected[0],icon_url:form.icon_url.trim()||null,
      website_url:form.platforms.web.enabled?form.platforms.web.website_url.trim():(form.website_url.trim()||null),
      developer_id:isAdmin?null:developer.id,submitted_by:session.user.id,status,
      listing_source:isAdmin?'admin':'developer',
      original_developer_name:isAdmin?(form.original_developer_name.trim()||null):null
    }
    const {data:created,error}=await supabase.from('apps').insert(appPayload).select().single()
    if(error){setMessage('تعذر إنشاء التطبيق: '+error.message);return}
    if(form.category_ids?.length){
      const {error:categoryError}=await supabase.from('app_categories').insert(form.category_ids.map(category_id=>({app_id:created.id,category_id})))
      if(categoryError){setMessage('تم إنشاء التطبيق، لكن تعذر حفظ التصنيفات: '+categoryError.message);return}
    }
    const platformRows=selected.map(platform=>({
      app_id:created.id,platform,
      store_url:platform==='web'?null:(form.platforms[platform].store_url.trim()||null),
      website_url:platform==='web'?form.platforms.web.website_url.trim():null
    }))
    const {error:platformError}=await supabase.from('app_platforms').insert(platformRows)
    if(platformError){setMessage('تم إنشاء التطبيق، لكن تعذر حفظ روابط المنصات: '+platformError.message);return}
    const sources=[]
    if(form.apk_url.trim()) sources.push({app_id:created.id,platform:'android',source_type:'external_file',external_url:form.apk_url.trim(),version_name:form.version_name||null,release_notes:form.release_notes||null,status,created_by:session.user.id,published_at:isAdmin?new Date().toISOString():null})
    if(form.apk_file){
      const path=session.user.id+'/'+created.id+'/'+form.apk_file.name.replace(/[^a-zA-Z0-9._-]/g,'_')
      const {error:uploadError}=await supabase.storage.from('app-files').upload(path,form.apk_file,{upsert:false,contentType:form.apk_file.type||'application/vnd.android.package-archive'})
      if(uploadError){setMessage('تم حفظ التطبيق وروابط المنصات، لكن فشل رفع ملف APK: '+uploadError.message);return}
      sources.push({app_id:created.id,platform:'android',source_type:'hosted_file',storage_path:path,version_name:form.version_name||null,release_notes:form.release_notes||null,status,created_by:session.user.id,published_at:isAdmin?new Date().toISOString():null})
    }
    if(sources.length){
      const {error:sourceError}=await supabase.from('app_download_sources').insert(sources)
      if(sourceError){setMessage('تم حفظ التطبيق، لكن تعذر تسجيل مصدر APK: '+sourceError.message);return}
    }
    setMessage(isAdmin?'تمت إضافة التطبيق ونشره.':'تم إرسال التطبيق وروابط منصاته للمراجعة.')
    setForm(blankForm())
    await refreshCatalog()
  }

  async function submitVersion(e,app) {
    e.preventDefault(); setMessage('')
    if(!versionDraft.external_url.trim()&&!versionDraft.file){setMessage('أضف رابط ملف أو ارفع ملف APK.');return}
    let source={}
    if(versionDraft.file){
      const path=session.user.id+'/'+app.id+'/'+Date.now()+'-'+versionDraft.file.name.replace(/[^a-zA-Z0-9._-]/g,'_')
      const {error}=await supabase.storage.from('app-files').upload(path,versionDraft.file,{upsert:false,contentType:versionDraft.file.type||'application/vnd.android.package-archive'})
      if(error){setMessage(error.message);return}
      source={source_type:'hosted_file',storage_path:path}
    }else source={source_type:'external_file',external_url:versionDraft.external_url.trim()}
    const {error}=await supabase.from('app_download_sources').insert({
      app_id:app.id,platform:versionDraft.platform,...source,version_name:versionDraft.version_name||null,
      release_notes:versionDraft.release_notes||null,status:'pending',created_by:session.user.id
    })
    setMessage(error?'تعذر إرسال الإصدار: '+error.message:'تم إرسال الإصدار الجديد للمراجعة، وسيبقى الإصدار المنشور متاحاً حتى الموافقة.')
    if(!error){setVersionTarget(null);setVersionDraft({platform:'android',version_name:'',external_url:'',file:null,release_notes:''});refreshAdmin()}
  }

  async function submitChange(e,app) {
    e.preventDefault()
    const draft=changeDrafts[app.id]||{tagline:app.tagline||'',description:app.description||''}
    const {error}=await supabase.from('app_change_requests').insert({app_id:app.id,developer_id:developer.id,submitted_by:session.user.id,payload:{tagline:draft.tagline,description:draft.description},status:'pending'})
    setMessage(error?'تعذر إرسال طلب التعديل: '+error.message:'تم إرسال التعديل للمراجعة، وستبقى البيانات الحالية منشورة حتى الموافقة.')
    if(!error) refreshAdmin()
  }

  async function requestTransfer(app) {
    const {error}=await supabase.from('app_transfer_requests').insert({app_id:app.id,developer_id:developer.id,requested_by:session.user.id,message:'طلب ربط التطبيق بحساب المطور المعتمد.'})
    setMessage(error?'تعذر إرسال طلب النقل: '+error.message:'تم إرسال طلب نقل التطبيق إلى حسابك، وينتظر موافقة الإدارة.')
    if(!error) refreshAdmin()
  }

  async function approveApp(id) {
    const now=new Date().toISOString()
    const {error}=await supabase.from('apps').update({status:'published',reviewed_at:now,rejection_reason:null}).eq('id',id)
    if(error){setMessage('تعذر نشر التطبيق: '+error.message);return}
    const [versions,sources]=await Promise.all([
      supabase.from('app_versions').update({status:'published',published_at:now}).eq('app_id',id).eq('status','pending'),
      supabase.from('app_download_sources').update({status:'published',published_at:now}).eq('app_id',id).eq('status','pending')
    ])
    const followupErrors=[versions.error&&('الإصدارات: '+versions.error.message),sources.error&&('مصادر التنزيل: '+sources.error.message)].filter(Boolean)
    setMessage(followupErrors.length?'نُشر التطبيق، لكن بقيت بعض الملفات/المصادر بحاجة إلى معالجة: '+followupErrors.join(' | '):'تم نشر التطبيق وروابط التنزيل المعلقة.')
    await refreshCatalog(); await refreshAdmin()
  }
  async function rejectApp(id) {
    const reason=prompt('سبب رفض التطبيق:')
    if(reason===null)return
    const {error}=await supabase.from('apps').update({status:'rejected',rejection_reason:reason,reviewed_at:new Date().toISOString()}).eq('id',id)
    setMessage(error?error.message:'تم رفض التطبيق.')
    await refreshAdmin()
  }
  async function moderateDeveloper(id,status) {
    const {error}=await supabase.from('developers').update({status}).eq('id',id)
    setMessage(error?error.message:(status==='approved'?'تم اعتماد المطور.':'تم رفض طلب المطور.'))
    if(!error){await refreshAdmin();await refreshCatalog()}
  }
  async function toggleFeatured(app) {
    const {error}=await supabase.from('apps').update({is_featured:!app.is_featured}).eq('id',app.id)
    setMessage(error?error.message:(app.is_featured?'تم إلغاء تمييز التطبيق.':'تم تمييز التطبيق.'))
    if(!error){await refreshAdmin();await refreshCatalog()}
  }
  async function moderateVersion(id,status) {
    const patch={status,published_at:status==='published'?new Date().toISOString():null}
    const {error}=await supabase.from('app_versions').update(patch).eq('id',id)
    setMessage(error?error.message:(status==='published'?'تم اعتماد الإصدار.':'تم رفض الإصدار.'))
    if(!error){await refreshAdmin();await refreshCatalog()}
  }
  async function restoreApp(app) {
    const nextStatus=app.status==='archived'?'published':'pending'
    const {error}=await supabase.from('apps').update({status:nextStatus,rejection_reason:null}).eq('id',app.id)
    setMessage(error?error.message:(nextStatus==='published'?'تمت إعادة نشر التطبيق.':'أعيد التطبيق إلى قائمة المراجعة.'))
    if(!error){await refreshAdmin();await refreshCatalog()}
  }
  async function createTag(e) {
    e.preventDefault()
    const name=tagForm.name.trim()
    if(!name){setMessage('اكتب اسم الوسم أولاً.');return}
    const {error}=await supabase.from('tags').insert({name,slug:tagForm.slug.trim()||slug(name),is_active:true})
    setMessage(error?'تعذر إضافة الوسم: '+error.message:'تمت إضافة الوسم.')
    if(!error){setTagForm({name:'',slug:''});await refreshAdmin()}
  }
  async function editTag(tag) {
    const name=prompt('اسم الوسم:',tag.name)
    if(name===null||!name.trim())return
    const tagSlug=prompt('معرّف الوسم:',tag.slug)
    if(tagSlug===null||!tagSlug.trim())return
    const {error}=await supabase.from('tags').update({name:name.trim(),slug:tagSlug.trim()}).eq('id',tag.id)
    setMessage(error?'تعذر تعديل الوسم: '+error.message:'تم تحديث الوسم.')
    if(!error)await refreshAdmin()
  }
  async function toggleTagActive(tag) {
    const {error}=await supabase.from('tags').update({is_active:!tag.is_active}).eq('id',tag.id)
    setMessage(error?error.message:(tag.is_active?'تم إخفاء الوسم.':'تم تفعيل الوسم.'))
    if(!error)await refreshAdmin()
  }

  async function toggleCategoryActive(category) {
    const {error}=await supabase.from('categories').update({is_active:!category.is_active}).eq('id',category.id)
    setMessage(error?error.message:(category.is_active?'تم إخفاء التصنيف من المتجر.':'تم تفعيل التصنيف.'))
    if(!error){await refreshAdmin();await refreshCatalog()}
  }
  async function editCategory(category) {
    const name=prompt('اسم التصنيف:',category.name_ar)
    if(name===null||!name.trim())return
    const icon=prompt('رمز التصنيف (إيموجي أو رمز):',category.icon||'▦')
    if(icon===null)return
    const {error}=await supabase.from('categories').update({name_ar:name.trim(),icon:icon.trim()||'▦'}).eq('id',category.id)
    setMessage(error?error.message:'تم تحديث التصنيف.')
    if(!error){await refreshAdmin();await refreshCatalog()}
  }

  async function moderateSource(id,status) {
    const {error}=await supabase.from('app_download_sources').update({status,published_at:status==='published'?new Date().toISOString():null}).eq('id',id)
    setMessage(error?error.message:(status==='published'?'تم اعتماد مصدر التنزيل.':'تم رفض مصدر التنزيل.'))
    if(!error){refreshAdmin();refreshCatalog()}
  }
  async function moderateTransfer(item,status) {
    let error=null
    if(status==='approved'){
      const moved=await supabase.from('apps').update({listing_source:'developer',developer_id:item.developer_id,original_developer_name:null}).eq('id',item.app_id).eq('listing_source','admin').is('developer_id',null).select('id')
      error=moved.error
      if(!error && !moved.data?.length){
        const {data}=await supabase.from('apps').select('id').eq('id',item.app_id).eq('developer_id',item.developer_id).maybeSingle()
        if(!data) error={message:'لم يتم نقل التطبيق؛ ربما تم ربطه بمطور آخر.'}
      }
    }
    if(!error){
      const result=await supabase.from('app_transfer_requests').update({status,reviewed_at:new Date().toISOString()}).eq('id',item.id)
      error=result.error
    }
    setMessage(error?error.message:(status==='approved'?'تم نقل التطبيق إلى صفحة المطور، وأزيل من صفحة الناشر الإداري.':'تم رفض طلب النقل.'))
    await refreshCatalog();await refreshAdmin()
  }
  async function moderateChange(item,status) {
    let error=null
    if(status==='approved'){
      const allowed={}
      for(const key of ['tagline','description','icon_url','website_url','category_id']) if(Object.prototype.hasOwnProperty.call(item.payload||{},key)) allowed[key]=item.payload[key]
      const {data:app}=await supabase.from('apps').select('status').eq('id',item.app_id).maybeSingle()
      if(app?.status==='rejected') { allowed.status='pending'; allowed.rejection_reason=null }
      const result=await supabase.from('apps').update(allowed).eq('id',item.app_id)
      error=result.error
    }
    if(!error){
      const result=await supabase.from('app_change_requests').update({status,reviewed_at:new Date().toISOString()}).eq('id',item.id)
      error=result.error
    }
    setMessage(error?error.message:(status==='approved'?'تم اعتماد التعديلات.':'تم رفض التعديلات.'))
    await refreshCatalog();await refreshAdmin()
  }

  async function openAdminEdit(app) {
    if (!supabase || !app?.id) { setMessage('تعذر فتح محرر التطبيق: بيانات التطبيق غير متاحة.'); return }
    setMessage('')
    try {
      const [appResult,screenshotResult,linkResult,categoryResult,tagResult] = await Promise.all([
        supabase.from('apps').select('*').eq('id',app.id).single(),
        supabase.from('app_screenshots').select('image_url,sort_order').eq('app_id',app.id).order('sort_order'),
        supabase.from('app_platforms').select('platform,store_url,website_url').eq('app_id',app.id),
        supabase.from('app_categories').select('category_id').eq('app_id',app.id),
        supabase.from('app_tags').select('tag_id').eq('app_id',app.id)
      ])
      if (appResult.error) throw appResult.error
      if (screenshotResult.error) throw screenshotResult.error
      if (linkResult.error) throw linkResult.error
      if (categoryResult.error) throw categoryResult.error
      if (tagResult.error) throw tagResult.error
      const fullApp=appResult.data, screenshots=screenshotResult.data||[], links=linkResult.data||[], cats=categoryResult.data||[], appTags=tagResult.data||[]
      const platformDraft={android:{enabled:false,store_url:''},ios:{enabled:false,store_url:''},web:{enabled:false,website_url:''}}
      links.forEach(link=>{if(platformDraft[link.platform])platformDraft[link.platform]={enabled:true,store_url:link.store_url||'',website_url:link.website_url||''}})
      setMediaImportUrl(links.find(link=>link.store_url)?.store_url||'')
      setAdminEdit({id:fullApp.id,name:fullApp.name,tagline:fullApp.tagline||'',description:fullApp.description||'',category_ids:cats.map(x=>x.category_id),tag_ids:appTags.map(x=>x.tag_id),icon_url:fullApp.icon_url||'',website_url:fullApp.website_url||'',privacy_policy_url:fullApp.privacy_policy_url||'',original_developer_name:fullApp.original_developer_name||'',screenshots_text:screenshots.map(x=>x.image_url).join('\n'),platforms:platformDraft})
      setAdminTab('applications')
      if (location.hash !== '#/admin') location.hash='/admin'
      else setRoute('admin')
    } catch(error) { setMessage('تعذر تحميل بيانات محرر التطبيق: '+(error.message||'خطأ غير معروف')) }
  }

  async function importStoreMedia() {
    if (!adminEdit || !mediaImportUrl.trim()) { setMessage('أدخل رابط Google Play أو App Store أولاً.'); return }
    setMediaImporting(true); setMessage('')
    try {
      const {data,error}=await supabase.functions.invoke('import-store-media',{body:{url:mediaImportUrl.trim()}})
      if(error) throw error
      if(!data?.success) throw new Error(data?.error||'لم يتم العثور على صور في صفحة المتجر.')
      setAdminEdit(old=>({...old,icon_url:data.icon_url||old.icon_url||'',screenshots_text:data.screenshots?.length?data.screenshots.join('\n'):old.screenshots_text||''}))
      setMessage('تم جلب '+(data.screenshots?.length||0)+' لقطة شاشة. راجع المعاينة ثم احفظ.')
    } catch(error) { setMessage('تعذر جلب الصور: '+(error.message||'خطأ غير معروف')) }
    finally { setMediaImporting(false) }
  }

  async function saveAdminEdit(e) {
    e.preventDefault()
    const {id,category_ids,tag_ids,screenshots_text,platforms,...values}=adminEdit
    const enabledPlatforms=Object.entries(platforms||{}).filter(([,value])=>value.enabled)
    if(!enabledPlatforms.length){setMessage('يجب اختيار منصة واحدة على الأقل.');return}
    const missingPlatformUrl=enabledPlatforms.find(([platform,value])=>!(platform==='web'?value.website_url:value.store_url)?.trim())
    if(missingPlatformUrl){setMessage('أدخل رابط '+platformNames[missingPlatformUrl[0]]+' قبل الحفظ.');return}
    const {error}=await supabase.from('apps').update({...values,category_id:(category_ids||[])[0]||null}).eq('id',id)
    if(error){setMessage('تعذر حفظ بيانات التطبيق: '+error.message);return}
    const {error:catDeleteError}=await supabase.from('app_categories').delete().eq('app_id',id)
    if(catDeleteError){setMessage('تم حفظ البيانات، لكن تعذر تحديث التصنيفات: '+catDeleteError.message);return}
    if(category_ids?.length){const {error:catError}=await supabase.from('app_categories').insert(category_ids.map(category_id=>({app_id:id,category_id})));if(catError){setMessage('تعذر حفظ التصنيفات: '+catError.message);return}}
    const {error:tagDeleteError}=await supabase.from('app_tags').delete().eq('app_id',id)
    if(tagDeleteError){setMessage('تم حفظ البيانات، لكن تعذر تحديث الوسوم: '+tagDeleteError.message);return}
    if(tag_ids?.length){const {error:tagError}=await supabase.from('app_tags').insert(tag_ids.map(tag_id=>({app_id:id,tag_id})));if(tagError){setMessage('تعذر حفظ الوسوم: '+tagError.message);return}}
    const {error:platformDeleteError}=await supabase.from('app_platforms').delete().eq('app_id',id)
    if(platformDeleteError){setMessage('تم حفظ البيانات، لكن تعذر تحديث المنصات: '+platformDeleteError.message);return}
    const platformRows=Object.entries(platforms||{}).filter(([,v])=>v.enabled).map(([platform,v])=>({app_id:id,platform,store_url:platform==='web'?null:(v.store_url||'').trim()||null,website_url:platform==='web'?(v.website_url||'').trim()||null:null}))
    const platformValue=platformRows.length>1?'multi':(platformRows[0]?.platform||'android')
    const {error:platformValueError}=await supabase.from('apps').update({platform:platformValue}).eq('id',id)
    if(platformValueError){setMessage('تم حفظ البيانات، لكن تعذر تحديث نوع المنصة: '+platformValueError.message);return}
    if(platformRows.length){const {error:platformError}=await supabase.from('app_platforms').insert(platformRows);if(platformError){setMessage('تعذر حفظ روابط المنصات: '+platformError.message);return}}
    const {error:shotDeleteError}=await supabase.from('app_screenshots').delete().eq('app_id',id)
    if(shotDeleteError){setMessage('تم حفظ البيانات، لكن تعذر تحديث الصور: '+shotDeleteError.message);return}
    const screenshotRows=(screenshots_text||'') .split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((image_url,i)=>({app_id:id,image_url,alt_text:values.name,sort_order:i}))
    if(screenshotRows.length){const {error:shotError}=await supabase.from('app_screenshots').insert(screenshotRows);if(shotError){setMessage('تعذر حفظ الصور: '+shotError.message);return}}
    setMessage('تم تحديث بيانات التطبيق وتصنيفاته وصوره وروابط منصاته.')
    setAdminEdit(null);await refreshCatalog();await refreshAdmin()
  }
  async function archiveApp(id) {
    if(!confirm('هل تريد أرشفة هذا التطبيق؟ لن يظهر للزوار ولن تُحذف بياناته.'))return
    const {error}=await supabase.from('apps').update({status:'archived'}).eq('id',id)
    setMessage(error?error.message:'تمت أرشفة التطبيق.')
    if(!error){await refreshCatalog();await refreshAdmin()}
  }
  async function createCategory(e) {
    e.preventDefault()
    const {error}=await supabase.from('categories').insert({name_ar:categoryForm.name_ar,slug:categoryForm.slug||slug(categoryForm.name_ar),icon:categoryForm.icon,sort_order:categories.length+1,is_active:true})
    setMessage(error?'تعذر إضافة التصنيف: '+error.message:'تمت إضافة التصنيف.')
    if(!error){setCategoryForm({name_ar:'',slug:'',icon:'▦'});await refreshCatalog();await refreshAdmin()}
  }
  async function updateReport(id,status) {
    const {error}=await supabase.from('app_reports').update({status,resolved_at:status==='resolved'?new Date().toISOString():null}).eq('id',id)
    setMessage(error?error.message:'تم تحديث حالة البلاغ.')
    if(!error)refreshAdmin()
  }

  async function setPromotion() {
    if(!promoAppId){setMessage('اختر تطبيقاً أولاً.');return}
    const {error}=await supabase.from('promoted_apps').upsert({app_id:promoAppId,placement:promoPlacement,sort_order:0,starts_at:new Date().toISOString(),is_active:true},{onConflict:'app_id,placement'})
    setMessage(error?error.message:'تمت إضافة التطبيق إلى القسم المحدد.')
    if(!error)refreshCatalog()
  }
  async function removePromotion(id) {
    const {error}=await supabase.from('promoted_apps').delete().eq('id',id)
    setMessage(error?error.message:'تم إيقاف الترويج.')
    if(!error)refreshCatalog()
  }

  async function toggleFavorite(appId) {
    if(!session){setLoginOpen(true);return}
    if(favorites.includes(appId)){
      const {error}=await supabase.from('favorites').delete().eq('user_id',session.user.id).eq('app_id',appId)
      if(!error)setFavorites(old=>old.filter(id=>id!==appId))
    }else{
      const {error}=await supabase.from('favorites').insert({user_id:session.user.id,app_id:appId})
      if(!error)setFavorites(old=>[...old,appId])
    }
  }
  async function reportApp(appId) {
    if(!session){setLoginOpen(true);return}
    const details=prompt('اكتب تفاصيل البلاغ:')
    if(details===null)return
    const {error}=await supabase.from('app_reports').insert({app_id:appId,reporter_id:session.user.id,reason:'other',details})
    setMessage(error?'تعذر إرسال البلاغ: '+error.message:'تم إرسال البلاغ إلى الإدارة.')
  }
  async function openDownload(app,platform,source) {
    let url=source?.external_url||null
    if(source?.storage_path){
      const popup=window.open('about:blank','_blank')
      if(popup) popup.opener=null
      const {data,error}=await supabase.storage.from('app-files').createSignedUrl(source.storage_path,3600)
      if(error||!data?.signedUrl){popup?.close();setMessage('تعذر إنشاء رابط تنزيل آمن للملف.');return}
      url=data.signedUrl
      if(popup) popup.location.href=url
      else location.href=url
    }else{
      if(!url){
        const p=(app.app_platforms||[]).find(x=>x.platform===platform)
        url=p?.store_url||p?.website_url||null
      }
      if(!url)return
      window.open(url,'_blank','noopener,noreferrer')
    }
    await supabase.from('app_download_events').insert({app_id:app.id,platform,source_id:source?.id||null})
    refreshCatalog()
  }

  async function saveProfile(e){e.preventDefault();if(!session?.user||!supabase)return;const name=profileName.trim();if(!name){setMessage('يرجى إدخال الاسم.');return}setProfileSaving(true);setMessage('');const {error}=await supabase.from('profiles').update({full_name:name,updated_at:new Date().toISOString()}).eq('id',session.user.id);if(error)setMessage('تعذر حفظ بيانات الحساب: '+error.message);else{setProfile(old=>({...old,full_name:name}));setMessage('تم حفظ بيانات الحساب.')}setProfileSaving(false)}
  async function signOut(){if(!supabase)return;const {error}=await supabase.auth.signOut();if(error){setMessage('تعذر تسجيل الخروج: '+error.message);return}setSession(null);setProfile(null);setDeveloper(null);setMyApps([]);setFavorites([]);setRoute('home');location.hash='/'}
  const selectedCategory=route.startsWith('category/')?route.slice('category/'.length):category
  const categoryApps=apps.filter(a=>a.category?.slug===selectedCategory||a.categories?.some(c=>c.slug===selectedCategory))
  const developerApps=route.startsWith('developer-profile/')&&publicDeveloper?apps.filter(a=>a.developer_id===publicDeveloper.id):[]
  const publisherApps=apps.filter(a=>a.listing_source==='admin')
  const relatedApps=detail?apps.filter(a=>a.id!==detail.id&&a.category_id===detail.category_id).slice(0,4):[]
  const detailPromoted=detail?apps.filter(a=>a.id!==detail.id&&promotions.some(p=>p.placement==='promoted'&&p.app_id===a.id)).slice(0,4):[]

  const searchBox = <div className="search-wrap">
    <div className="search"><span>⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث عن تطبيق أو مطور أو تصنيف..." aria-label="البحث"/>{query&&<button type="button" className="clear-search" onClick={()=>setQuery('')}>×</button>}</div>
    {query.trim().length>=2&&<div className="search-results">{searchResults.length?searchResults.map((r,i)=><a key={r.type+'-'+i} href={r.href} onClick={()=>setQuery('')}><i>{r.icon}</i><span><b>{r.title}</b><small>{r.subtitle}</small></span><em>←</em></a>):<div className="search-no-results">لا توجد نتائج مطابقة لعبارة «{query}»</div>}</div>}
  </div>

  return <div className="shell">
    <header className="header">
      <a className="brand" href="#/"><span className="brand-logo">س</span><span><b>متجر تطبيقات سوريا</b><small>التطبيقات السورية في مكان واحد</small></span></a>
      <nav><a className={route==='home'?'active':''} href="#/">الرئيسية</a><a className={route==='categories'||route.startsWith('category/')?'active':''} href="#/categories">التصنيفات</a><a className={route==='developer'?'active':''} href="#/developer">للمطورين</a></nav>
      {session?<div className="user-actions">{isAdmin&&<a href="#/admin">الإدارة</a>}<a href="#/dashboard">حسابي</a><span>{profile?.full_name||session.user.email}</span><button className="text-button" onClick={signOut}>خروج</button></div>:<button className="small-button" onClick={()=>{setAuthMode('login');setLoginOpen(true)}}>تسجيل الدخول</button>}
    </header>

    {route==='home'&&<main>
      <section className="hero store-hero">
        <div className="hero-copy"><span className="eyebrow">متجر تطبيقات سوريا</span><h1>اكتشف تطبيقك التالي.</h1><p>تطبيقات وخدمات سورية في مكان واحد، مع معلومات واضحة وروابط تنزيل موثوقة.</p>{searchBox}<div className="hero-points"><span>✓ تطبيقات تمت مراجعتها</span><span>↗ روابط ومصادر واضحة</span></div></div>
       </section>
      <div className="store-shortcuts"><a href="#/categories">استكشاف التصنيفات</a><a href="#trending">اختيارات المتجر</a><a href="#popular">الأكثر تحميلاً</a><a href="#new">أُضيفت حديثاً</a></div>
      <section className="section" id="categories"><div className="section-head"><div><small>تصفح حسب المجال</small><h2>التصنيفات</h2></div><a href="#/categories">كل التصنيفات ←</a></div><div className="categories">{categoriesView.map((c,i)=><a key={c.id||c.slug} className="category" href={'#/category/'+c.slug}><i>{c.icon||defaults[i]?.[2]||'◈'}</i><b>{c.name_ar}</b></a>)}</div></section>
      {loading?<div className="empty">جارٍ تحميل التطبيقات...</div>:<>{catalogError&&<div className="empty">تعذر تحميل بعض بيانات الدليل: {catalogError}</div>}
        {homeSections.map((section,index)=>{const categoryIndex=categoriesView.findIndex(c=>c.slug===section.key);const layout=section.key==='trending'?'grid':section.key==='government'?'tile':section.key==='popular'||section.key==='new'?'shelf':section.key==='communication'?'list':(['compact','grid','shelf','list'][Math.max(0,categoryIndex)%4]);return <AppSection key={section.key} id={section.key} title={section.title} subtitle={section.subtitle} items={section.items} layout={layout} href={categoryIndex>=0?'#/category/'+section.key:'#/categories'}/>})}
        {!apps.length&&<div className="empty">لم تتم إضافة تطبيقات بعد.</div>}
      </>}
      <section className="developer-banner"><div><small>هل أنت مطور تطبيقات؟</small><h2>أضف تطبيقك إلى الدليل السوري</h2><p>قدّم تطبيقك للمراجعة واجعله متاحاً للباحثين عن الخدمات السورية.</p></div><a href="#/developer">انضم كمطور ←</a></section>
    </main>}

    {route==='categories'&&<main className="inner"><div className="page-title"><small>اكتشف التطبيقات</small><h1>جميع التصنيفات</h1><p>اختر مجالاً لعرض التطبيقات المنشورة ضمنه.</p></div><div className="categories category-page">{categoriesView.map((c,i)=><a key={c.id||c.slug} className="category" href={'#/category/'+c.slug}><i>{c.icon||defaults[i]?.[2]||'◈'}</i><b>{c.name_ar}</b></a>)}</div></main>}

    {route.startsWith('category/')&&<main className="inner"><a className="back" href="#/">← الرئيسية</a><div className="page-title"><small>التصنيف</small><h1>{categoriesView.find(c=>c.slug===selectedCategory)?.name_ar||'التطبيقات'}</h1><p>{categoryApps.length} تطبيق منشور</p></div><div className="app-grid">{categoryApps.map(a=><AppCard key={a.id} app={a}/>)}</div>{!categoryApps.length&&<div className="empty">لا توجد تطبيقات منشورة في هذا التصنيف حالياً.</div>}</main>}

    {route==='publisher'&&<main className="inner"><a className="back" href="#/">← الرئيسية</a><div className="page-title"><small>الناشر</small><h1>متجر تطبيقات سوريا</h1><p>التطبيقات التي أضافتها إدارة المتجر مباشرة.</p></div><div className="app-grid">{publisherApps.map(a=><AppCard key={a.id} app={a}/>)}</div>{!publisherApps.length&&<div className="empty">لا توجد تطبيقات ضمن هذه الصفحة حالياً.</div>}</main>}

    {route.startsWith('developer-profile/')&&<main className="inner"><a className="back" href="#/">← الرئيسية</a>{publicDeveloper?<><div className="page-title"><small>المطور</small><h1>{publicName(publicDeveloper)}</h1><p>{publicDeveloper.description||'تطبيقات منشورة في متجر تطبيقات سوريا.'}</p>{publicDeveloper.website_url&&<a className="secondary" href={publicDeveloper.website_url} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}</div><div className="app-grid">{developerApps.map(a=><AppCard key={a.id} app={a}/>)}</div>{!developerApps.length&&<div className="empty">لا توجد تطبيقات منشورة لهذا المطور حالياً.</div>}</>:<div className="empty">جارٍ تحميل صفحة المطور...</div>}</main>}

    {route.startsWith('app/')&&<main className="inner narrow">{detail?<><a className="back" href="#/">← العودة للتطبيقات</a><article className="detail">
      <div className="detail-top"><div className="app-icon large">{detail.icon_url?<img src={detail.icon_url} alt=""/>:initials(detail.name)}</div><div className="detail-heading"><small><a href={'#/category/'+(detail.category?.slug||'')}>{detail.category?.name_ar||'تطبيق سوري'}</a></small><h1>{detail.name}</h1><p>{detail.tagline}</p>
        {detail.listing_source==='admin'?<><a className="publisher-link" href="#/publisher">الناشر: متجر تطبيقات سوريا</a>{detail.original_developer_name&&<small className="original-developer">المطور: {detail.original_developer_name}</small>}</>:<a className="developer-link" href={detail.developer_id?'#/developer-profile/'+detail.developer_id:'#/developer'}>المطور: {publicName(detail.developer)}</a>}
      </div></div>
      <div className="detail-actions">{detail.app_platforms?.length>0&&<button className="primary detail-install" onClick={()=>{const p=detail.app_platforms.find(x=>x.platform==='android')||detail.app_platforms[0];const source=(detail.app_download_sources||[]).find(x=>x.platform===p.platform&&x.status==='published');openDownload(detail,p.platform,p.store_url||p.website_url?null:source)}}>تنزيل التطبيق ↓</button>}{isAdmin&&<button className="approve" onClick={()=>openAdminEdit(detail)}>✎ تعديل التطبيق</button>}<button className="secondary" onClick={()=>toggleFavorite(detail.id)}>{favorites.includes(detail.id)?'★ في المفضلة':'☆ أضف للمفضلة'}</button><button className="secondary" onClick={()=>reportApp(detail.id)}>إبلاغ عن التطبيق</button></div>
      <div className="detail-facts">{(detail.app_platforms||[]).map(p=><span key={p.id}>{platformNames[p.platform]}</span>)}{(detail.app_tags||[]).map((x,i)=>x.tag&&<span className="detail-tag" key={i}>{x.tag.name}</span>)}</div>
      <div className="platform-downloads"><h3>المنصات والتنزيل</h3>{(detail.app_platforms||[]).map(p=><div className="platform-row" key={p.id}><b>{platformNames[p.platform]}</b><div className="platform-links">{p.store_url&&<button className="primary" onClick={()=>openDownload(detail,p.platform,null)}>{p.platform==='android'?'Google Play':p.platform==='ios'?'App Store':'فتح الموقع'} ↗</button>}{p.website_url&&<button className="secondary" onClick={()=>openDownload(detail,p.platform,null)}>زيارة الموقع ↗</button>}{(detail.app_download_sources||[]).filter(s=>s.platform===p.platform&&s.status==='published').map(s=><button key={s.id} className="secondary" onClick={()=>openDownload(detail,p.platform,s)}>{s.label||('تنزيل مباشر'+(s.version_name?' · '+s.version_name:''))} ↓</button>)}</div></div>)}
        {!(detail.app_platforms||[]).length&&(detail.app_versions||[]).filter(v=>v.status==='published').map(v=><a key={v.id} className="primary" href={v.external_url} target="_blank" rel="noreferrer">مصدر التنزيل ↗</a>)}
      </div>
      {(detail.app_screenshots||[]).length>0&&<div className="screenshots"><h3>صور التطبيق</h3><div>{detail.app_screenshots.sort((a,b)=>a.sort_order-b.sort_order).map(s=><img key={s.id} src={s.image_url} alt={s.alt_text||detail.name}/>)}</div></div>}
      <div className="description"><h3>حول التطبيق</h3><p>{detail.description}</p></div>
      {detail.website_url&&<a className="secondary official-site" href={detail.website_url} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}
      <div className="notice">يتم توجيهك إلى روابط التنزيل التي أضيفت وراجعتها إدارة المتجر. تحقق دائماً من اسم الناشر داخل المتجر الرسمي.</div>
    </article>
    {relatedApps.length>0&&<AppSection title="تطبيقات مشابهة" subtitle="من التصنيف نفسه" items={relatedApps}/>}
    {detailPromoted.length>0&&<AppSection title="تطبيقات ننصحك بها" subtitle="ترشيحات إدارة المتجر" items={detailPromoted}/>}
    </>:<div className="empty">جارٍ تحميل تفاصيل التطبيق...</div>}</main>}

    {route==='developer'&&<main className="inner narrow"><div className="page-title"><small>بوابة المطورين</small><h1>انشر تطبيقك في الدليل السوري</h1><p>أنشئ حساباً، ثم أرسل بيانات المطور إلى الإدارة لاعتمادها.</p></div>{!session?<div className="panel"><b>تسجيل الدخول مطلوب</b><p>أنشئ حساباً بالبريد وكلمة المرور، ثم أكمل طلب اعتماد المطور.</p><button className="primary" onClick={()=>{setAuthMode('signup');setLoginOpen(true)}}>إنشاء حساب</button></div>:developer?<div className="panel"><b>{developer.status==='approved'?'حساب المطور معتمد':developer.status==='rejected'?'تم رفض طلب اعتمادك':developer.status==='suspended'?'حساب المطور موقوف':'طلبك قيد المراجعة'}</b><p>{developer.status==='approved'?'يمكنك إدارة تطبيقاتك من لوحة المطور.':'ستظهر لك لوحة المطور بعد اعتماد الحساب.'}</p>{developer.status==='approved'&&<a className="primary" href="#/dashboard">فتح لوحة المطور</a>}</div>:<form className="panel form" onSubmit={applyDeveloper}><b>طلب حساب مطور</b>
      <label>الاسم الكامل<input required value={devForm.full_name} onChange={e=>setDevForm({...devForm,full_name:e.target.value})}/></label>
      <label>اسم الشركة أو الجهة (اختياري)<input value={devForm.organization_name} onChange={e=>setDevForm({...devForm,organization_name:e.target.value})}/></label>
      <div className="form-row"><label>رقم الهاتف<input value={devForm.phone} onChange={e=>setDevForm({...devForm,phone:e.target.value})}/></label><label>واتساب<input value={devForm.whatsapp} onChange={e=>setDevForm({...devForm,whatsapp:e.target.value})}/></label></div>
      <label>الموقع الإلكتروني<input type="url" value={devForm.website_url} onChange={e=>setDevForm({...devForm,website_url:e.target.value})}/></label>
      <label>نبذة تعريفية<textarea value={devForm.description} onChange={e=>setDevForm({...devForm,description:e.target.value})}/></label>
      <button className="primary">إرسال طلب الاعتماد</button>{message&&<p className="message">{message}</p>}</form>}</main>}

    {route==='submit'&&<main className="inner narrow"><div className="page-title"><small>{isAdmin?'إدارة التطبيقات':'بوابة المطورين'}</small><h1>{isAdmin?'إضافة تطبيق إدارياً':'إرسال تطبيق للمراجعة'}</h1><p>يمكن اختيار Android وApple والويب معاً. يمكن إضافة رابط المتجر وملف APK في الوقت نفسه.</p></div>{!session?<div className="panel"><b>تسجيل الدخول مطلوب</b><button className="primary" onClick={()=>{setAuthMode('login');setLoginOpen(true)}}>تسجيل الدخول</button></div>:!isAdmin&&!isApprovedDeveloper?<div className="panel"><b>حساب مطور معتمد مطلوب</b><a className="primary" href="#/developer">طلب اعتماد مطور</a></div>:<form className="panel form" onSubmit={submitApp}>
      <label>اسم التطبيق<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      <label>وصف مختصر<input value={form.tagline} onChange={e=>setForm({...form,tagline:e.target.value})}/></label>
      <label>الوصف الكامل<textarea required rows="4" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
      <div className="category-multi"><b>تصنيفات التطبيق</b><small>يمكن اختيار أكثر من تصنيف.</small><div>{categories.map(c=><label key={c.id}><input type="checkbox" checked={(form.category_ids||[]).includes(c.id)} onChange={e=>setForm({...form,category_ids:e.target.checked?[...(form.category_ids||[]),c.id]:(form.category_ids||[]).filter(id=>id!==c.id)})}/><span>{c.icon} {c.name_ar}</span></label>)}</div></div>
      <label>رابط الأيقونة<input type="url" value={form.icon_url} onChange={e=>setForm({...form,icon_url:e.target.value})}/></label>
      {isAdmin&&<label>اسم المطور الحقيقي (معلومة فقط، غير قابلة للضغط)<input value={form.original_developer_name} onChange={e=>setForm({...form,original_developer_name:e.target.value})}/></label>}
      <div className="platform-picker"><b>المنصات المتاحة</b><p>اختر منصة واحدة أو أكثر، وستظهر حقولها.</p>
        {Object.keys(platformNames).map(platform=><label className="platform-check" key={platform}><input type="checkbox" checked={form.platforms[platform].enabled} onChange={e=>setForm({...form,platforms:{...form.platforms,[platform]:{...form.platforms[platform],enabled:e.target.checked}}})}/><span>{platformNames[platform]}</span></label>)}
      </div>
      {form.platforms.android.enabled&&<div className="platform-form"><h3>Android</h3><label>رابط Google Play<input type="url" placeholder="https://play.google.com/store/apps/..." value={form.platforms.android.store_url} onChange={e=>setForm({...form,platforms:{...form.platforms,android:{...form.platforms.android,store_url:e.target.value}}})}/></label><label>رابط APK خارجي (اختياري)<input type="url" placeholder="رابط تنزيل مباشر" value={form.apk_url} onChange={e=>setForm({...form,apk_url:e.target.value})}/></label><label>أو رفع ملف APK<input type="file" accept=".apk,application/vnd.android.package-archive,application/octet-stream" onChange={e=>setForm({...form,apk_file:e.target.files?.[0]||null})}/></label>{form.apk_file&&<small>الملف المحدد: {form.apk_file.name}</small>}<div className="form-row"><label>رقم الإصدار<input value={form.version_name} onChange={e=>setForm({...form,version_name:e.target.value})}/></label><label>ملاحظات الإصدار<input value={form.release_notes} onChange={e=>setForm({...form,release_notes:e.target.value})}/></label></div></div>}
      {form.platforms.ios.enabled&&<div className="platform-form"><h3>Apple / iOS</h3><label>رابط App Store<input required type="url" placeholder="https://apps.apple.com/..." value={form.platforms.ios.store_url} onChange={e=>setForm({...form,platforms:{...form.platforms,ios:{...form.platforms.ios,store_url:e.target.value}}})}/></label></div>}
      {form.platforms.web.enabled&&<div className="platform-form"><h3>موقع الويب</h3><label>رابط الموقع<input required type="url" placeholder="https://example.com" value={form.platforms.web.website_url} onChange={e=>setForm({...form,platforms:{...form.platforms,web:{...form.platforms.web,website_url:e.target.value}}})}/></label></div>}
      <div className="notice">{isAdmin?'سيتم نشر التطبيق مباشرة من حساب الإدارة.':'لن يظهر التطبيق للزوار حتى تراجعه الإدارة وتوافق عليه.'} يمكن الجمع بين رابط المتجر وملف APK.</div>
      <button className="primary">{isAdmin?'إضافة ونشر التطبيق':'إرسال للمراجعة'}</button>{message&&<p className="message">{message}</p>}
    </form>}</main>}

    {route==='dashboard'&&<main className="inner">{!authReady?<div className="panel">جارٍ التحقق من جلسة الدخول...</div>:!session?<section className="panel access-panel"><h1>تسجيل الدخول مطلوب</h1><p>سجّل الدخول لعرض بيانات حسابك.</p><button className="primary" onClick={()=>{setAuthMode('login');setLoginOpen(true)}}>تسجيل الدخول</button></section>:<><div className="page-title"><small>حسابي</small><h1>{developer?'لوحة المطور':'الحساب الشخصي'}</h1><p>{developer?'تابع تطبيقاتك وإصداراتها وطلبات النقل والتعديلات.':'إدارة بياناتك الشخصية في متجر تطبيقات سوريا.'}</p></div>{!developer?<><div className="page-title"><small>الحساب الشخصي</small><h1>حسابي</h1><p>إدارة بياناتك الشخصية في متجر تطبيقات سوريا.</p></div><section className="panel form"><b>بيانات الحساب</b><form className="form" onSubmit={saveProfile}><label>الاسم الظاهر<input required value={profileName} onChange={e=>setProfileName(e.target.value)}/></label><label>البريد الإلكتروني<input type="email" value={session.user.email||''} disabled readOnly/></label><button className="primary" disabled={profileSaving}>{profileSaving?'جارٍ الحفظ...':'حفظ التعديلات'}</button></form></section><section className="panel"><b>هل أنت مطور تطبيقات؟</b><p>حسابك حالياً مستخدم عادي. لا يتم إنشاء حساب مطور إلا عندما تطلب ذلك بنفسك.</p><a className="primary" href="#/developer">طلب اعتماد مطور</a></section><section className="panel"><b>أمان الحساب</b><button className="secondary" onClick={()=>{setAuthMode('reset');setLoginOpen(true)}}>تغيير كلمة المرور</button></section><section className="panel"><button className="reject" onClick={signOut}>تسجيل الخروج</button></section></>:!isApprovedDeveloper?<><div className="page-title"><small>حالة طلب المطور</small><h1>حساب المطور</h1><p>طلب اعتمادك لم يصبح معتمداً بعد.</p></div><section className="panel"><a className="secondary" href="#/developer">متابعة طلب الاعتماد</a><button className="reject" onClick={signOut}>تسجيل الخروج</button></section></>:<>
      <div className="stats-grid"><div><b>{myApps.length}</b><small>إجمالي التطبيقات</small></div><div><b>{myApps.filter(a=>a.status==='published').length}</b><small>منشورة</small></div><div><b>{myApps.filter(a=>a.status==='pending').length}</b><small>قيد المراجعة</small></div></div>
      <div className="dashboard-actions"><a className="primary" href="#/submit">إضافة تطبيق جديد</a></div>
      {myApps.map(app=><section className="panel admin-panel" key={app.id}><div className="review-row"><div><strong>{app.name}</strong><small>{app.status==='published'?'منشور':app.status==='pending'?'قيد المراجعة':app.status==='rejected'?'مرفوض':'غير منشور'} · {app.category?.name_ar}</small>{app.rejection_reason&&<p>سبب الرفض: {app.rejection_reason}</p>}</div><a className="secondary" href={'#/app/'+app.slug}>عرض التطبيق</a></div>
        {app.status!=='archived'&&<><form className="form inline-form" onSubmit={e=>submitChange(e,app)}><b>طلب تعديل بيانات التطبيق</b><label>الوصف المختصر<input value={(changeDrafts[app.id]||{tagline:app.tagline||'',description:app.description||''}).tagline} onChange={e=>setChangeDrafts(old=>({...old,[app.id]:{...(old[app.id]||{tagline:app.tagline||'',description:app.description||''}),tagline:e.target.value}}))}/></label><label>الوصف الكامل<textarea value={(changeDrafts[app.id]||{tagline:app.tagline||'',description:app.description||''}).description} onChange={e=>setChangeDrafts(old=>({...old,[app.id]:{...(old[app.id]||{tagline:app.tagline||'',description:app.description||''}),description:e.target.value}}))}/></label><button className="secondary">إرسال التعديل للمراجعة</button></form>
        {app.status==='published'&&<>        <button className="secondary" onClick={()=>setVersionTarget(versionTarget===app.id?null:app.id)}>إضافة إصدار جديد</button>
        {versionTarget===app.id&&<form className="form inline-form" onSubmit={e=>submitVersion(e,app)}><label>المنصة<select value={versionDraft.platform} onChange={e=>setVersionDraft({...versionDraft,platform:e.target.value})}><option value="android">Android</option><option value="ios">Apple</option><option value="web">ويب</option></select></label><label>رقم الإصدار<input value={versionDraft.version_name} onChange={e=>setVersionDraft({...versionDraft,version_name:e.target.value})}/></label><label>رابط ملف خارجي<input type="url" value={versionDraft.external_url} onChange={e=>setVersionDraft({...versionDraft,external_url:e.target.value})}/></label><label>أو رفع ملف<input type="file" accept=".apk,application/vnd.android.package-archive,application/octet-stream" onChange={e=>setVersionDraft({...versionDraft,file:e.target.files?.[0]||null})}/></label><label>ملاحظات التحديث<textarea value={versionDraft.release_notes} onChange={e=>setVersionDraft({...versionDraft,release_notes:e.target.value})}/></label><button className="primary">إرسال الإصدار للمراجعة</button></form>}
        </>}
      </>}
      </section>)}
      <section className="panel admin-panel"><b>تطبيقات أضافتها الإدارة ويمكنك طلب نقلها إلى حسابك</b>{apps.filter(a=>a.listing_source==='admin').map(app=><div className="review-row" key={app.id}><div><strong>{app.name}</strong><small>الناشر الحالي: متجر تطبيقات سوريا</small></div><button className="secondary" onClick={()=>requestTransfer(app)}>طلب نقل التطبيق</button></div>)}{!apps.some(a=>a.listing_source==='admin')&&<p>لا توجد تطبيقات إدارية متاحة لطلب النقل.</p>}</section>
      {message&&<p className="message">{message}</p>}
     </>}</>}</main>}

    {route==='admin'&&<main className="inner admin-workspace" data-admin-tab={adminTab}>{!authReady?<div className="panel">جارٍ التحقق من جلسة الدخول...</div>:!session?<section className="panel access-panel"><div className="page-title"><small>منطقة محمية</small><h1>تسجيل الدخول مطلوب</h1><p>يجب تسجيل الدخول بحساب الإدارة للوصول إلى لوحة التحكم.</p></div><button className="primary" onClick={()=>{setAuthMode('login');setLoginOpen(true)}}>تسجيل الدخول</button><a className="back" href="#/">العودة إلى المتجر</a></section>:!isAdmin?<section className="panel access-panel"><h1>لا تملك صلاحية الوصول</h1><p>هذا القسم متاح لحسابات الإدارة فقط.</p><a className="back" href="#/">العودة إلى المتجر</a></section>:<><div className="page-title"><small>إدارة المتجر</small><h1>لوحة الإدارة</h1><p>إدارة التطبيقات والمطورين والمراجعات والترويج.</p></div>
      <div className="dashboard-actions"><a className="primary" href="#/submit">+ إضافة تطبيق إدارياً</a><button className="secondary" onClick={()=>{refreshCatalog();refreshAdmin()}}>تحديث البيانات ↻</button></div>
      {adminLoadError&&<p className="message admin-load-warning">تعذر تحميل بعض أقسام الإدارة: {adminLoadError}</p>}
      <nav className="admin-tabs" aria-label="أقسام لوحة الإدارة">{[['overview','الرئيسية'],['applications','التطبيقات'],['users','المستخدمون'],['developers','المطورون'],['categories','التصنيفات'],['requests','الطلبات والمراجعات'],['reports','البلاغات'],['promotions','الترويج'],['tags','الوسوم']].map(([key,label])=><button type="button" key={key} className={adminTab===key?'active':''} onClick={()=>setAdminTab(key)}>{label}</button>)}</nav>
      <div className="admin-overview-grid admin-tab-panel" data-admin-section="overview">
        <button type="button" onClick={()=>setAdminTab("applications")}><b>{adminData.allApps.length}</b><small>كل التطبيقات</small></button>
        <button type="button" onClick={()=>setAdminTab("requests")}><b>{adminData.apps.length+adminData.developers.length+adminData.sources.length+adminData.versions.length+adminData.changes.length+adminData.transfers.length}</b><small>طلبات بانتظار القرار</small></button>
        <button type="button" onClick={()=>setAdminTab("reports")}><b>{adminData.reports.length}</b><small>بلاغات مفتوحة</small></button>
        <button type="button" onClick={()=>setAdminTab("promotions")}><b>{promotions.length}</b><small>عناصر الترويج</small></button>
        <button type="button" onClick={()=>setAdminTab("applications")}><b>{downloadEvents.length}</b><small>عمليات تنزيل مسجلة</small></button>
      </div>
      <div className="admin-quick-links admin-tab-panel" data-admin-section="overview"><button type="button" onClick={()=>setAdminTab('requests')}>مراجعة الطلبات</button><button type="button" onClick={()=>setAdminTab('reports')}>البلاغات</button><button type="button" onClick={()=>setAdminTab('applications')}>إدارة التطبيقات</button><button type="button" onClick={()=>setAdminTab('categories')}>التصنيفات</button></div>
      <section id="admin-pending" className="panel admin-panel admin-tab-panel" data-admin-section="developers"><b>طلبات اعتماد المطورين ({adminData.developers.length})</b>{adminData.developers.map(d=><div className="review-row" key={d.id}><div><strong>{d.organization_name||d.full_name}</strong><small>{d.full_name} · {d.phone||'لا يوجد هاتف'} · واتساب {d.whatsapp||'—'}</small><small>{d.website_url||'لا يوجد موقع'}</small><p>{d.description}</p></div><div className="review-actions"><button className="approve" onClick={()=>moderateDeveloper(d.id,'approved')}>اعتماد</button><button className="reject" onClick={()=>moderateDeveloper(d.id,'rejected')}>رفض</button></div></div>)}{!adminData.developers.length&&<p>لا توجد طلبات اعتماد معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="developers"><b>إدارة حسابات المطورين ({adminData.allDevelopers.length})</b>{adminData.allDevelopers.map(d=><div className="review-row" key={d.id}><div><strong>{d.organization_name||d.full_name||'مطور'}</strong><small>{d.full_name||'—'} · {d.phone||'لا يوجد هاتف'} · {d.whatsapp||'لا يوجد واتساب'}</small><small>{d.website_url||'لا يوجد موقع'} · الحالة: {({pending:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض',suspended:'موقوف'})[d.status]||d.status}</small><p>{d.description}</p></div><div className="review-actions">{d.status!=='approved'&&<button className="approve" onClick={()=>moderateDeveloper(d.id,'approved')}>اعتماد / إعادة تفعيل</button>}{d.status==='approved'&&<button className="reject" onClick={()=>moderateDeveloper(d.id,'suspended')}>إيقاف الحساب</button>}{d.status==='pending'&&<button className="secondary" onClick={()=>moderateDeveloper(d.id,'rejected')}>رفض</button>}</div></div>)}{!adminData.allDevelopers.length&&<p>لا توجد حسابات مطورين مسجلة حتى الآن.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>تطبيقات بانتظار المراجعة ({adminData.apps.length})</b>{adminData.apps.map(a=><div className="review-row" key={a.id}><div><strong>{a.name}</strong><small>{a.listing_source==='admin'?'إضافة إدارية':publicName(a.developer)}</small><p>{a.tagline}</p></div><div className="review-actions"><button className="approve" onClick={()=>approveApp(a.id)}>قبول ونشر</button><button className="reject" onClick={()=>rejectApp(a.id)}>رفض</button></div></div>)}{!adminData.apps.length&&<p>لا توجد تطبيقات معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>إصدارات التطبيقات المرفوعة ({adminData.versions.length})</b>{adminData.versions.map(v=><div className="review-row" key={v.id}><div><strong>{v.app?.name||'تطبيق'}</strong><small>الإصدار {v.version_name} · {v.source_type==='hosted_apk'?'ملف مستضاف':v.source_type==='external_apk'?'رابط APK خارجي':'رابط رسمي'}</small><p>{v.release_notes||'لا توجد ملاحظات إصدار.'}</p></div><div className="review-actions"><button className="approve" onClick={()=>moderateVersion(v.id,'published')}>اعتماد الإصدار</button><button className="reject" onClick={()=>moderateVersion(v.id,'rejected')}>رفض</button></div></div>)}{!adminData.versions.length&&<p>لا توجد إصدارات معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>مصادر تنزيل وإصدارات جديدة ({adminData.sources.length})</b>{adminData.sources.map(s=><div className="review-row" key={s.id}><div><strong>{s.app?.name||'تطبيق'}</strong><small>{platformNames[s.platform]} · {s.version_name||'إصدار جديد'} · {s.source_type==='hosted_file'?'ملف مرفوع':'رابط خارجي'}</small></div><div className="review-actions"><button className="approve" onClick={()=>moderateSource(s.id,'published')}>اعتماد</button><button className="reject" onClick={()=>moderateSource(s.id,'rejected')}>رفض</button></div></div>)}{!adminData.sources.length&&<p>لا توجد مصادر تنزيل معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>طلبات تعديل التطبيقات ({adminData.changes.length})</b>{adminData.changes.map(item=><div className="review-row" key={item.id}><div><strong>{item.app?.name}</strong><small>المطور: {publicName(item.developer)}</small><p>{item.payload?.tagline}</p></div><div className="review-actions"><button className="approve" onClick={()=>moderateChange(item,'approved')}>اعتماد</button><button className="reject" onClick={()=>moderateChange(item,'rejected')}>رفض</button></div></div>)}{!adminData.changes.length&&<p>لا توجد تعديلات معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>طلبات نقل التطبيقات إلى المطورين ({adminData.transfers.length})</b>{adminData.transfers.map(item=><div className="review-row" key={item.id}><div><strong>{item.app?.name}</strong><small>طالب النقل: {publicName(item.developer)}</small><p>{item.message}</p></div><div className="review-actions"><button className="approve" onClick={()=>moderateTransfer(item,'approved')}>موافقة ونقل</button><button className="reject" onClick={()=>moderateTransfer(item,'rejected')}>رفض</button></div></div>)}{!adminData.transfers.length&&<p>لا توجد طلبات نقل معلقة.</p>}</section>
      <section id="admin-promotions" className="panel admin-panel admin-tab-panel" data-admin-section="promotions"><b>ترويج التطبيقات والتحكم بالأقسام</b><div className="form-row"><label>التطبيق<select value={promoAppId} onChange={e=>setPromoAppId(e.target.value)}><option value="">اختر تطبيقاً</option>{apps.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>القسم<select value={promoPlacement} onChange={e=>setPromoPlacement(e.target.value)}><option value="trending">التطبيقات الرائجة</option><option value="promoted">تطبيقات ننصحك بها</option></select></label></div><button className="primary" onClick={setPromotion}>إضافة إلى القسم</button>{promotions.map(p=><div className="review-row" key={p.id}><div><strong>{apps.find(a=>a.id===p.app_id)?.name||'تطبيق'}</strong><small>{p.placement==='trending'?'رائج':'ترشيح الإدارة'}</small></div><button className="reject" onClick={()=>removePromotion(p.id)}>إزالة</button></div>)}</section>
      <section id="admin-reports" className="panel admin-panel admin-tab-panel" data-admin-section="reports"><b>البلاغات ({adminData.reports.length})</b>{adminData.reports.map(r=><div className="review-row" key={r.id}><div><strong>{r.app?.name||'تطبيق'}</strong><small>{r.reason} · {r.details||'دون تفاصيل'}</small></div><div className="review-actions">{r.status==='open'&&<button className="secondary" onClick={()=>updateReport(r.id,'reviewing')}>قيد المعالجة</button>}<button className="approve" onClick={()=>updateReport(r.id,'resolved')}>تم الحل</button><button className="reject" onClick={()=>updateReport(r.id,'dismissed')}>إغلاق</button></div></div>)}{!adminData.reports.length&&<p>لا توجد بلاغات مفتوحة.</p>}</section>
      <section id="admin-categories" className="panel admin-panel admin-tab-panel" data-admin-section="categories"><b>إدارة التصنيفات</b><form className="form form-row" onSubmit={createCategory}><label>اسم التصنيف<input required value={categoryForm.name_ar} onChange={e=>setCategoryForm({...categoryForm,name_ar:e.target.value})}/></label><label>الأيقونة<input value={categoryForm.icon} onChange={e=>setCategoryForm({...categoryForm,icon:e.target.value})}/></label><button className="primary">إضافة تصنيف</button></form><div className="category-admin-list">{adminData.categories.map(c=><div className="category-admin-row" key={c.id}><span>{c.icon} {c.name_ar} {!c.is_active&&<small> (مخفي)</small>}</span><div><button type="button" className="secondary" onClick={()=>editCategory(c)}>تعديل</button><button type="button" className={c.is_active?'reject':'approve'} onClick={()=>toggleCategoryActive(c)}>{c.is_active?'إخفاء':'تفعيل'}</button></div></div>)}</div></section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="users"><b>حسابات المستخدمين ({adminData.users.length})</b><div className="admin-app-tools"><input aria-label="بحث في المستخدمين" placeholder="ابحث بالاسم أو معرّف الحساب..." value={adminUserQuery} onChange={e=>setAdminUserQuery(e.target.value)}/></div>{adminData.users.filter(u=>normalize(u.full_name||'').includes(normalize(adminUserQuery))||u.id.toLowerCase().includes(normalize(adminUserQuery))).map(u=><div className="review-row" key={u.id}><div><strong>{u.full_name||'مستخدم بلا اسم'}</strong><small>نوع الحساب: {u.role==='admin'?'مدير':'مستخدم'} · تاريخ التسجيل: {new Date(u.created_at).toLocaleDateString('ar')}</small><small dir="ltr">{u.id}</small></div><span>عرض فقط</span></div>)}{!adminData.users.length&&<p>لا توجد حسابات ظاهرة أو لا تسمح صلاحيات قاعدة البيانات بعرضها.</p>}<p className="notice">إدارة الحظر وتعطيل تسجيل الدخول غير متاحة حالياً من الواجهة؛ لن أضع زر تعطيل لا ينفّذ إجراءً آمناً في قاعدة البيانات.</p></section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="tags"><b>إدارة الوسوم ({adminData.tags.length})</b><p>الوسوم تصف التطبيق بصفات تتجاوز التصنيف، مثل: حكومي، رسمي، دفع إلكتروني، بدون إنترنت.</p><form className="form form-row" onSubmit={createTag}><label>اسم الوسم<input required value={tagForm.name} onChange={e=>setTagForm({...tagForm,name:e.target.value})}/></label><label>المعرّف (اختياري)<input dir="ltr" value={tagForm.slug} onChange={e=>setTagForm({...tagForm,slug:e.target.value})} placeholder="official"/></label><button className="primary">إضافة وسم</button></form><div className="category-admin-list">{adminData.tags.map(tag=><div className="category-admin-row" key={tag.id}><span>{tag.name} <small dir="ltr">/{tag.slug}/</small> {!tag.is_active&&<small>(مخفي)</small>}</span><div><button type="button" className="secondary" onClick={()=>editTag(tag)}>تعديل</button><button type="button" className={tag.is_active?'reject':'approve'} onClick={()=>toggleTagActive(tag)}>{tag.is_active?'إخفاء':'تفعيل'}</button></div></div>)}</div>{!adminData.tags.length&&<p>لا توجد وسوم بعد. أضف الوسم الأول من النموذج أعلاه.</p>}</section>
      <section id="admin-applications" className="panel admin-panel admin-tab-panel" data-admin-section="applications"><b>إدارة جميع التطبيقات ({adminData.allApps.length})</b><div className="admin-app-tools"><input aria-label="بحث في التطبيقات" placeholder="ابحث باسم التطبيق..." value={adminAppQuery} onChange={e=>setAdminAppQuery(e.target.value)}/><select aria-label="تصفية حسب حالة التطبيق" value={adminAppStatus} onChange={e=>setAdminAppStatus(e.target.value)}><option value="all">كل الحالات</option><option value="published">منشور</option><option value="pending">قيد المراجعة</option><option value="rejected">مرفوض</option><option value="archived">مؤرشف</option><option value="draft">مسودة</option></select></div>{adminEdit&&<form className="form inline-form editor-form" onSubmit={saveAdminEdit}><b>محرر بيانات التطبيق الكامل</b><label>رابط صفحة التطبيق في Google Play أو App Store<input type="url" dir="ltr" placeholder="https://play.google.com/store/apps/details?id=..." value={mediaImportUrl} onChange={e=>setMediaImportUrl(e.target.value)}/></label><button type="button" className="secondary" disabled={mediaImporting||!mediaImportUrl.trim()} onClick={importStoreMedia}>{mediaImporting?"جارٍ جلب الصور...":"↓ جلب الأيقونة ولقطات الشاشة من المتجر"}</button><small>تُجلب الصور المتاحة فقط؛ راجعها قبل الحفظ.</small><div className="editor-grid"><label>اسم التطبيق<input required value={adminEdit.name} onChange={e=>setAdminEdit({...adminEdit,name:e.target.value})}/></label><label>وصف مختصر<input value={adminEdit.tagline||''} onChange={e=>setAdminEdit({...adminEdit,tagline:e.target.value})}/></label></div><label>الوصف الكامل<textarea rows="5" value={adminEdit.description||''} onChange={e=>setAdminEdit({...adminEdit,description:e.target.value})}/></label><label>رابط أيقونة التطبيق<input type="url" dir="ltr" placeholder="https://..." value={adminEdit.icon_url||''} onChange={e=>setAdminEdit({...adminEdit,icon_url:e.target.value})}/></label>{adminEdit.icon_url&&<div className="editor-preview"><img src={adminEdit.icon_url} alt="معاينة الأيقونة"/><small>معاينة الأيقونة</small></div>}<label>روابط صور/لقطات الشاشة (رابط واحد في كل سطر)<textarea rows="4" dir="ltr" placeholder="https://image-1.jpg&#10;https://image-2.jpg" value={adminEdit.screenshots_text||''} onChange={e=>setAdminEdit({...adminEdit,screenshots_text:e.target.value})}/></label>{(adminEdit.screenshots_text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).length>0&&<div className="screenshot-editor-preview">{(adminEdit.screenshots_text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((url,i)=><img key={i} src={url} alt={'معاينة الصورة '+(i+1)}/>)}</div>}<div className="category-multi"><b>تصنيفات التطبيق</b><small>اختر كل التصنيفات المناسبة.</small><div>{adminData.categories.map(c=><label key={c.id}><input type="checkbox" checked={(adminEdit.category_ids||[]).includes(c.id)} onChange={e=>setAdminEdit({...adminEdit,category_ids:e.target.checked?[...(adminEdit.category_ids||[]),c.id]:(adminEdit.category_ids||[]).filter(id=>id!==c.id)})}/><span>{c.icon} {c.name_ar}{!c.is_active?' (مخفي)':''}</span></label>)}</div></div><div className="category-multi"><b>وسوم التطبيق</b><small>يمكن اختيار أكثر من وسم، وهي مستقلة عن التصنيفات.</small><div>{adminData.tags.map(tag=><label key={tag.id}><input type="checkbox" checked={(adminEdit.tag_ids||[]).includes(tag.id)} onChange={e=>setAdminEdit({...adminEdit,tag_ids:e.target.checked?[...(adminEdit.tag_ids||[]),tag.id]:(adminEdit.tag_ids||[]).filter(id=>id!==tag.id)})}/><span>{tag.name}{!tag.is_active?" (مخفي)":""}</span></label>)}</div>{!adminData.tags.length&&<small>أضف وسوماً من تبويب الوسوم أولاً.</small>}</div><div className="platform-editor"><b>المنصات وروابطها</b>{Object.keys(platformNames).map(platform=><div key={platform}><label className="platform-check"><input type="checkbox" checked={adminEdit.platforms[platform].enabled} onChange={e=>setAdminEdit({...adminEdit,platforms:{...adminEdit.platforms,[platform]:{...adminEdit.platforms[platform],enabled:e.target.checked}}})}/><span>{platformNames[platform]}</span></label>{adminEdit.platforms[platform].enabled&&<input dir="ltr" type="url" placeholder={platform==='android'?'رابط Google Play':platform==='ios'?'رابط App Store':'رابط الموقع'} value={platform==='web'?adminEdit.platforms[platform].website_url:adminEdit.platforms[platform].store_url} onChange={e=>setAdminEdit({...adminEdit,platforms:{...adminEdit.platforms,[platform]:{...adminEdit.platforms[platform],[platform==='web'?'website_url':'store_url']:e.target.value}}})}/>}</div>)}</div><div className="editor-grid"><label>الموقع الرسمي<input type="url" dir="ltr" value={adminEdit.website_url||''} onChange={e=>setAdminEdit({...adminEdit,website_url:e.target.value})}/></label><label>سياسة الخصوصية<input type="url" dir="ltr" value={adminEdit.privacy_policy_url||''} onChange={e=>setAdminEdit({...adminEdit,privacy_policy_url:e.target.value})}/></label></div><label>اسم المطور الحقيقي<input value={adminEdit.original_developer_name||''} onChange={e=>setAdminEdit({...adminEdit,original_developer_name:e.target.value})}/></label><div className="review-actions"><button className="approve">حفظ جميع التعديلات</button><button type="button" className="reject" onClick={()=>setAdminEdit(null)}>إلغاء</button></div></form>}{adminData.allApps.filter(a=>(adminAppStatus==='all'||a.status===adminAppStatus)&&normalize(a.name).includes(normalize(adminAppQuery))).map(a=><div className="review-row" key={a.id}><div><strong>{a.name}</strong><small>{a.listing_source==='admin'?'إضافة إدارية':'رفع مطور'} · {({published:'منشور',pending:'قيد المراجعة',rejected:'مرفوض',archived:'مؤرشف',draft:'مسودة'})[a.status]||a.status}{a.is_featured?' · مميز':''} · تنزيلات مسجلة: {downloadEvents.filter(event=>event.app_id===a.id).length}</small></div><div className="review-actions">{a.status==='published'&&<a className="secondary" href={'#/app/'+a.slug}>عرض</a>}<button className="approve" onClick={()=>openAdminEdit(a)}>تعديل</button><button className="secondary" onClick={()=>toggleFeatured(a)}>{a.is_featured?'إلغاء التمييز':'تمييز'}</button>{a.status==='published'?<button className="reject" onClick={()=>archiveApp(a.id)}>أرشفة</button>:<button className="secondary" onClick={()=>restoreApp(a)}>{a.status==='archived'?'إعادة نشر':'إعادة للمراجعة'}</button>}</div></div>)}{!adminData.allApps.filter(a=>(adminAppStatus==='all'||a.status===adminAppStatus)&&normalize(a.name).includes(normalize(adminAppQuery))).length&&<p>لا توجد تطبيقات تطابق البحث أو التصفية.</p>}</section>
      {message&&<p className="message">{message}</p>}
    </>}</main>}

    {route==='reset-password'&&<main className="inner narrow">
      {!recoveryMode?<section className="panel access-panel"><div className="page-title"><small>أمان الحساب</small><h1>استعادة كلمة المرور</h1><p>لا توجد جلسة استعادة صالحة في هذه الصفحة. اطلب رابطاً جديداً للمتابعة.</p></div><button className="primary" onClick={()=>{setAuthMode('reset');setLoginOpen(true)}}>طلب رابط استعادة جديد</button><a className="back" href="#/">العودة إلى المتجر</a>{message&&<p className="message">{message}</p>}</section>:<><div className="page-title"><small>أمان الحساب</small><h1>تعيين كلمة مرور جديدة</h1><p>أدخل كلمة مرور جديدة لحسابك، ثم احفظ التغيير.</p></div><form className="panel form" onSubmit={updatePassword}>
        <label>كلمة المرور الجديدة<input type="password" minLength="8" required autoComplete="new-password" placeholder="8 أحرف على الأقل" value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)}/></label>
        <button className="primary" disabled={recoveryBusy}>{recoveryBusy?"جارٍ حفظ كلمة المرور...":"حفظ كلمة المرور"}</button>
        {message&&<p className="message">{message}</p>}
      </form></>}
    </main>}
    <footer><b>متجر تطبيقات سوريا</b><span>منصة مستقلة لاكتشاف التطبيقات والخدمات الرقمية السورية.</span><small>© {new Date().getFullYear()} جميع الحقوق محفوظة</small></footer>

    <nav className="mobile-store-nav" aria-label="التنقل الرئيسي">
      <a className={route==='home'?'active':''} href="#/"><span>⌂</span><small>الرئيسية</small></a>
      <a className={route==='categories'||route.startsWith('category/')?'active':''} href="#/categories"><span>▦</span><small>التصنيفات</small></a>
      <button type="button" onClick={()=>{setSearchFocus(true);if(route!=='home')location.hash='/';else document.querySelector('.store-hero .search input')?.focus()}}><span>⌕</span><small>بحث</small></button>
      {session?<a className={isAdmin?'active':''} href={isAdmin?'#/admin':'#/dashboard'}><span>{isAdmin?'⚙':'◉'}</span><small>{isAdmin?'الإدارة':'حسابي'}</small></a>:<button onClick={()=>{setAuthMode('login');setLoginOpen(true)}}><span>◉</span><small>حسابي</small></button>}
    </nav>

    {loginOpen&&<div className="overlay" onClick={()=>setLoginOpen(false)}><div className="login-panel" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setLoginOpen(false)}>×</button>
      {authMode==='recovery'?<><b>تعيين كلمة مرور جديدة</b><p>أدخل كلمة المرور الجديدة لحسابك.</p><form onSubmit={updatePassword}><input type="password" minLength="8" required placeholder="كلمة المرور الجديدة" value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)}/><button className="primary" disabled={recoveryBusy}>{recoveryBusy?"جارٍ الحفظ...":"حفظ كلمة المرور"}</button></form></>:
      authMode==='reset'?<><b>استعادة كلمة المرور</b><p>سنرسل رابط استعادة إلى بريدك الإلكتروني.</p><form onSubmit={sendRecovery}><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><button className="primary" disabled={recoveryBusy}>{recoveryBusy?"جارٍ الإرسال...":"إرسال رابط الاستعادة"}</button></form><button className="text-button" onClick={()=>setAuthMode('login')}>العودة لتسجيل الدخول</button></>:
      authMode==='signup'?<><b>إنشاء حساب جديد</b><p>استخدم بريدك الإلكتروني وكلمة مرور آمنة.</p><form onSubmit={signUp}><input required placeholder="الاسم الكامل" value={fullName} onChange={e=>setFullName(e.target.value)}/><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" minLength="8" required placeholder="كلمة المرور (8 أحرف على الأقل)" value={password} onChange={e=>setPassword(e.target.value)}/><button className="primary">إنشاء الحساب</button></form><button className="text-button" onClick={()=>setAuthMode('login')}>لدي حساب بالفعل</button></>:
      <><b>تسجيل الدخول</b><p>أدخل بريدك الإلكتروني وكلمة المرور.</p><form onSubmit={signIn}><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" required placeholder="كلمة المرور" value={password} onChange={e=>setPassword(e.target.value)}/><button className="primary">تسجيل الدخول</button></form><div className="auth-links"><button className="text-button" onClick={()=>setAuthMode('reset')}>نسيت كلمة المرور؟</button><button className="text-button" onClick={()=>setAuthMode('signup')}>إنشاء حساب</button></div></>}
      {message&&<p className="message">{message}</p>}
    </div></div>}
    {!isSupabaseConfigured&&<div className="dev-note">نسخة تطوير أولية — بانتظار إعداد Supabase</div>}
  </div>
}
