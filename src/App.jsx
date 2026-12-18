import { useEffect, useMemo, useState } from 'react'
import { supabase, isSupabaseConfigured } from './lib/supabase'

const defaults = [
  ['خدمات حكومية','government','🏛️'],['مصارف ومحافظ','finance','💳'],['تسوق','shopping','🛍️'],
  ['توصيل ونقل','delivery','🚚'],['تعليم','education','🎓'],['أخبار وإعلام','news','📰'],
  ['اتصالات','communication','📱'],['خدمات','services','🧰'],['أدوات','tools','⚙️'],['ألعاب','games','🎮']
]
const slug = s => s.toLowerCase().trim().replace(/[^a-z0-9\u0600-\u06ff]+/g,'-').replace(/^-|-$/g,'')
const initials = s => (s || '؟').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('')

export default function App() {
  const [apps,setApps] = useState([])
  const [categories,setCategories] = useState([])
  const [session,setSession] = useState(null)
  const [profile,setProfile] = useState(null)
  const [developer,setDeveloper] = useState(null)
  const [pendingApps,setPendingApps] = useState([])
  const [pendingDevelopers,setPendingDevelopers] = useState([])
  const [loading,setLoading] = useState(true)
  const [query,setQuery] = useState('')
  const [category,setCategory] = useState('all')
  const [route,setRoute] = useState(location.hash.replace(/^#\/?/, '') || 'home')
  const [detail,setDetail] = useState(null)
  const [message,setMessage] = useState('')
  const [email,setEmail] = useState('')
  const [loginOpen,setLoginOpen] = useState(false)
  const [devForm,setDevForm] = useState({organization_name:'',website_url:'',description:''})
  const [form,setForm] = useState({name:'',tagline:'',description:'',category_id:'',platform:'android',icon_url:'',website_url:'',version_name:'1.0',external_url:''})

  const isAdmin = profile?.role === 'admin'
  const isApprovedDeveloper = developer?.status === 'approved'

  async function refreshCatalog() {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    const [c,a] = await Promise.all([
      supabase.from('categories').select('id,name_ar,slug,icon').eq('is_active',true).order('sort_order'),
      supabase.from('apps').select('id,name,slug,tagline,description,icon_url,website_url,platform,is_featured,created_at,category:categories(name_ar,slug),developer:developers(organization_name),app_versions(version_name,external_url,status,created_at)').eq('status','published').order('is_featured',{ascending:false}).order('created_at',{ascending:false})
    ])
    if (!c.error) setCategories(c.data || [])
    if (!a.error) setApps(a.data || [])
    setLoading(false)
  }

  async function refreshAdmin() {
    if (!supabase || !isAdmin) return
    const [a,d] = await Promise.all([
      supabase.from('apps').select('id,name,tagline,created_at,developer:developers(organization_name)').eq('status','pending').order('created_at'),
      supabase.from('developers').select('id,organization_name,website_url,description,created_at').eq('status','pending').order('created_at')
    ])
    setPendingApps(a.data || [])
    setPendingDevelopers(d.data || [])
  }

  async function loadProfile(user) {
    if (!user || !supabase) { setProfile(null); setDeveloper(null); return }
    const [p,d] = await Promise.all([
      supabase.from('profiles').select('id,full_name,role').eq('id',user.id).maybeSingle(),
      supabase.from('developers').select('*').eq('user_id',user.id).maybeSingle()
    ])
    setProfile(p.data || null)
    setDeveloper(d.data || null)
  }

  useEffect(() => {
    refreshCatalog()
    if (!supabase) return
    supabase.auth.getSession().then(({data}) => {
      setSession(data.session)
      loadProfile(data.session?.user)
    })
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,next) => {
      setSession(next)
      queueMicrotask(() => loadProfile(next?.user))
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => { if (isAdmin) refreshAdmin() }, [isAdmin])

  useEffect(() => {
    const sync = () => {
      const next = location.hash.replace(/^#\/?/,'') || 'home'
      setRoute(next)
    }
    window.addEventListener('hashchange',sync)
    return () => window.removeEventListener('hashchange',sync)
  },[])

  useEffect(() => {
    async function loadDetail() {
      if (!route.startsWith('app/') || !supabase) { setDetail(null); return }
      const {data} = await supabase.from('apps').select('*,category:categories(name_ar),developer:developers(organization_name),app_versions(*)').eq('slug',decodeURIComponent(route.slice(4))).eq('status','published').maybeSingle()
      setDetail(data || null)
    }
    loadDetail()
  },[route])

  const filtered = useMemo(() => apps.filter(a => {
    const cat = category === 'all' || a.category?.slug === category
    const q = query.trim().toLowerCase()
    const match = !q || [a.name,a.tagline,a.description,a.developer?.organization_name].some(v => (v || '').toLowerCase().includes(q))
    return cat && match
  }),[apps,category,query])

  async function login(e) {
    e.preventDefault()
    if (!supabase) return
    const {error} = await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin + location.pathname}})
    setMessage(error ? error.message : 'أرسلنا رابط تسجيل الدخول إلى بريدك الإلكتروني.')
  }

  async function applyDeveloper(e) {
    e.preventDefault(); setMessage('')
    const {error} = await supabase.from('developers').insert({...devForm,user_id:session.user.id,status:'pending'})
    setMessage(error ? error.message : 'تم إرسال طلب اعتماد حساب المطور.')
    if (!error) loadProfile(session.user)
  }

  async function submitApp(e) {
    e.preventDefault(); setMessage('')
    const appStatus = isAdmin ? 'published' : 'pending'
    const {data:created,error} = await supabase.from('apps').insert({
      name:form.name,slug:slug(form.name)+'-'+Math.random().toString(36).slice(2,6),
      tagline:form.tagline,description:form.description,category_id:form.category_id || null,
      platform:form.platform,icon_url:form.icon_url || null,website_url:form.website_url || null,
      developer_id:developer?.id || null,submitted_by:session.user.id,status:appStatus
    }).select().single()
    if (error) { setMessage(error.message); return }
    const {error:versionError} = await supabase.from('app_versions').insert({
      app_id:created.id,version_name:form.version_name,source_type:'official_url',
      external_url:form.external_url,status:isAdmin?'published':'pending',
      created_by:session.user.id,published_at:isAdmin?new Date().toISOString():null
    })
    setMessage(versionError ? 'تم إنشاء سجل التطبيق لكن تعذرت إضافة الإصدار: '+versionError.message : (isAdmin?'تم نشر التطبيق.':'تم إرسال التطبيق للمراجعة.'))
    if (!versionError) { setForm({name:'',tagline:'',description:'',category_id:'',platform:'android',icon_url:'',website_url:'',version_name:'1.0',external_url:''}); refreshCatalog() }
  }

  async function approve(id) {
    const now = new Date().toISOString()
    const {error} = await supabase.from('apps').update({status:'published',reviewed_at:now,rejection_reason:null}).eq('id',id)
    if (!error) {
      await supabase.from('app_versions').update({status:'published',published_at:now}).eq('app_id',id)
      setMessage('تم نشر التطبيق.')
      setPendingApps(items => items.filter(item => item.id !== id))
      refreshCatalog(); refreshAdmin()
    } else setMessage(error.message)
  }

  async function reject(id) {
    const reason = prompt('سبب الرفض:')
    if (reason === null) return
    const {error} = await supabase.from('apps').update({status:'rejected',rejection_reason:reason,reviewed_at:new Date().toISOString()}).eq('id',id)
    setMessage(error ? error.message : 'تم رفض التطبيق.')
    setPendingApps(items => items.filter(item => item.id !== id))
  }

  async function approveDeveloper(id) {
    const {error} = await supabase.from('developers').update({status:'approved'}).eq('id',id)
    setMessage(error ? error.message : 'تم اعتماد حساب المطور.')
    if (!error) refreshAdmin()
  }

  async function rejectDeveloper(id) {
    const {error} = await supabase.from('developers').update({status:'rejected'}).eq('id',id)
    setMessage(error ? error.message : 'تم رفض طلب المطور.')
    if (!error) refreshAdmin()
  }

  async function signOut() { await supabase.auth.signOut(); location.hash = '/' }
  const pending = apps.filter(a=>a.status==='pending')
  const categoriesView = categories.length ? categories : defaults.map(x=>({name_ar:x[0],slug:x[1],icon:x[2]}))

  return <div className="shell">
    <header className="header">
      <a className="brand" href="#/"><span className="brand-logo">س</span><span><b>متجر تطبيقات سوريا</b><small>التطبيقات السورية في مكان واحد</small></span></a>
      <nav><a href="#/">الرئيسية</a><a href="#/categories">التصنيفات</a><a href="#/developer">للمطورين</a></nav>
      {session ? <div className="user-actions">{isAdmin&&<a href="#/admin">الإدارة</a>}<span>{profile?.full_name || session.user.email}</span><button className="text-button" onClick={signOut}>خروج</button></div> : <button className="small-button" onClick={()=>setLoginOpen(true)}>دخول المطورين</button>}
    </header>

    {route==='home' || route==='categories' ? <main>
      <section className="hero">
        <div className="hero-copy"><span className="eyebrow">منصة التطبيقات السورية</span><h1>كل التطبيقات السورية،<br/><em>في مكان واحد.</em></h1><p>اكتشف التطبيقات والخدمات الرقمية المرتبطة بسوريا، وتوجه إلى مصادر التنزيل الرسمية والموثوقة.</p>
          <div className="search"><span>⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث عن تطبيق أو خدمة..."/><button onClick={()=>document.getElementById('catalog').scrollIntoView({behavior:'smooth'})}>بحث</button></div>
          <div className="hero-points"><span>✓ مراجعة قبل النشر</span><span>↗ مصادر تنزيل واضحة</span></div>
        </div>
        <div className="hero-visual"><div className="halo"></div><div className="phone"><div className="speaker"></div><div className="phone-title">تطبيقات سوريا</div><div className="phone-icons"><i>🏛️</i><i>💳</i><i>🛍️</i><i>🚚</i></div><div className="phone-line"></div><div className="phone-line short"></div><div className="phone-line"></div></div><span className="float-tag tag-a">مصادر موثوقة</span><span className="float-tag tag-b">صنع في سوريا</span></div>
      </section>
      <section className="benefits"><div><b>◈ مراجعة وموثوقية</b><small>التطبيقات تمر بمراجعة قبل النشر</small></div><div><b>↗ مصادر رسمية</b><small>نعرض مصدر التنزيل بوضوح</small></div><div><b>⌕ بحث وتصنيفات</b><small>اعثر على ما تحتاج بسهولة</small></div></section>
      <section className="section" id="categories"><div className="section-head"><div><small>تصفح حسب المجال</small><h2>التصنيفات</h2></div><span>اختر التصنيف المناسب</span></div><div className="categories"><button className={category==='all'?'category active':'category'} onClick={()=>setCategory('all')}><i>▦</i><b>كل التطبيقات</b></button>{categoriesView.map((c,i)=><button key={c.id||c.slug} className={category===c.slug?'category active':'category'} onClick={()=>setCategory(c.slug)}><i>{c.icon || defaults[i]?.[2] || '◈'}</i><b>{c.name_ar}</b></button>)}</div></section>
      <section className="section" id="catalog"><div className="section-head"><div><small>مكتبة التطبيقات</small><h2>{category==='all'?'اكتشف التطبيقات':categoriesView.find(c=>c.slug===category)?.name_ar}</h2></div><span>{filtered.length} تطبيق</span></div>
        {loading?<div className="empty">جارٍ تحميل التطبيقات...</div>:!isSupabaseConfigured?<div className="empty"><b>الواجهة جاهزة — قاعدة البيانات بانتظار الربط</b><p>سنظهر التطبيقات المنشورة هنا بعد إعداد Supabase.</p></div>:filtered.length===0?<div className="empty"><b>{query?'لا توجد نتائج مطابقة':'لم تتم إضافة تطبيقات بعد'}</b><p>{query?'جرّب كلمة بحث أخرى.':'نعمل على إضافة التطبيقات السورية والتحقق من مصادرها.'}</p></div>:<div className="app-grid">{filtered.map(a=><a className="app-card" key={a.id} href={'#/app/'+encodeURIComponent(a.slug)}><span className="app-icon">{a.icon_url?<img src={a.icon_url} alt=""/>:initials(a.name)}</span><span className="app-info"><b>{a.name}</b><small>{a.tagline || a.category?.name_ar}</small></span><span className="arrow">←</span></a>)}</div>}
      </section>
      <section className="developer-banner"><div><small>هل أنت مطور تطبيقات؟</small><h2>أضف تطبيقك إلى الدليل السوري</h2><p>قدّم تطبيقك للمراجعة واجعله متاحاً للباحثين عن الخدمات السورية.</p></div><a href="#/developer">انضم كمطور ←</a></section>
    </main> : null}

    {route.startsWith('app/') && <main className="inner narrow">{detail ? <><a className="back" href="#/">← العودة للتطبيقات</a><article className="detail"><div className="detail-top"><div className="app-icon large">{detail.icon_url?<img src={detail.icon_url} alt=""/>:initials(detail.name)}</div><div><small>{detail.category?.name_ar || 'تطبيق سوري'}</small><h1>{detail.name}</h1><p>{detail.tagline}</p><small>{detail.developer?.organization_name || 'راجع صفحة الناشر على Google Play'}</small></div></div><div className="detail-buttons">{(detail.app_versions||[]).filter(v=>v.status==='published').sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,1).map(v=><a className="primary" key={v.id} href={v.external_url} target="_blank" rel="noreferrer">الانتقال إلى التنزيل ↗</a>)}{detail.website_url&&<a className="secondary" href={detail.website_url} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}</div><div className="description"><h3>حول التطبيق</h3><p>{detail.description}</p></div><div className="notice">ⓘ يتم توجيهك إلى مصدر التنزيل الذي قدمه المطور وراجعته الإدارة. تحقق دائماً من اسم الناشر.</div></article></>:<div className="empty">جارٍ تحميل تفاصيل التطبيق...</div>}</main>}

    {route==='developer' && <main className="inner narrow"><div className="page-title"><small>بوابة المطورين</small><h1>انشر تطبيقك في الدليل السوري</h1><p>نراجع بيانات المطور والتطبيق قبل إتاحته للجمهور.</p></div>{!session?<div className="panel"><b>تسجيل الدخول مطلوب</b><p>سجّل الدخول بالبريد الإلكتروني للمتابعة.</p><button className="primary" onClick={()=>setLoginOpen(true)}>تسجيل الدخول</button></div>:developer?<div className="panel"><b>{developer.status==='approved'?'حساب المطور معتمد':developer.status==='rejected'?'تم رفض طلب اعتمادك':'طلبك قيد المراجعة'}</b><p>{developer.status==='approved'?'يمكنك الآن إرسال تطبيقاتك.':'ستتمكن من إرسال التطبيقات بعد اعتماد الحساب.'}</p>{developer.status==='approved'&&<a className="primary" href="#/submit">إضافة تطبيق</a>}</div>:<form className="panel form" onSubmit={applyDeveloper}><b>طلب حساب مطور</b><label>اسم الشركة أو المطور<input required value={devForm.organization_name} onChange={e=>setDevForm({...devForm,organization_name:e.target.value})}/></label><label>الموقع الإلكتروني<input type="url" value={devForm.website_url} onChange={e=>setDevForm({...devForm,website_url:e.target.value})}/></label><label>نبذة مختصرة<textarea value={devForm.description} onChange={e=>setDevForm({...devForm,description:e.target.value})}/></label><button className="primary">إرسال طلب الاعتماد</button>{message&&<p className="message">{message}</p>}</form>}</main>}

    {route==='submit' && <main className="inner narrow"><div className="page-title"><small>إضافة تطبيق</small><h1>{isAdmin?'إضافة تطبيق جديد':'إرسال تطبيق للمراجعة'}</h1><p>نقبل روابط المصادر الرسمية في النسخة الأولية.</p></div>{!session?<div className="panel"><b>تسجيل الدخول مطلوب</b><button className="primary" onClick={()=>setLoginOpen(true)}>تسجيل الدخول</button></div>:!isAdmin&&!isApprovedDeveloper?<div className="panel"><b>حساب مطور معتمد مطلوب</b><a className="primary" href="#/developer">طلب اعتماد مطور</a></div>:<form className="panel form" onSubmit={submitApp}><label>اسم التطبيق<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label><label>وصف مختصر<input value={form.tagline} onChange={e=>setForm({...form,tagline:e.target.value})}/></label><label>الوصف الكامل<textarea required rows="4" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><div className="form-row"><label>التصنيف<select required value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}><option value="">اختر</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_ar}</option>)}</select></label><label>المنصة<select value={form.platform} onChange={e=>setForm({...form,platform:e.target.value})}><option value="android">Android</option><option value="ios">iOS</option><option value="web">ويب</option><option value="multi">متعدد</option></select></label></div><label>رابط الأيقونة<input type="url" value={form.icon_url} onChange={e=>setForm({...form,icon_url:e.target.value})}/></label><label>الموقع الرسمي<input type="url" value={form.website_url} onChange={e=>setForm({...form,website_url:e.target.value})}/></label><div className="form-row"><label>الإصدار<input required value={form.version_name} onChange={e=>setForm({...form,version_name:e.target.value})}/></label><label>رابط التنزيل الرسمي<input type="url" required value={form.external_url} onChange={e=>setForm({...form,external_url:e.target.value})}/></label></div><div className="notice">لا تضع روابط APK مجهولة. استخدم Google Play أو الموقع الرسمي للمطور.</div><button className="primary">{isAdmin?'نشر التطبيق':'إرسال للمراجعة'}</button>{message&&<p className="message">{message}</p>}</form>}</main>}

    {route==='admin' && <main className="inner"><div className="page-title"><small>لوحة الإدارة</small><h1>مراجعة الطلبات</h1><p>اعتماد حسابات المطورين ومراجعة التطبيقات قبل النشر.</p></div>{!isAdmin?<div className="panel">هذه الصفحة للإدارة فقط.</div>:<><section className="panel admin-panel"><b>طلبات اعتماد المطورين ({pendingDevelopers.length})</b>{pendingDevelopers.length===0?<p>لا توجد طلبات مطورين معلقة.</p>:pendingDevelopers.map(d=><div className="review-row" key={d.id}><div><strong>{d.organization_name}</strong><small>{d.website_url || 'لا يوجد موقع'}</small><p>{d.description}</p></div><div className="review-actions"><button className="approve" onClick={()=>approveDeveloper(d.id)}>اعتماد</button><button className="reject" onClick={()=>rejectDeveloper(d.id)}>رفض</button></div></div>)}</section><section className="panel admin-panel"><b>التطبيقات بانتظار المراجعة ({pendingApps.length})</b>{pendingApps.length===0?<p>لا توجد تطبيقات معلقة.</p>:pendingApps.map(a=><div className="review-row" key={a.id}><div><strong>{a.name}</strong><small>{a.developer?.organization_name || 'إضافة إدارية'}</small><p>{a.tagline}</p></div><div className="review-actions"><button className="approve" onClick={()=>approve(a.id)}>قبول ونشر</button><button className="reject" onClick={()=>reject(a.id)}>رفض</button></div></div>)}</section>{message&&<p className="message">{message}</p>}</>}</main>}

    <footer><b>متجر تطبيقات سوريا</b><span>منصة مستقلة لاكتشاف التطبيقات والخدمات الرقمية السورية.</span><small>© {new Date().getFullYear()} جميع الحقوق محفوظة</small></footer>
    {loginOpen&&<div className="overlay" onClick={()=>setLoginOpen(false)}><div className="login-panel" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setLoginOpen(false)}>×</button><b>تسجيل الدخول</b><p>أدخل بريدك الإلكتروني وسنرسل رابط دخول آمن.</p>{!isSupabaseConfigured?<div className="notice">سيتم تفعيل الدخول بعد ربط مشروع Supabase.</div>:<form onSubmit={login}><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><button className="primary">إرسال رابط الدخول</button></form>}{message&&<p className="message">{message}</p>}</div></div>}
    {!isSupabaseConfigured&&<div className="dev-note">نسخة تطوير أولية — بانتظار إعداد Supabase</div>}
  </div>
}
