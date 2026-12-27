import {AppIcon} from './components/AppIcon.jsx'
import {AdminNavigation,adminTabLabel} from './components/AdminNavigation.jsx'
import {ThemeControl,useStoreTheme} from './components/ThemeControl.jsx'
import {RelatedAppsEditor} from './components/RelatedAppsEditor.jsx'
import {AppSearch} from './components/AppSearch.jsx'
import {QuickPreviewProvider} from './components/QuickAppPreview.jsx'
import {relatedCatalogApps} from './features/visitorExperience.js'
import {AdminNotices} from './components/AdminNotices.jsx'
import {AdminCatalogBackup} from './components/AdminCatalogBackup.jsx'
import {categoryMatches,categoryLabel,rootCategories,childCategories} from './features/categoryHierarchy.js'
import {StaffWorkspace,StaffAccessEditor,DeveloperTrustEditor,AdminActivity} from './components/StaffWorkspace.jsx'
import {trustedDeveloper,confirmedRpc} from './features/staffAccess.js'
import {AdminAppsManager} from './components/AdminAppsManager.jsx'
import {adminTasks,appStatusLabels} from './features/adminApps.js'
import {StoreUpdateReview} from './components/StoreUpdateReview.jsx'
import {ApkMetadataPanel} from './components/ApkMetadataPanel.jsx'
import {apkMetadataFields,applyApkDraft,ensureApkMetadataSchema} from './features/apkMetadata.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured, previewMode, setDemoRole } from './lib/supabase'

import { defaults, platformNames, blankForm, slug, normalize, publicName, readAppRoute, safeExternalUrl, validateReport, publicDeveloperFor, reportReasons } from './features/marketplaceHelpers.js'
import {AdminMediaImage,ManualImageUploads} from './components/ManualImageUploads.jsx'
import {prepareAppMedia,ensureImageSchema,imageWorkPending,galleryWorkPending} from './features/imageStorage.js'
import { applyStoreUpdate, mergeNewAppStoreDraft, importableTextFields, splitImageLinks, supportedStoreUrl, storeListingKey } from './features/mediaImport.js'
import { getDownloadClientToken } from './features/downloadSafety.js'
import {publishHostedApk,publishTrustedApk} from './features/apkPublication.js'
import { uploadApk, apkExists, isR2Path, r2DownloadUrl } from './features/apkStorage.js'
import { ApkStorageUsage } from './components/ApkStorageUsage.jsx'
import { InformationPage } from './pages/InformationPage.jsx'
import { HomePage } from './pages/HomePage.jsx'
import { HomeSettingsEditor } from './components/HomeSettingsEditor.jsx'
import { buildHomeLayout, isWebOnly, collectionApps, customSectionApps, normalizeHomeSettings } from './features/homeLayout.js'
import { CategoriesPage, CategoryPage, PublisherPage, DeveloperProfilePage, AppDetailPage } from './pages/PublicPages.jsx'
import { CatalogPage } from './pages/CatalogPage.jsx'
import { AccountPage } from './pages/AccountPage.jsx'
import { FavoritesPage } from './pages/FavoritesPage.jsx'
import { UpdatesPage } from './pages/UpdatesPage.jsx'
import { useUpdates } from './hooks/useUpdates.js'
import { dashboardApps, developerStatus, requestRows } from './features/developerDashboard.js'
import { InstallControl } from './components/InstallControl.jsx'
import { NewAppStoreImport } from './components/NewAppStoreImport.jsx'
import { AdminEditorSection, AdminDraftPreview } from './components/AdminEditorSection.jsx'
import { AdminDownloadSources } from './components/AdminDownloadSources.jsx'
import { draftPublicationProblem } from './features/draftPublication.js'
import { boundedRequest } from './features/requestTimeout.js'
import { appNameKey,findDuplicateApp,duplicateAppError,validAppSlug,suggestedAppSlug,slugConflict } from './features/appIdentity.js'
import { useFavorites } from './hooks/useFavorites.js'
import { Search, House, LayoutGrid, UserRound, Heart, Bell, ShoppingBag, FileText, Download, ClipboardList, Flag, Megaphone, CheckCircle2 } from 'lucide-react'
import { detectDevicePlatform, readPlatformPreference, savePlatformPreference, normalizePlatformPreference, platformMatches } from './features/devicePlatform.js'
import { browseQuery, browsePath, appPlatforms } from './features/catalog.js'
import { fetchCatalogRows, fetchAdminRows } from './data/catalogQueries.js'

export default function App() {
  const theme=useStoreTheme()
  const [apps,setApps] = useState([])
  const [devicePlatform] = useState(()=>detectDevicePlatform())
  const [platformPreference,setPlatformPreference] = useState(()=>readPlatformPreference())
  const changePlatformPreference=value=>{const next=normalizePlatformPreference(value);setPlatformPreference(next);savePlatformPreference(next)}
  const platformProps={platform:platformPreference,device:devicePlatform,onPlatformChange:changePlatformPreference}
  const [categories,setCategories] = useState([])
  const [developers,setDevelopers] = useState([])
  const [promotions,setPromotions] = useState([])
  const [homeSettings,setHomeSettings]=useState(null)
  const [homeSettingsAvailable,setHomeSettingsAvailable]=useState(false)
  const [downloadEvents,setDownloadEvents] = useState([])
  const [session,setSession] = useState(null)
  const [authReady,setAuthReady] = useState(false)
  const [profile,setProfile] = useState(null)
  const [developer,setDeveloper] = useState(null)
  const [myApps,setMyApps] = useState([])
  const [myRequests,setMyRequests]=useState({changes:[],transfers:[]})
  const [myAppsStatus,setMyAppsStatus]=useState('loading')
  const [myAppsRetry,setMyAppsRetry]=useState(0)
  const [devTab,setDevTab]=useState('apps')
  const [devQuery,setDevQuery]=useState('')
  const [devStatus,setDevStatus]=useState('all')
  const [devBusy,setDevBusy]=useState(false)
  const devLock=useRef(false)
  const [editTarget,setEditTarget]=useState(null)
  const emptyAdminData=()=>({apps:[],developers:[],sources:[],changes:[],transfers:[],reports:[],versions:[],allApps:[],categories:[],allDevelopers:[],users:[],tags:[]})
  const [adminData,setAdminData] = useState(emptyAdminData)
  const adminGeneration=useRef(0),adminRole=useRef(false)
  const [adminAppQuery,setAdminAppQuery] = useState('')
  const [adminAppStatus,setAdminAppStatus] = useState('all')
  const [adminBulkBusy,setAdminBulkBusy]=useState(false)
  const [adminTab,setAdminTab] = useState('overview')
  const [adminLoadError,setAdminLoadError] = useState('')
  const [adminUserQuery,setAdminUserQuery] = useState('')
  const [tagForm,setTagForm] = useState({name:'',slug:''})
  const [adminEdit,setAdminEdit] = useState(null)
  const adminOriginal=useRef(null)
  const adminSaveLock=useRef(false)
  const adminOpenGeneration=useRef(0)
  const [adminSaving,setAdminSaving]=useState(false)
  const adminDirty=!!adminEdit&&JSON.stringify(adminEdit)!==adminOriginal.current
  useEffect(()=>{
    if(!adminDirty)return
    const warn=e=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[adminDirty])
  const [adminSourceTarget,setAdminSourceTarget]=useState(null)
  const [mediaImportUrl,setMediaImportUrl] = useState('')
  const [mediaImporting,setMediaImporting] = useState(false)
  const [mediaImportStatus,setMediaImportStatus] = useState('')
  const [storeCandidate,setStoreCandidate]=useState(null)
  const [selectedStoreFields,setSelectedStoreFields]=useState([])
  const [mediaReplace,setMediaReplace] = useState(false)
  const mediaRequest=useRef(0)
  const [categoryForm,setCategoryForm] = useState({name_ar:'',slug:'',icon:'▦',parent_id:''})
  const [loading,setLoading] = useState(true)
  const catalogGeneration=useRef(0)
  const submitLock=useRef(false)
  const [submitBusy,setSubmitBusy]=useState(false)
  const [apkUploadProgress,setApkUploadProgress]=useState(null)
  const downloadLock=useRef(false)
  const [catalogError,setCatalogError] = useState('')
  const [query,setQuery] = useState('')
  const [category,setCategory] = useState('all')
  const [route,setRoute] = useState(readAppRoute)
  const catalogStates=useRef(new Map())
  const previousRoute=useRef(route)
  const [returnCatalog,setReturnCatalog]=useState('browse')
  const saveCatalogState=useCallback(value=>{catalogStates.current.set(route,value)},[route])
  const [detail,setDetail] = useState(null)
  const [detailLoading,setDetailLoading] = useState(true)
  const [detailError,setDetailError] = useState(false)
  const [detailRetry,setDetailRetry] = useState(0)
  const [publicDeveloper,setPublicDeveloper] = useState(null)
  const [developerPageLoading,setDeveloperPageLoading] = useState(false)
  const [developerPageError,setDeveloperPageError]=useState(false)
  const [developerPageRetry,setDeveloperPageRetry]=useState(0)
  const [message,setMessage] = useState('')
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const authLock=useRef(false)
  const [authBusy,setAuthBusy]=useState(false)
  const [fullName,setFullName] = useState('')
  const [authMode,setAuthMode] = useState('login')
  const [loginOpen,setLoginOpen] = useState(false)
  const [devForm,setDevForm] = useState({full_name:'',organization_name:'',phone:'',whatsapp:'',website_url:'',description:''})
  const [form,setForm] = useState(blankForm)
  const [apkMetadata,setApkMetadata]=useState(null)
  const [newAppMode,setNewAppMode]=useState('manual')
  const [newAppImporting,setNewAppImporting]=useState(false)
  const [newAppFormKey,setNewAppFormKey]=useState(0)
  const newAppSlug=form.slug_override??suggestedAppSlug(form.name,form.package_id)
  const newAppDirty=JSON.stringify(form)!==JSON.stringify(blankForm())
  useEffect(()=>{
    if(!newAppDirty)return
    const warn=e=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[newAppDirty])
  const [promoAppId,setPromoAppId] = useState('')
  const [promoPlacement,setPromoPlacement] = useState('trending')
  const [promoOrder,setPromoOrder] = useState(0)
  const [versionTarget,setVersionTarget] = useState(null)
  const [versionDraft,setVersionDraft] = useState({platform:'android',version_name:'',external_url:'',file:null,release_notes:''})
  const [changeDrafts,setChangeDrafts] = useState({})
  const [recoveryPassword,setRecoveryPassword] = useState('')
  const [recoveryBusy,setRecoveryBusy] = useState(false)
  const [recoveryMode,setRecoveryMode] = useState(false)
  const favoriteState=useFavorites(supabase,session?.user?.id||null)
  const favorites=favoriteState.ids
  const updates=useUpdates(supabase,session?.user?.id||null,favoriteState,apps,route)
  const activeUserId=useRef(null)
  const [profileName,setProfileName] = useState('')
  const [profileSaving,setProfileSaving] = useState(false)
  const authEventVersion = useRef(0)

  const isAdmin = authReady&&profile?.role==='admin'&&profile.id===session?.user?.id
  const [staffAccess,setStaffAccess]=useState([])
  const apkMetadataPending=isAdmin&&!!form.apk_file&&(apkMetadata?.file!==form.apk_file||apkMetadata.pending)
  const isApprovedDeveloper = authReady&&developer?.status==='approved'&&developer.user_id===session?.user?.id
  const categoriesView = categories.length ? categories : defaults.map(x=>({name_ar:x[0],slug:x[1],icon:x[2]}))

  function clearAdminAccess() {
    adminRole.current=false;adminGeneration.current++;adminOpenGeneration.current++;mediaRequest.current++
    setAdminData(emptyAdminData());setAdminLoadError('');setAdminEdit(null);setAdminSourceTarget(null)
    setStoreCandidate(null);setSelectedStoreFields([]);setMediaImporting(false);setMediaImportStatus('');setAdminTab('overview')
  }

  async function loadProfile(user,{preserveName=false}={}) {
    if (!user || !supabase) {
      clearAdminAccess();setStaffAccess([]);setProfile(null);setProfileName('');setDeveloper(null);setMyApps([])
      return
    }
    const version=authEventVersion.current
    const [p,d,staff] = await Promise.all([
      boundedRequest(signal=>supabase.from('profiles').select('id,full_name,role').eq('id',user.id).maybeSingle().abortSignal(signal)),
      boundedRequest(signal=>supabase.from('developers').select('*').eq('user_id',user.id).maybeSingle().abortSignal(signal)),
      boundedRequest(signal=>supabase.from('store_staff').select('permissions').eq('user_id',user.id).maybeSingle().abortSignal(signal))
    ])
    if(activeUserId.current!==user.id||authEventVersion.current!==version)return
    if (p.error) setMessage('تم تسجيل الدخول، لكن تعذر تحميل صلاحيات الحساب: '+p.error.message)
    if (d.error) setMessage('تم تسجيل الدخول، لكن تعذر تحميل بيانات المطور: '+d.error.message)
    const verifiedProfile=p.error?null:p.data
    if(verifiedProfile?.role==='admin'&&verifiedProfile.id===user.id)adminRole.current=true
    else clearAdminAccess()
    setProfile(verifiedProfile||null)
    if(!preserveName)setProfileName(verifiedProfile?.full_name||user.user_metadata?.full_name||'')
    setDeveloper(d.error?null:d.data||null)
    setStaffAccess(staff.error?[]:staff.data?.permissions||[])
  }

  async function refreshCatalog() {
    if (!supabase) { setLoading(false); return }
    const generation=++catalogGeneration.current
    setLoading(true)
    try {
    const [c,a,d,p,e,ac] = await fetchCatalogRows(supabase)
    if(generation!==catalogGeneration.current)return
    const categoryRows=!c.error?(c.data||[]):categories
    setCatalogError([c.error&&('التصنيفات: '+c.error.message),a.error&&('التطبيقات: '+a.error.message),ac.error&&('ربط التصنيفات: '+ac.error.message),d.error&&('دليل المطورين: '+d.error.message)].filter(Boolean).join(' | '))
    if (!c.error) setCategories(c.data || [])
    if (!a.error) {
      const linksByApp={}
      ;(ac.data||[]).forEach(link=>{(linksByApp[link.app_id] ||= []).push(link.category_id)})
      setApps((a.data || []).map(app=>{const ids=linksByApp[app.id]|| (app.category_id?[app.category_id]:[]);return {...app,developer:publicDeveloperFor(app,d.data||[]),category_ids:ids,categories:ids.map(id=>categoryRows.find(c=>c.id===id)).filter(Boolean)}}))
    }
    if (!d.error) setDevelopers(d.data || [])
    if (!p.error) setPromotions(p.data || [])
    if (!e.error) setDownloadEvents(e.data || [])
    }catch{if(generation===catalogGeneration.current)setCatalogError('تعذر تحميل التطبيقات. تحقق من الاتصال وحاول مجدداً.')}
    finally{if(generation===catalogGeneration.current)setLoading(false)}
  }

  async function refreshAdmin() {
    if (!supabase || !isAdmin || !adminRole.current) return
    const owner=session?.user?.id,version=authEventVersion.current,generation=++adminGeneration.current
    const [a,d,s,c,t,r,v,allApps,allCategories,allDevelopers,users,allTags] = await fetchAdminRows(supabase)
    if(!adminRole.current||activeUserId.current!==owner||version!==authEventVersion.current||generation!==adminGeneration.current)return
    const failures=[['التطبيقات المعلقة',a],['طلبات المطورين',d],['مصادر التنزيل',s],['طلبات التعديل',c],['طلبات النقل',t],['البلاغات',r],['الإصدارات',v],['قائمة التطبيقات',allApps],['التصنيفات',allCategories],['المطورون',allDevelopers],['المستخدمون',users],['الوسوم',allTags]].filter(([,result])=>result.error)
    setAdminLoadError(failures.map(([label,result])=>label+': '+result.error.message).join(' | '))
    setAdminData({apps:a.data||[],developers:d.data||[],sources:s.data||[],changes:c.data||[],transfers:t.data||[],reports:r.data||[],versions:v.data||[],allApps:allApps.data||[],categories:allCategories.data||[],allDevelopers:allDevelopers.data||[],users:users.data||[],tags:allTags.data||[]})
  }

  useEffect(() => {
    refreshCatalog()
    if(supabase) supabase.from('store_home_settings').select('config').eq('id',1).maybeSingle().then(({data,error})=>{if(!error&&data){setHomeSettings(data.config);setHomeSettingsAvailable(true)}}).catch(()=>{})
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
      const nextId=next?.user?.id||null
      const changed=activeUserId.current!==nextId
      activeUserId.current=nextId
      setSession(next || null)
      // Re-read server-side permissions even on a same-user token refresh.
      // Do not erase transient forms unless the identity or role changes.
      const version = ++authEventVersion.current
      if(changed){clearAdminAccess();setStaffAccess([]);setPassword('');setForm(blankForm());setNewAppMode('manual');setNewAppFormKey(k=>k+1);adminOpenGeneration.current++;mediaRequest.current++;setMediaImporting(false);setAdminSourceTarget(null);setAdminEdit(null);setProfile(null);setProfileName('');setProfileSaving(false);setDeveloper(null);setMyApps([]);setMyRequests({changes:[],transfers:[]});setMyAppsStatus('loading');setDevTab('apps');setDevQuery('');setDevStatus('all');setEditTarget(null);setVersionTarget(null);setChangeDrafts({});setVersionDraft({platform:'android',version_name:'',external_url:'',file:null,release_notes:''})}

      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true)
        sessionStorage.setItem(recoveryMarker, '1')
        setAuthMode('recovery')
        setLoginOpen(false)
        setRoute('reset-password')
        history.replaceState(null, '', location.pathname + '?auth=reset#/reset-password')
      }

      if (event === 'SIGNED_OUT' || !next?.user) {
        clearAdminAccess();setStaffAccess([]);setPassword('');setRecoveryMode(false)
        sessionStorage.removeItem(recoveryMarker)
        setProfile(null)
        setProfileName('')
        setDeveloper(null)
        setMyApps([])
        setAuthReady(true)
        return
      }

      setAuthReady(false)
      queueMicrotask(async () => {
        if (!active || version !== authEventVersion.current) return
        try {
          await loadProfile(next.user,{preserveName:!changed})
        } catch (error) {
          if (active && version === authEventVersion.current) {
            clearAdminAccess();setStaffAccess([]);setProfile(null)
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
    if (route === 'reset-password' && !recoveryMode) {
      redirectHome('لا توجد عملية استعادة كلمة مرور نشطة. يمكنك طلب رابط جديد من تسجيل الدخول.')
    }
  }, [authReady, route, session, isAdmin, recoveryMode])

  useEffect(() => { if (isAdmin) refreshAdmin() }, [isAdmin])
  useEffect(() => {
    const sync = () => {
      const next=readAppRoute()
      if(location.hash.startsWith('#/')&&location.pathname!==import.meta.env.BASE_URL){
        history.replaceState(history.state,'',import.meta.env.BASE_URL+location.search+location.hash)
      }
      setRoute(next)
    }
    window.addEventListener('hashchange',sync)
    window.addEventListener('popstate',sync)
    return () => {window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync)}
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
    const previous=previousRoute.current
    if(route.startsWith('app/')){
      if(['browse','publisher','favorites','updates'].includes(previous)||/^(browse|search|category|developer-profile)\//.test(previous))setReturnCatalog(previous)
      else if(!previous.startsWith('app/'))setReturnCatalog('browse')
    }
    previousRoute.current=route
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [route])

  useEffect(() => {
    let active=true
    async function loadMyApps() {
      if (!developer || !session || !supabase || developer.status!=='approved' || route!=='dashboard') return
      setMyAppsStatus('loading')
      try{
        const [a,c,t]=await Promise.all([
          supabase.from('apps').select('*,category:categories!apps_category_id_fkey(name_ar,slug),app_platforms(*),app_download_sources(id,status,source_type,created_by,platform,version_name,created_at,published_at)').eq('developer_id',developer.id).order('created_at',{ascending:false}),
          supabase.from('app_change_requests').select('id,app_id,status,admin_note,created_at').eq('submitted_by',session.user.id).order('created_at',{ascending:false}),
          supabase.from('app_transfer_requests').select('id,app_id,status,admin_note,created_at').eq('requested_by',session.user.id).order('created_at',{ascending:false})
        ])
        if(!active)return
        if(a.error||c.error||t.error)throw new Error('Dashboard load failed')
        setMyApps(a.data||[]);setMyRequests({changes:c.data||[],transfers:t.data||[]});setMyAppsStatus('ready')
      }catch{if(active)setMyAppsStatus('error')}
    }
    loadMyApps()
    return ()=>{active=false}
  }, [developer,session?.user?.id,route,myAppsRetry])

  useEffect(() => {
    let active = true
    setDetail(null);setDetailError(false);setDetailLoading(true)
    async function loadDetail() {
      if (!route.startsWith('app/')) return
      try {
        if(!supabase)throw new Error('Unavailable')
        let appSlug
        try { appSlug=decodeURIComponent(route.slice(4)) } catch { return }
        const {data,error} = await boundedRequest(signal=>supabase.from('apps').select('*,category:categories!apps_category_id_fkey(id,name_ar,slug),app_platforms(*),app_download_sources(*),app_screenshots(*),app_versions(*),app_tags(tag:tags(name,slug))').eq('slug',appSlug).eq('status','published').abortSignal(signal).maybeSingle())
        if(error)throw error
        if (!active || !data) return
        const {data:publisher}=data.developer_id
          ? await boundedRequest(signal=>supabase.from('developer_directory').select('*').eq('id',data.developer_id).abortSignal(signal).maybeSingle(),5000)
          : {data:null}
        if(active)setDetail({...data,developer:publisher || null})
      }catch{if(active)setDetailError(true)}
      finally{if(active)setDetailLoading(false)}
    }
    loadDetail()
    return () => {active=false}
  }, [route,detailRetry])

  useEffect(() => {
    let active=true
    setPublicDeveloper(null)
    setDeveloperPageError(false)
    setDeveloperPageLoading(route.startsWith('developer-profile/'))
    async function loadDeveloperPage() {
      if (!route.startsWith('developer-profile/') || !supabase) { if(active)setDeveloperPageLoading(false); return }
      const id=route.slice('developer-profile/'.length)
      try {
        const {data,error}=await supabase.from('developer_directory').select('*').eq('id',id).maybeSingle()
        if(error)throw error
        if(active)setPublicDeveloper(data || null)
      }catch{if(active)setDeveloperPageError(true)}
      finally{if(active)setDeveloperPageLoading(false)}
    }
    loadDeveloperPage()
    return()=>{active=false}
  },[route,developerPageRetry])

  const eventCounts = useMemo(() => downloadEvents.reduce((acc,event)=>{acc[event.app_id]=(acc[event.app_id]||0)+1;return acc},{}),[downloadEvents])
  const visibleApps = useMemo(()=>apps.filter(a=>platformMatches(appPlatforms(a),platformPreference,devicePlatform)),[apps,platformPreference,devicePlatform])

  const popularApps = useMemo(()=>downloadEvents.length?[...apps].sort((a,b)=>(eventCounts[b.id]||0)-(eventCounts[a.id]||0)).filter(a=>(eventCounts[a.id]||0)>0):[],[apps,eventCounts,downloadEvents])
  const newApps = useMemo(()=>[...apps].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)),[apps])
  const trendingApps = useMemo(()=>{
    const ids=promotions.filter(p=>p.placement==='trending').sort((a,b)=>a.sort_order-b.sort_order).map(p=>p.app_id)
    const chosen=ids.map(id=>apps.find(a=>a.id===id)).filter(Boolean)
    return chosen.length?chosen:apps.filter(a=>a.is_featured)
  },[promotions,apps])
  const promotedApps = useMemo(()=>{
    const ids=promotions.filter(p=>p.placement==='promoted').sort((a,b)=>a.sort_order-b.sort_order).map(p=>p.app_id)
    return ids.map(id=>apps.find(a=>a.id===id)).filter(Boolean)
  },[promotions,apps])
  const homeLayout = useMemo(()=>buildHomeLayout(visibleApps,categoriesView,{trending:trendingApps,promoted:promotedApps,popular:popularApps,newest:newApps,settings:homeSettings}),[visibleApps,categoriesView,trendingApps,promotedApps,popularApps,newApps,homeSettings])

  async function signIn(e) {
    e.preventDefault();if(authLock.current||!supabase)return
    authLock.current=true;setAuthBusy(true);setMessage('')
    try{
      const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password})
      setMessage(error?error.message:'تم تسجيل الدخول.')
      if(!error) {
        setPassword('');setLoginOpen(false);setRecoveryMode(false)
        sessionStorage.removeItem('syrian-app-store-recovery')
        if (new URLSearchParams(location.search).has('auth')) {
          const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('auth')
          history.replaceState(null,'',cleanUrl.pathname+cleanUrl.search+(location.hash||'#/'))
        }
      }
    }catch{setMessage('تعذر تسجيل الدخول. حاول مجدداً.')}
    finally{authLock.current=false;setAuthBusy(false)}
  }
  async function signUp(e) {
    e.preventDefault();if(authLock.current||!supabase)return
    authLock.current=true;setAuthBusy(true);setMessage('')
    try{
      const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{full_name:fullName},emailRedirectTo:location.origin+import.meta.env.BASE_URL}})
      setMessage(error?error.message:(data.session?'تم إنشاء الحساب وتسجيل الدخول.':'تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيده.'))
      if(!error){setPassword('');if(data.session)setLoginOpen(false)}
    }catch{setMessage('تعذر إنشاء الحساب. حاول مجدداً.')}
    finally{authLock.current=false;setAuthBusy(false)}
  }
  async function sendRecovery(e) {
    e.preventDefault(); setMessage(''); if(!supabase){setMessage('خدمة الحساب غير متاحة حالياً.');return} setRecoveryBusy(true)
    try { const redirectUrl=new URL(import.meta.env.BASE_URL,location.origin); redirectUrl.searchParams.set('auth','reset'); redirectUrl.hash=''; const redirectTo=redirectUrl.toString(); const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo}); setMessage(error?'تعذر إرسال رابط الاستعادة: '+error.message:'إذا كان البريد مسجلاً فسيصلك رابط استعادة كلمة المرور. افتح الرابط من نفس المتصفح لإكمال العملية.') }
    catch(error){setMessage('حدث خطأ أثناء إرسال الرابط: '+(error?.message||'حاول مجدداً.'))} finally{setRecoveryBusy(false)}
  }
  async function updatePassword(e) {
    e.preventDefault(); setMessage(''); if(!supabase){setMessage('خدمة الحساب غير متاحة حالياً.');return} if(recoveryPassword.length<8){setMessage('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');return} setRecoveryBusy(true)
    try { const {data:{session:activeSession},error:sessionError}=await supabase.auth.getSession(); if(sessionError){setMessage('تعذر التحقق من جلسة الاستعادة: '+sessionError.message);return} if(!activeSession){setMessage('رابط استعادة كلمة المرور غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً من خيار «نسيت كلمة المرور؟».');return} const {data,error}=await supabase.auth.updateUser({password:recoveryPassword}); if(error){setMessage('تعذر تحديث كلمة المرور: '+error.message);return} if(!data?.user){setMessage('لم يتم تأكيد تحديث كلمة المرور. أعد فتح رابط الاستعادة الذي وصلك بالبريد.');return} setMessage('تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.'); setRecoveryPassword(''); setAuthMode('login'); setRecoveryMode(false); sessionStorage.removeItem('syrian-app-store-recovery'); await supabase.auth.signOut(); setSession(null);setProfile(null);setDeveloper(null);setMyApps([]);setRoute('home');const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('auth');history.replaceState(null,'',cleanUrl.pathname+cleanUrl.search+'#/');setLoginOpen(true) }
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
    e.preventDefault();if(submitLock.current||newAppImporting||apkMetadataPending)return;setMessage('')
    if(!session?.user||(!isAdmin&&!isApprovedDeveloper)){setMessage('يلزم حساب مدير أو مطور معتمد.');return}
    if(!appNameKey(form.name)){setMessage('أدخل اسم التطبيق.');return}
    if(form.apk_file&&form.apk_url.trim()){setMessage('اختر ملف APK أو رابط APK، وليس كليهما.');return}
    if(form.apk_url.trim()&&(!form.platforms.android.enabled||!safeExternalUrl(form.apk_url))){setMessage('رابط APK يتطلب تفعيل Android ورابط HTTP/HTTPS صالحاً.');return}
    const duplicate=findDuplicateApp(form.name,isAdmin?[...apps,...adminData.allApps]:apps)
    if(duplicate){setMessage('يوجد تطبيق بهذا الاسم بالفعل. أضف إصداراً أو مصدراً إلى التطبيق الموجود بدلاً من تكراره.');return}
    const screenshotLinks=isAdmin?[...new Set(splitImageLinks(form.screenshots_text))]:[]
    if(screenshotLinks.length+(form.manual_screenshots?.length||0)>20||screenshotLinks.some(url=>!safeExternalUrl(url))){setMessage('أدخل 20 رابط صورة صالحًا كحد أقصى.');return}
    if(isAdmin&&!validAppSlug(newAppSlug)){setMessage('أدخل معرّف رابط صالحاً بالحروف أو الأرقام والنقاط والشرطات.');return}
    if(isAdmin&&slugConflict(newAppSlug,[...apps,...adminData.allApps])){setMessage('معرّف الرابط مستخدم بالفعل؛ اختر معرّفاً آخر.');return}
    submitLock.current=true;setSubmitBusy(true);setApkUploadProgress(null)
    let createdId=null,finished=false
    try {
    const selected=Object.entries(form.platforms).filter(([,v])=>v.enabled).map(([key])=>key)
    if(form.apk_file && (!selected.includes('android') || !/\.apk$/i.test(form.apk_file.name))){setMessage('ملفات APK مخصصة لمنصة Android فقط.');return}
    if(!selected.length){setMessage('اختر منصة واحدة على الأقل.');return}
    if(selected.some(platform=>{const url=platform==='web'?form.platforms.web.website_url:form.platforms[platform].store_url;return url.trim()&&!safeExternalUrl(url)})){setMessage('أدخل روابط منصات صالحة من نوع HTTP أو HTTPS.');return}
    if(selected.includes('android')&&!form.platforms.android.store_url.trim()&&!form.apk_url.trim()&&!form.apk_file){setMessage('أضف رابط Google Play أو رابط/ملف APK لتطبيق Android.');return}
    if(selected.includes('ios')&&!form.platforms.ios.store_url.trim()){setMessage('أضف رابط App Store لتطبيق Apple.');return}
    if(selected.includes('web')&&!form.platforms.web.website_url.trim()){setMessage('أضف رابط الموقع الإلكتروني.');return}
    if(!isAdmin&&!isApprovedDeveloper){setMessage('يجب اعتماد حساب المطور أولاً.');return}
    const mediaPending=isAdmin&&imageWorkPending(form)
    if(mediaPending)await ensureImageSchema(supabase)
    if(isAdmin&&form.apk_file)await ensureApkMetadataSchema(supabase)
    const status=isAdmin?'published':'pending'
    const appPayload={
      name:form.name.trim(),slug:isAdmin?newAppSlug:slug(form.name)+'-'+Math.random().toString(36).slice(2,7),
      tagline:form.tagline.trim()||null,description:form.description.trim(),category_id:form.category_ids?.[0]||form.category_id||null,
      platform:selected.length>1?'multi':selected[0],icon_url:form.icon_url.trim()||null,
      website_url:form.platforms.web.enabled?form.platforms.web.website_url.trim():(form.website_url.trim()||null),
      developer_id:isAdmin?null:developer.id,submitted_by:session.user.id,status:isAdmin?'draft':status,
      listing_source:isAdmin?'admin':'developer',
      original_developer_name:isAdmin?(form.original_developer_name.trim()||null):null
    }
    const {data:created,error}=await supabase.from('apps').insert(appPayload).select().single()
    if(error){setMessage(duplicateAppError(error)?'يوجد تطبيق بهذا الاسم بالفعل. أضف إصداراً للتطبيق الموجود.':error.code==='23505'?'معرّف الرابط مستخدم بالفعل. اختر معرّفاً آخر.':'تعذر إنشاء التطبيق: '+error.message);return}
    createdId=created.id
    if(form.category_ids?.length){
      const {error:categoryError}=await supabase.from('app_categories').insert(form.category_ids.map(category_id=>({app_id:created.id,category_id})))
      if(categoryError){setMessage('تم إنشاء سجل التطبيق، لكن تعذر حفظ التصنيفات: '+categoryError.message);return}
    }
    const platformRows=selected.map(platform=>({
      app_id:created.id,platform,
      store_url:platform==='web'?null:(form.platforms[platform].store_url.trim()||null),
      website_url:platform==='web'?form.platforms.web.website_url.trim():null
    }))
    const {error:platformError}=await supabase.from('app_platforms').insert(platformRows)
    if(platformError){setMessage('تم إنشاء سجل التطبيق، لكن تعذر حفظ روابط المنصات: '+platformError.message);return}
    let mediaRows=screenshotLinks.map(image_url=>({image_url}))
    if(mediaPending){
      setMessage('جارٍ ضغط الصور وحفظها؛ يبقى التطبيق مسودة حتى اكتمال الحفظ.')
      try{
        const media=await prepareAppMedia(supabase,created.id,form)
        if(media.iconChanged){
          const {error}=await supabase.from('apps').update({icon_url:media.icon_url,icon_original_url:media.icon_original_url}).eq('id',created.id)
          if(error)throw error
        }
        mediaRows=media.screenshots
      }catch(error){setMessage('حُفظت المسودة، لكن تعذر حفظ الصور: '+error.message+' — افتح المسودة من إدارة التطبيقات.');return}
    }
    if(mediaRows.length){
      const {error:shotError}=await supabase.from('app_screenshots').insert(mediaRows.map((row,sort_order)=>({...row,app_id:created.id,sort_order,alt_text:form.name.trim()})))
      if(shotError){setMessage('تم إنشاء التطبيق، لكن تعذر حفظ اللقطات. أضفها من محرر التطبيق الموجود: '+shotError.message);return}
    }
    const sources=[]
    if(form.apk_url.trim()) sources.push({app_id:created.id,platform:'android',source_type:'external_file',external_url:form.apk_url.trim(),version_name:form.version_name||null,release_notes:form.release_notes||null,status,created_by:session.user.id,published_at:isAdmin?new Date().toISOString():null})
    if(form.apk_file){
      let path
      try{path=await uploadApk(supabase,created.id,form.apk_file,{onProgress:setApkUploadProgress})}
      catch(error){setMessage('تم حفظ التطبيق، لكن تعذر رفع APK. أعد رفعه من مصادر التنزيل: '+error.message);return}
      sources.push({app_id:created.id,platform:'android',source_type:'hosted_file',storage_path:path,...(isAdmin?apkMetadataFields(form.apk_file,apkMetadata?.file===form.apk_file?apkMetadata.data:null):{}),version_name:form.version_name.trim()||(isAdmin&&apkMetadata?.file===form.apk_file?apkMetadata.data?.versionName:null)||null,release_notes:form.release_notes||null,status,created_by:session.user.id,published_at:isAdmin?new Date().toISOString():null})
    }
    let savedSources=[]
    if(sources.length){
      const {error:sourceError,data}=await supabase.from('app_download_sources').insert(sources).select('id,source_type')
      savedSources=data||[]
      if(sourceError){setMessage('تم حفظ التطبيق، لكن تعذر تسجيل مصدر APK. استخدم إدارة التطبيق الموجود بدلاً من إنشاء نسخة أخرى: '+sourceError.message);return}
    }
    if(isAdmin){
      try{await publishCatalogApp(created.id,'draft')}catch(error){setMessage('حُفظت مسودة التطبيق، لكن تعذر إتمام نشرها. افتحها في إدارة التطبيقات.');return}
    }
    let directPublished=false,directUncertain=false,cleanupPending=0
    if(!isAdmin&&trustedDeveloper(developer)){
      try{
        if(form.apk_file){const result=await publishTrustedApk(supabase,savedSources.find(s=>s.source_type==='hosted_file')?.id);cleanupPending=result.cleanupPending}
        else await confirmedRpc(supabase,'trusted_publish_app',{p_app_id:created.id},created.id)
        directPublished=true
      }catch{directUncertain=true}
    }
    finished=true
    setMessage(directPublished?(form.apk_file?'تم نشر التطبيق وملف APK مباشرة دون فحص.':'تم نشر التطبيق وروابطه مباشرة بحساب المطور الموثوق.')+(cleanupPending?' بقي تنظيف ملف قديم لدى الإدارة.':''):directUncertain?'حُفظ التطبيق، لكن تعذر تأكيد النشر المباشر. راجع حالته في لوحة المطور قبل إعادة المحاولة.':isAdmin?(form.apk_file?'تم نشر التطبيق وملف APK دون فحص.':'تمت إضافة التطبيق ونشره.'):'تم إرسال التطبيق وروابط منصاته للمراجعة.')
    setForm(blankForm());setNewAppMode('manual');setNewAppFormKey(k=>k+1)
    await refreshCatalog()
    if(isAdmin)await refreshAdmin()
    }catch{setMessage('تعذر إكمال حفظ التطبيق. تحقق من قائمة التطبيقات قبل إعادة الإرسال.')}finally{if(isAdmin&&createdId&&!finished){await refreshAdmin();await refreshCatalog()}submitLock.current=false;setSubmitBusy(false);setApkUploadProgress(null)}
  }

  async function submitVersion(e,app) {
    e.preventDefault()
    if(devLock.current||!isApprovedDeveloper||!session)return
    devLock.current=true;setDevBusy(true)
    const owner=session.user.id
    try {
    e.preventDefault(); setMessage('')
    if(versionDraft.file&&(versionDraft.platform!=='android'||!/\.apk$/i.test(versionDraft.file.name))){setMessage('اختر منصة Android وملف APK صالح الامتداد.');return}
    if(!versionDraft.external_url.trim()&&!versionDraft.file){setMessage('أضف رابط ملف أو ارفع ملف APK.');return}
    if(!versionDraft.file&&!safeExternalUrl(versionDraft.external_url)){setMessage('أدخل رابط تنزيل صالحاً.');return}
    if(versionDraft.file&&versionDraft.external_url.trim()){setMessage('اختر مصدراً واحداً للإصدار.');return}
    let source={}
    if(versionDraft.file){
      let path
      try{path=await uploadApk(supabase,app.id,versionDraft.file)}
      catch(error){if(activeUserId.current===owner)setMessage(error.message);return}
      if(activeUserId.current!==owner)return
      source={source_type:'hosted_file',storage_path:path}
    }else source={source_type:'external_file',external_url:versionDraft.external_url.trim()}
    if(activeUserId.current!==owner)return
    const {error,data:insertedSource}=await supabase.from('app_download_sources').insert({
      app_id:app.id,platform:versionDraft.platform,...source,version_name:versionDraft.version_name||null,
      release_notes:versionDraft.release_notes||null,status:'pending',created_by:session.user.id
    }).select('id').single()
    if(activeUserId.current!==owner)return
    let directPublished=false,directUncertain=false,cleanupPending=0
    if(!error&&insertedSource&&trustedDeveloper(developer)){
      try{if(versionDraft.file){const result=await publishTrustedApk(supabase,insertedSource.id);cleanupPending=result.cleanupPending}
      else await confirmedRpc(supabase,'trusted_publish_source',{p_source_id:insertedSource.id},insertedSource.id);directPublished=true}catch{directUncertain=true}
    }
    if(activeUserId.current!==owner)return
    setMessage(directPublished?(versionDraft.file?'تم نشر ملف الإصدار مباشرة دون فحص.':'تم نشر رابط الإصدار مباشرة.')+(cleanupPending?' تعذر تنظيف ملف قديم؛ يتابعه المدير.':''):directUncertain?'حُفظ المصدر، لكن تعذر تأكيد النشر المباشر. راجع حالته قبل إعادة المحاولة.':error?'تعذر إرسال الإصدار: '+error.message:'تم إرسال الإصدار الجديد للمراجعة، وسيبقى الإصدار المنشور متاحاً حتى الموافقة.')
    if(!error){setVersionTarget(null);setVersionDraft({platform:'android',version_name:'',external_url:'',file:null,release_notes:''});setMyAppsRetry(n=>n+1);refreshAdmin()}
    }catch{if(activeUserId.current===owner)setMessage('تعذر إرسال الطلب. حاول مجدداً.')}finally{devLock.current=false;setDevBusy(false)}
  }

  async function retryTrustedApk(source){
    if(devLock.current||!trustedDeveloper(developer)||!session||source?.status!=='pending'||source.source_type!=='hosted_file'||source.created_by!==session.user.id)return
    devLock.current=true;setDevBusy(true)
    const owner=session.user.id
    try{
      const result=await publishTrustedApk(supabase,source.id)
      if(activeUserId.current===owner)setMessage('تم نشر ملف APK دون فحص.'+(result.cleanupPending?' بقي تنظيف ملف قديم لدى الإدارة.':''))
    }catch{if(activeUserId.current===owner)setMessage('تعذر تأكيد النشر المباشر. راجع حالة المصدر أو اطلب مراجعة المدير.')}
    finally{if(activeUserId.current===owner){setMyAppsRetry(n=>n+1);refreshCatalog();setDevBusy(false)}devLock.current=false}
  }

  async function submitChange(e,app) {
    e.preventDefault()
    if(devLock.current||!isApprovedDeveloper||!session)return
    devLock.current=true;setDevBusy(true)
    const owner=session.user.id
    try {
    e.preventDefault()
    const draft=changeDrafts[app.id]||{tagline:app.tagline||'',description:app.description||''}
    if(draft.tagline===(app.tagline||'')&&draft.description===(app.description||'')){setMessage('لم تتغير بيانات التطبيق.');return}
    if(!draft.description.trim()){setMessage('أدخل وصف التطبيق.');return}
    const {error}=await supabase.from('app_change_requests').insert({app_id:app.id,developer_id:developer.id,submitted_by:session.user.id,payload:{tagline:draft.tagline,description:draft.description},status:'pending'})
    if(activeUserId.current!==owner)return
    setMessage(error?'تعذر إرسال طلب التعديل: '+error.message:'تم إرسال التعديل للمراجعة، وستبقى البيانات الحالية منشورة حتى الموافقة.')
    if(!error&&activeUserId.current===owner){setMyAppsRetry(n=>n+1);refreshAdmin()}
    }catch{if(activeUserId.current===owner)setMessage('تعذر إرسال الطلب. حاول مجدداً.')}finally{devLock.current=false;setDevBusy(false)}
  }

  async function requestTransfer(app) {
    if(devLock.current||!isApprovedDeveloper||!session)return
    devLock.current=true;setDevBusy(true)
    const owner=session.user.id
    try {
    const {error}=await supabase.from('app_transfer_requests').insert({app_id:app.id,developer_id:developer.id,requested_by:session.user.id,message:'طلب ربط التطبيق بحساب المطور المعتمد.'})
    if(activeUserId.current!==owner)return
    setMessage(error?'تعذر إرسال طلب النقل: '+error.message:'تم إرسال طلب نقل التطبيق إلى حسابك، وينتظر موافقة الإدارة.')
    if(!error&&activeUserId.current===owner){setMyAppsRetry(n=>n+1);refreshAdmin()}
    }catch{if(activeUserId.current===owner)setMessage('تعذر إرسال الطلب. حاول مجدداً.')}finally{devLock.current=false;setDevBusy(false)}
  }

  async function publishCatalogApp(id,status) {
    const [linksResult,sourcesResult]=await Promise.all([
      boundedRequest(signal=>supabase.from('app_platforms').select('platform,store_url,website_url').eq('app_id',id).abortSignal(signal)),
      boundedRequest(signal=>supabase.from('app_download_sources').select('platform,source_type,status,external_url,storage_path').eq('app_id',id).abortSignal(signal))
    ])
    if(linksResult.error||sourcesResult.error)throw Error('تعذر قراءة روابط التطبيق.')
    const sources=(sourcesResult.data||[]).filter(x=>x.status==='published'||status==='pending'&&x.status==='pending'&&x.source_type==='external_file').map(x=>({...x,status:'published'}))
    const problem=await draftPublicationProblem(linksResult.data,sources,path=>apkExists(supabase,path))
    if(problem)throw Error(problem)
    const {data,error}=await boundedRequest(signal=>supabase.rpc('admin_publish_catalog_app',{p_app_id:id,p_expected_status:status}).abortSignal(signal),30000)
    if(error||data!==id)throw Error(error?.message?.includes('catalog_missing_download')?'أكمل مصادر التنزيل قبل النشر.':'لم يصل تأكيد النشر؛ راجع حالة التطبيق قبل إعادة المحاولة.')
  }
  async function approveApp(id) {
    try{
      await publishCatalogApp(id,'pending')
      setMessage('تم نشر التطبيق وروابطه الخارجية. ملفات APK المعلقة تنتظر اعتمادك من قسم مصادر التنزيل.')
    }catch(error){setMessage('تعذر نشر التطبيق: '+error.message)}
    await refreshCatalog();await refreshAdmin()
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
    if(app.status==='draft'||app.status==='archived'){
      if(app.status==='draft'&&!window.confirm('هل راجعت المسودة وتريد نشرها الآن؟'))return
      try{
        await publishCatalogApp(app.id,app.status)
        setMessage('تم نشر التطبيق.')
      }catch(error){setMessage('تعذر تأكيد النشر: '+error.message)}
      await refreshAdmin();await refreshCatalog()
      return
    }
    const {data,error}=await supabase.from('apps').update({status:'pending',rejection_reason:null}).eq('id',app.id).eq('status',app.status).select('id').maybeSingle()
    setMessage(error||!data?'تعذر إعادة التطبيق إلى المراجعة.':'أعيد التطبيق إلى قائمة المراجعة.')
    if(!error&&data){await refreshAdmin();await refreshCatalog()}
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
  async function changeCategoryParent(category,parentId) {
    if(!isAdmin||!confirm('تغيير التصنيف الرئيسي مع إبقاء الرابط الحالي؟'))return
    const {data,error}=await supabase.from('categories').update({parent_id:parentId||null}).eq('id',category.id).select('id').maybeSingle()
    setMessage(error||!data?'تعذر تغيير التصنيف الرئيسي: '+(error?.message||'لا توجد صلاحية'):'تم نقل التصنيف مع الاحتفاظ برابطه.')
    if(data&&!error){await refreshAdmin();await refreshCatalog()}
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

  async function moderateSource(id,status,selectedSource=null) {
    if(!isAdmin)return false
    const source=selectedSource||adminData.sources.find(x=>x.id===id)
    if(!source||source.id!==id)return false
    const patch={status,published_at:status==='published'?new Date().toISOString():null}
    if(status==='published'&&source.source_type==='hosted_file'){
      try{
        const result=await publishHostedApk(supabase,source)
        setMessage('تم اعتماد مصدر التنزيل دون فحص.'+(result.cleanupPending.length?' بقي حذف الملف السابق من سجل الإصدارات.':''))
        await refreshAdmin();await refreshCatalog()
        return true
      }catch(error){setMessage(error.message);await refreshAdmin();await refreshCatalog();return false}
    }
    const {data,error}=await supabase.from('app_download_sources').update(patch).eq('id',id).eq('status',source.status).select('id').maybeSingle()
    if(error||!data){setMessage(error?.message||'لم يتم تعديل المصدر؛ تحقق من الصلاحية والحالة الحالية.');return false}
    setMessage(status==='published'?'تم اعتماد مصدر التنزيل دون فحص.':'تم إيقاف مصدر التنزيل.')
    await refreshAdmin();await refreshCatalog()
    return true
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
    if(adminSaveLock.current||!canDiscardAdminDraft())return
    const generation=++adminOpenGeneration.current
    setMessage('')
    try {
      const [appResult,screenshotResult,linkResult,categoryResult,tagResult] = await Promise.all([
        supabase.from('apps').select('*').eq('id',app.id).single(),
        supabase.from('app_screenshots').select('*').eq('app_id',app.id).order('sort_order'),
        supabase.from('app_platforms').select('platform,store_url,website_url').eq('app_id',app.id),
        supabase.from('app_categories').select('category_id').eq('app_id',app.id),
        supabase.from('app_tags').select('tag_id').eq('app_id',app.id)
      ])
      if(generation!==adminOpenGeneration.current)return
      if (appResult.error) throw appResult.error
      if (screenshotResult.error) throw screenshotResult.error
      if (linkResult.error) throw linkResult.error
      if (categoryResult.error) throw categoryResult.error
      if (tagResult.error) throw tagResult.error
      const fullApp=appResult.data, screenshots=screenshotResult.data||[], links=linkResult.data||[], cats=categoryResult.data||[], appTags=tagResult.data||[]
      const platformDraft={android:{enabled:false,store_url:''},ios:{enabled:false,store_url:''},web:{enabled:false,website_url:''}}
      links.forEach(link=>{if(platformDraft[link.platform])platformDraft[link.platform]={enabled:true,store_url:link.store_url||'',website_url:link.website_url||''}})
      mediaRequest.current++;setMediaImporting(false);setMediaImportStatus('');setMediaReplace(false);setStoreCandidate(null);setSelectedStoreFields([])
      setMediaImportUrl(links.find(link=>supportedStoreUrl(link.store_url))?.store_url||'')
      const draft={id:fullApp.id,expected_updated_at:fullApp.updated_at,name:fullApp.name,tagline:fullApp.tagline||'',description:fullApp.description||'',category_ids:[...new Set([fullApp.category_id,...cats.map(x=>x.category_id)].filter(Boolean))],tag_ids:appTags.map(x=>x.tag_id),...(Object.hasOwn(fullApp,'related_app_ids')?{related_app_ids:fullApp.related_app_ids||[]}:{}),icon_url:fullApp.icon_url||'',website_url:fullApp.website_url||'',privacy_policy_url:fullApp.privacy_policy_url||'',original_developer_name:fullApp.original_developer_name||'',screenshots_text:screenshots.map(x=>x.image_url).join('\n'),screenshots_original:screenshots.map(x=>x.image_url).join('\n'),saved_icon_url:safeExternalUrl(fullApp.icon_url),saved_icon_original_url:fullApp.icon_original_url||null,saved_screenshot_originals:Object.fromEntries(screenshots.map(x=>[safeExternalUrl(x.image_url),x.original_url||null])),platforms:platformDraft}
      adminOriginal.current=JSON.stringify(draft)
      setAdminEdit(draft);setAdminSourceTarget(null)
      setAdminTab('applications')
      if (location.hash !== '#/admin') location.hash='/admin'
      else setRoute('admin')
      requestAnimationFrame(()=>document.getElementById('admin-app-editor')?.scrollIntoView({block:'start',behavior:'smooth'}))
    } catch(error) { setMessage('تعذر تحميل بيانات محرر التطبيق: '+(error.message||'خطأ غير معروف')) }
  }

  async function importStoreMedia() {
    if (!adminEdit || !supportedStoreUrl(mediaImportUrl)) { setMediaImportStatus('أدخل رابط صفحة تطبيق صحيح في Google Play أو App Store.'); return }
    if(mediaImporting)return
    const request=++mediaRequest.current,appId=adminEdit.id,replace=mediaReplace,sourceUrl=mediaImportUrl.trim()
    setMediaImporting(true);setStoreCandidate(null);setSelectedStoreFields([]);setMediaImportStatus('جارٍ الاتصال بالمتجر وجلب البيانات...')
    try {
      const {data,error}=await supabase.functions.invoke('import-store-media',{body:{url:sourceUrl}})
      if(error){
        let explanation
        try{explanation=(await error.context?.json())?.error}catch{/* use SDK message */}
        throw new Error(explanation||error.message)
      }
      if(!data?.success)throw new Error(data?.error||'لم يتم العثور على صور في صفحة المتجر.')
      if(request!==mediaRequest.current)return
      const screenshots=(Array.isArray(data.screenshots)?data.screenshots:[]).filter(safeExternalUrl)
      const metadata=data.metadata||{}
      if(!screenshots.length&&!safeExternalUrl(data.icon_url)&&!importableTextFields.some(field=>metadata[field])&&!metadata.version_name)throw new Error('لم يتم العثور على بيانات قابلة للاستيراد.')
      const platform=storeListingKey(sourceUrl)?.split(':')[0]
      const [sources,versions]=await Promise.all([
        boundedRequest(signal=>supabase.from('app_download_sources').select('version_name').eq('app_id',appId).eq('platform',platform).eq('status','published').abortSignal(signal)),
        boundedRequest(signal=>supabase.from('app_versions').select('version_name,source_type,external_url').eq('app_id',appId).eq('status','published').abortSignal(signal))
      ])
      if(request!==mediaRequest.current)return
      const matchingLegacy=(versions.data||[]).filter(row=>row.source_type==='official_url'?storeListingKey(row.external_url)===storeListingKey(sourceUrl):platform==='android'&&['hosted_apk','external_apk'].includes(row.source_type))
      const currentVersions=[...new Set([...(sources.data||[]),...matchingLegacy].map(row=>row.version_name).filter(Boolean))]
      setStoreCandidate({...data,screenshots,appId,replace,sourceUrl,currentVersions})
      setSelectedStoreFields([])
      setMediaImportStatus('راجع البيانات المستوردة وحدد ما تريد تطبيقه على المسودة.')
    } catch(error) { if(request===mediaRequest.current)setMediaImportStatus('تعذر جلب البيانات: '+(error.message||'خطأ غير معروف')) }
    finally { if(request===mediaRequest.current)setMediaImporting(false) }
  }

  function canDiscardAdminDraft(){
    return !adminDirty||window.confirm('لديك تعديلات غير محفوظة. هل تريد تجاهلها؟')
  }
  function cancelAdminEdit(){
    if(adminSaveLock.current||!canDiscardAdminDraft())return
    adminOpenGeneration.current++;mediaRequest.current++;setMediaImporting(false);setMediaImportStatus('');setAdminEdit(null)
  }
  async function saveAdminEdit(e) {
    e.preventDefault()
    if(adminSaveLock.current||mediaImporting)return
    adminSaveLock.current=true;setAdminSaving(true)
    try {await persistAdminEdit()}
    catch(error){setMessage('تعذر إكمال الحفظ: '+(error.message||'خطأ غير معروف'))}
    finally{adminSaveLock.current=false;setAdminSaving(false)}
  }
  async function persistAdminEdit() {
    const {id,expected_updated_at,category_ids,tag_ids,screenshots_text,screenshots_original,platforms,imported_media,manual_icon,manual_screenshots,saved_icon_url,saved_icon_original_url,saved_screenshot_originals,...values}=adminEdit
    const screenshotLinks=splitImageLinks(screenshots_text)
    if(screenshotLinks.length+(manual_screenshots?.length||0)>20||screenshotLinks.some(url=>!safeExternalUrl(url))){setMessage('تأكد من أن روابط الصور صحيحة وتبدأ بـ HTTP أو HTTPS.');return}
    const enabledPlatforms=Object.entries(platforms||{}).filter(([,value])=>value.enabled)
    if(!enabledPlatforms.length){setMessage('يجب اختيار منصة واحدة على الأقل.');return}
    const missingPlatformUrl=enabledPlatforms.find(([platform,value])=>platform!=='android'&&!(platform==='web'?value.website_url:value.store_url)?.trim())
    if(enabledPlatforms.some(([platform,value])=>platform==='android'&&!value.store_url?.trim())){
      const {data,error}=await boundedRequest(signal=>supabase.from('app_download_sources').select('id').eq('app_id',id).eq('platform','android').limit(1).abortSignal(signal))
      if(error||!data?.length){setMessage('أدخل رابط Google Play أو أضف مصدر APK للتطبيق قبل الحفظ.');return}
    }
    if(missingPlatformUrl){setMessage('أدخل رابط '+platformNames[missingPlatformUrl[0]]+' قبل الحفظ.');return}
    if(appNameKey(values.name)!==appNameKey(adminData.allApps.find(a=>a.id===id)?.name)&&findDuplicateApp(values.name,adminData.allApps,id)){setMessage('يوجد تطبيق آخر بهذا الاسم.');return}
    const mediaPending=imageWorkPending(adminEdit)
    if(mediaPending)await ensureImageSchema(supabase)
    const galleryChanged=screenshotLinks.join('\n')!==splitImageLinks(screenshots_original).join('\n')||galleryWorkPending(adminEdit)
    if(mediaPending)setMessage('جارٍ ضغط الصور وحفظها...')
    const media=await prepareAppMedia(supabase,id,adminEdit)
    const iconPatch=media.iconChanged?{icon_url:media.icon_url,icon_original_url:media.icon_original_url}:{}
    const platformRows=enabledPlatforms.map(([platform,v])=>({platform,store_url:platform==='web'?null:(v.store_url||'').trim()||null,website_url:platform==='web'?(v.website_url||'').trim()||null:null}))
    const {data,error}=await boundedRequest(signal=>supabase.rpc('admin_save_catalog_app',{
      p_app_id:id,p_expected_updated_at:expected_updated_at,p_fields:{...values,...iconPatch},
      p_categories:category_ids||[],p_tags:tag_ids||[],p_platforms:platformRows,
      p_screenshots:galleryChanged?media.screenshots.map(({image_url,original_url})=>({image_url,original_url:original_url||null})):null
    }).abortSignal(signal),30000)
    if(error||data!==id){
      const code=error?.message||''
      setMessage(duplicateAppError(error)?'يوجد تطبيق آخر بهذا الاسم.':code.includes('catalog_stale')?'تغيّرت بيانات التطبيق. افتح أحدث نسخة قبل إعادة الحفظ.':code.includes('catalog_missing_download')?'لا يمكن حفظ تطبيق منشور بدون مصدر تنزيل لكل منصة.':'لم يصل تأكيد الحفظ؛ تحقق من أحدث بيانات التطبيق قبل إعادة المحاولة.')
      return
    }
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
    const {error}=await supabase.from('categories').insert({name_ar:categoryForm.name_ar,slug:categoryForm.slug||slug(categoryForm.name_ar),icon:categoryForm.icon,sort_order:adminData.categories.length+1,is_active:true,...(categoryForm.parent_id?{parent_id:categoryForm.parent_id}:{})})
    setMessage(error?'تعذر إضافة التصنيف: '+error.message:'تمت إضافة التصنيف.')
    if(!error){setCategoryForm({name_ar:'',slug:'',icon:'▦',parent_id:''});await refreshCatalog();await refreshAdmin()}
  }
  async function updateReport(id,status) {
    const {error}=await supabase.from('app_reports').update({status,resolved_at:status==='resolved'?new Date().toISOString():null}).eq('id',id)
    setMessage(error?error.message:'تم تحديث حالة البلاغ.')
    if(!error)refreshAdmin()
  }

  async function saveHomeSettings(config){
    if(!isAdmin||!homeSettingsAvailable)throw Error('Unavailable')
    const {data,error}=await supabase.from('store_home_settings').update({config,updated_at:new Date().toISOString()}).eq('id',1).select('config').single()
    if(error||!data)throw Error('Save failed')
    setHomeSettings(data.config)
  }

  async function setPromotion() {
    if(!promoAppId){setMessage('اختر تطبيقاً أولاً.');return}
    if(!Number.isInteger(Number(promoOrder))||Number(promoOrder)<0||Number(promoOrder)>9999){setMessage('أدخل ترتيباً بين 0 و9999.');return}
    const {error}=await supabase.from('promoted_apps').upsert({app_id:promoAppId,placement:promoPlacement,sort_order:Number(promoOrder),starts_at:new Date().toISOString(),ends_at:null,is_active:true},{onConflict:'app_id,placement'})
    setMessage(error?error.message:'تمت إضافة التطبيق إلى القسم المحدد.')
    if(!error)refreshCatalog()
  }
  async function removePromotion(id) {
    const {error}=await supabase.from('promoted_apps').delete().eq('id',id)
    setMessage(error?error.message:'تم إيقاف الترويج.')
    if(!error)refreshCatalog()
  }

  function requestLogin(){setMessage('');setAuthMode('login');setLoginOpen(true)}
  async function toggleFavorite(appId) {
    if(!session){requestLogin();return}
    await favoriteState.toggle(appId)
  }
  async function reportApp(appId,reason,details) {
    const payload=validateReport(reason,details)
    if(!payload){setMessage('يرجى اختيار سبب صالح وكتابة تفاصيل مختصرة.');return false}
    const {error}=await (session?supabase.from('app_reports').insert({app_id:appId,reporter_id:session.user.id,...payload}):supabase.rpc('submit_guest_report',{p_app_id:appId,p_reason:payload.reason,p_details:payload.details}))
    setMessage(error?(error.message?.includes('guest_report_limit')?'بلغ الإبلاغ دون حساب حده المؤقت. سجّل الدخول أو حاول لاحقاً.':'تعذر إرسال البلاغ. حاول مجدداً.'):'تم إرسال البلاغ إلى الإدارة.')
    return !error
  }
  async function openDownload(app,platform,source,explicitUrl=null) {
    if(previewMode){setMessage('هذا تنزيل تجريبي فقط؛ لا يوجد ملف APK حقيقي.');return}
    if(downloadLock.current)return
    downloadLock.current=true;setMessage('')
    try{
    let url=source?.external_url||explicitUrl||null
    if(isR2Path(source?.storage_path)){
      url=r2DownloadUrl(source.id)
      window.open(url,'_blank','noopener,noreferrer')
    }else if(source?.storage_path){
      const popup=window.open('about:blank','_blank')
      if(popup) popup.opener=null
      const {data,error}=await boundedRequest(()=>supabase.storage.from('app-files').createSignedUrl(source.storage_path,3600,{download:true}))
      if(error||!data?.signedUrl){popup?.close();setMessage('تعذر إنشاء رابط تنزيل آمن للملف. تحقق من اتصال الإنترنت وحاول مجدداً.');return}
      url=safeExternalUrl(data.signedUrl)
      if(!url){popup?.close();setMessage('رابط التنزيل غير صالح.');return}
      if(popup) popup.location.href=url
      else location.href=url
    }else{
      if(!url){
        const p=(app.app_platforms||[]).find(x=>x.platform===platform)
        url=p?.store_url||p?.website_url||null
      }
      url=safeExternalUrl(url)
      if(!url){setMessage('رابط التنزيل غير صالح.');return}
      window.open(url,'_blank','noopener,noreferrer')
    }
    // Analytics must not delay downloads or trigger a full catalogue reload.
    void boundedRequest(signal=>supabase.from('app_download_events').insert({app_id:app.id,platform,source_id:source?.id||null,client_token:getDownloadClientToken()}).abortSignal(signal))
    }finally{downloadLock.current=false}
  }

  async function saveProfile(e){
    e.preventDefault();if(!session?.user||!supabase||profileSaving)return
    const id=session.user.id,version=authEventVersion.current,name=profileName.trim()
    if(!name||name.length>100){setMessage('يرجى إدخال اسم من 1 إلى 100 حرف.');return}
    setProfileSaving(true);setMessage('')
    try{
      const {data,error}=await supabase.from('profiles').update({full_name:name,updated_at:new Date().toISOString()}).eq('id',id).select('id,full_name,role').maybeSingle()
      if(activeUserId.current!==id||authEventVersion.current!==version)return
      if(error||!data)throw Error('save')
      setProfile(data);setProfileName(data.full_name);setMessage('تم حفظ بيانات الحساب.')
    }catch{if(activeUserId.current===id&&authEventVersion.current===version)setMessage('تعذر حفظ بيانات الحساب. حاول مجدداً.')}
    finally{if(activeUserId.current===id&&authEventVersion.current===version)setProfileSaving(false)}
  }
  async function signOut(){if(!supabase)return;const {error}=await supabase.auth.signOut();if(error){setMessage('تعذر تسجيل الخروج: '+error.message);return}activeUserId.current=null;authEventVersion.current++;clearAdminAccess();setStaffAccess([]);setPassword('');setForm(blankForm());setNewAppMode('manual');setNewAppFormKey(k=>k+1);setSession(null);setProfile(null);setProfileName('');setProfileSaving(false);setDeveloper(null);setMyApps([]);setMessage('');setRoute('home');location.hash='/'}
  const selectedCategory=route.startsWith('category/')?route.slice('category/'.length):category
  const currentCategory=categoriesView.find(c=>c.slug===selectedCategory)
  const categoryApps=currentCategory?apps.filter(a=>categoryMatches(a,selectedCategory,categoriesView)):[]
  const developerApps=route.startsWith('developer-profile/')&&publicDeveloper?apps.filter(a=>a.developer_id===publicDeveloper.id):[]
  const publisherApps=apps.filter(a=>a.listing_source==='admin')
  const relatedApps=relatedCatalogApps(detail,apps,categoriesView,{preference:platformPreference,device:devicePlatform})
  const detailPromoted=detail?visibleApps.filter(a=>a.id!==detail.id&&!relatedApps.some(r=>r.id===a.id)&&promotions.some(p=>p.placement==='promoted'&&p.app_id===a.id)).slice(0,4):[]

  const isBrowse=route==='browse'||route.startsWith('browse/')||route.startsWith('search/')
  const browseMode=route.startsWith('browse/')?route.slice(7):'all'
  const webOnly=browseMode==='web-only'
  const customBrowse=browseMode.startsWith('section/')
  const selectedSection=customBrowse?normalizeHomeSettings(homeSettings).sections.find(s=>s.key===browseMode.slice(8)&&s.key.startsWith('custom-')&&s.visible):null
  const selectedCollection=browseMode.startsWith('collection/')?normalizeHomeSettings(homeSettings).collections.find(c=>c.id===browseMode.slice(11)):null
  const browseApps=customBrowse?customSectionApps(selectedSection,apps,categoriesView,{trending:trendingApps,promoted:promotedApps,popular:popularApps,newest:newApps}):webOnly?apps.filter(isWebOnly):browseMode.startsWith('collection/')?collectionApps(selectedCollection,apps,categoriesView):browseMode==='recommended'?Array.from(new Map([...promotedApps,...trendingApps].map(a=>[a.id,a])).values()):browseMode==='trending'?trendingApps:browseMode==='popular'?popularApps:browseMode==='new'?newApps:apps
  const browseScope=webOnly?'web':customBrowse?'section':browseMode.startsWith('collection/')?'group':['recommended','trending','popular','new'].includes(browseMode)?'section':'all'
  const browseTitle=selectedSection?.title||selectedCollection?.title||({ 'web-only':'خدمات الويب فقط',recommended:'تطبيقات تستحق التجربة',trending:'اختيارات المتجر',popular:'الأكثر نقرًا على التنزيل',new:'أُضيفت حديثاً'})[browseMode]||(customBrowse?'القسم غير متاح':browseMode.startsWith('collection/')?'المجموعة غير متاحة':'جميع التطبيقات')
  const catalogStateProps={onGlobalSearch:href=>catalogStates.current.delete(href.slice(2)),initialState:catalogStates.current.get(route),onStateChange:saveCatalogState,favoriteState,signedIn:!!session,onToggleFavorite:toggleFavorite}
  const appBackHref='#/'+returnCatalog
  const searchBox=<AppSearch home query={query} onChange={setQuery} apps={visibleApps} placeholder="ابحث عن تطبيق أو مطور أو تصنيف..." onChoose={()=>setQuery('')} onSubmit={value=>{const href=browsePath(value);catalogStates.current.delete(href.slice(2));location.hash=href.slice(1);setQuery('')}}/>

  return <QuickPreviewProvider apps={apps} route={route}><div className={'shell'+(route==='admin'&&isAdmin?' admin-shell-active':'')}>
    {previewMode&&<aside className="synthetic-banner" aria-label="المعاينة التجريبية"><div><strong>معاينة الإصدار 2.0</strong><small>بيانات وهمية • لا تستخدم معلومات حقيقية. التعديلات مؤقتة وتُصفّر عند تحديث الصفحة.</small></div><div><button type="button" onClick={()=>{setDemoRole('visitor');location.hash='/'}}>تجربة الزائر</button><button type="button" onClick={()=>{setDemoRole('admin');location.hash='/admin'}}>تجربة المدير</button></div></aside>}
    <button className="skip-content" onClick={()=>{const main=document.querySelector("main");if(main){main.tabIndex=-1;main.focus()}}}>انتقل إلى المحتوى</button>
    <header className="header">
      <a className="brand" href="#/"><span className="brand-logo"><ShoppingBag size={24} strokeWidth={2} aria-hidden="true"/></span><span><b>متجر تطبيقات سوريا</b><small>التطبيقات السورية في مكان واحد</small></span></a>
      <nav aria-label="التنقل الرئيسي"><a className={route==='home'?'active':''} aria-current={route==='home'?'page':undefined} href="#/">الرئيسية</a><a className={isBrowse||route.startsWith('app/')?'active':''} aria-current={isBrowse?'page':undefined} href="#/browse">التطبيقات</a><a className={route==='categories'||route.startsWith('category/')?'active':''} aria-current={route==='categories'||route.startsWith('category/')?'page':undefined} href="#/categories">التصنيفات</a><a className={route==='developer'?'active':''} aria-current={route==='developer'?'page':undefined} href="#/developer">للمطورين</a></nav>
      <div className="header-end"><ThemeControl {...theme}/>{session?<div className="user-actions">{isAdmin&&<a href="#/admin">الإدارة</a>}{authReady&&staffAccess.length>0&&!isAdmin&&<a href="#/staff">لوحة الموظف</a>}<a href="#/favorites">المفضلة</a><a className="updates-link" href="#/updates" aria-label={'التحديثات، '+updates.unread+' غير مقروءة'}><Bell size={19}/>{updates.unread>0&&<span className="update-count">{updates.unread}</span>}</a><a href="#/account">حسابي</a><span>{profile?.full_name||session.user.email}</span><button className="text-button" onClick={signOut}>خروج</button></div>:<button className="small-button" onClick={()=>{setAuthMode('login');setLoginOpen(true)}}>تسجيل الدخول</button>}</div>
    </header>

    {route==='home'&&<HomePage searchBox={searchBox} categoriesView={categoriesView} loading={loading} catalogError={catalogError} homeLayout={homeLayout} apps={visibleApps} onRetry={refreshCatalog} {...platformProps} />}

    {isBrowse&&<CatalogPage key={route} title={browseTitle} scope={browseScope} description={webOnly?'مواقع وخدمات تُستخدم من المتصفح، دون تطبيق Android أو iOS مسجل في الدليل.':selectedSection?.description||undefined} lockPlatform={webOnly} showDirectory={!webOnly&&!customBrowse&&!browseMode.startsWith('collection/')} initialQuery={browseQuery(route)} initialSort={browseMode==='new'?'new':browseMode==='popular'?'popular':'relevance'} apps={browseApps} categories={categoriesView} developers={developers} counts={eventCounts} loading={loading} error={catalogError} onRetry={refreshCatalog} {...catalogStateProps} {...platformProps} {...(webOnly?{platform:'web'}:{})}/>}
    {['privacy','usage','publishing','report'].includes(route)&&<InformationPage type={route} />}

    {route==='categories'&&<CategoriesPage categoriesView={categoriesView} />}

    {route.startsWith('category/')&&<CatalogPage key={route} title={categoriesView.find(c=>c.slug===selectedCategory)?.name_ar||'التصنيف'} scope="category" apps={categoryApps} categories={categoriesView} titleExtra={<nav className="category-links" aria-label="التصنيفات المرتبطة"><a href="#/categories">جميع التصنيفات</a>{categoriesView.filter(c=>c.id===currentCategory?.parent_id).map(c=><a key={c.id} href={'#/category/'+c.slug}>{c.name_ar}</a>)}{childCategories(categoriesView,currentCategory?.id).map(c=><a key={c.id} href={'#/category/'+c.slug}>{c.name_ar}</a>)}</nav>} counts={eventCounts} loading={loading} error={catalogError} onRetry={refreshCatalog} showDirectory={false} {...catalogStateProps} {...platformProps} />}

    {route==='publisher'&&<PublisherPage key={route} publisherApps={publisherApps} categories={categoriesView} counts={eventCounts} loading={loading} error={catalogError} onRetry={refreshCatalog} {...catalogStateProps} {...platformProps} />}

    {route.startsWith('developer-profile/')&&<DeveloperProfilePage key={route} publicDeveloper={publicDeveloper} developerApps={developerApps} profileLoading={developerPageLoading} profileError={developerPageError} onRetryProfile={()=>setDeveloperPageRetry(n=>n+1)} categories={categoriesView} counts={eventCounts} loading={loading} error={catalogError} onRetry={refreshCatalog} {...catalogStateProps} {...platformProps} />}

    {route.startsWith('app/')&&<AppDetailPage detail={detail} backHref={appBackHref} isAdmin={isAdmin} openAdminEdit={openAdminEdit} openDownload={openDownload} favorites={favorites} favoriteState={favoriteState} signedIn={!!session} toggleFavorite={toggleFavorite} reportApp={reportApp} canReport={true} requestLogin={()=>{setAuthMode('login');setLoginOpen(true)}} relatedApps={relatedApps} detailPromoted={detailPromoted} message={message} loading={detailLoading} error={detailError} onRetry={()=>setDetailRetry(x=>x+1)} {...platformProps} />}

    {route==='developer'&&<main className="inner narrow"><div className="page-title"><small>بوابة المطورين</small><h1>انشر تطبيقك في الدليل السوري</h1><p>أنشئ حساباً، ثم أرسل بيانات المطور إلى الإدارة لاعتمادها.</p></div>{!session?<div className="panel"><b>تسجيل الدخول مطلوب</b><p>أنشئ حساباً بالبريد وكلمة المرور، ثم أكمل طلب اعتماد المطور.</p><button className="primary" onClick={()=>{setAuthMode('signup');setLoginOpen(true)}}>إنشاء حساب</button></div>:developer?<div className="panel"><b>{developer.status==='approved'?'حساب المطور معتمد':developer.status==='rejected'?'تم رفض طلب اعتمادك':developer.status==='suspended'?'حساب المطور موقوف':'طلبك قيد المراجعة'}</b><p>{developer.status==='approved'?'يمكنك إدارة تطبيقاتك من لوحة المطور.':'ستظهر لك لوحة المطور بعد اعتماد الحساب.'}</p>{developer.status==='approved'&&<a className="primary" href="#/dashboard">فتح لوحة المطور</a>}</div>:<form className="panel form" onSubmit={applyDeveloper}><b>طلب حساب مطور</b>
      <label>الاسم الكامل<input required value={devForm.full_name} onChange={e=>setDevForm({...devForm,full_name:e.target.value})}/></label>
      <label>اسم الشركة أو الجهة (اختياري)<input value={devForm.organization_name} onChange={e=>setDevForm({...devForm,organization_name:e.target.value})}/></label>
      <p className="notice">رقم الهاتف وواتساب للاستخدام الإداري فقط، ولا يظهران في صفحة المطور العامة.</p><div className="form-row"><label>رقم الهاتف<input value={devForm.phone} onChange={e=>setDevForm({...devForm,phone:e.target.value})}/></label><label>واتساب<input value={devForm.whatsapp} onChange={e=>setDevForm({...devForm,whatsapp:e.target.value})}/></label></div>
      <label>الموقع الإلكتروني<input type="url" value={devForm.website_url} onChange={e=>setDevForm({...devForm,website_url:e.target.value})}/></label>
      <label>نبذة تعريفية<textarea value={devForm.description} onChange={e=>setDevForm({...devForm,description:e.target.value})}/></label>
      <button className="primary">إرسال طلب الاعتماد</button>{message&&<p className="message">{message}</p>}</form>}</main>}

    {route==='submit'&&<main className="inner narrow"><div className="page-title"><small>{isAdmin?'إدارة التطبيقات':'بوابة المطورين'}</small><h1>{isAdmin?'إضافة تطبيق إدارياً':trustedDeveloper(developer)?'إضافة تطبيق جديد':'إرسال تطبيق للمراجعة'}</h1><p>يمكن اختيار Android وApple والويب معاً. يمكن إضافة رابط المتجر وملف APK في الوقت نفسه.</p></div>{!session?<div className="panel"><b>تسجيل الدخول مطلوب</b><button className="primary" onClick={()=>{setAuthMode('login');setLoginOpen(true)}}>تسجيل الدخول</button></div>:!isAdmin&&!isApprovedDeveloper?<div className="panel"><b>حساب مطور معتمد مطلوب</b><a className="primary" href="#/developer">طلب اعتماد مطور</a></div>:<form className="panel form" onSubmit={submitApp}>
      {isAdmin&&<><div className="new-app-method" role="group" aria-label="طريقة إضافة التطبيق"><button type="button" className={newAppMode==='manual'?'active':''} disabled={submitBusy||newAppImporting} onClick={()=>setNewAppMode('manual')}>إدخال يدوي</button><button type="button" className={newAppMode==='store'?'active':''} disabled={submitBusy||newAppImporting} onClick={()=>setNewAppMode('store')}>استيراد من متجر</button><button type="button" className={newAppMode==='apk'?'active':''} disabled={submitBusy||newAppImporting} onClick={()=>setNewAppMode('apk')}>استخراج من APK</button></div>
      {newAppMode==='store'&&<NewAppStoreImport key={session.user.id+':'+newAppFormKey} client={supabase} initialUrl={form.package_id?'https://play.google.com/store/apps/details?id='+encodeURIComponent(form.package_id):''} busy={submitBusy} onBusyChange={setNewAppImporting} onApply={(data,selected,url)=>setForm(old=>mergeNewAppStoreDraft(old,data,selected,url))}/>}</>}
      <fieldset className="app-editor-fields" disabled={submitBusy||newAppImporting}>

      {isAdmin&&newAppMode==='apk'&&<label>اختر ملف APK<input type="file" accept=".apk,application/vnd.android.package-archive" onChange={e=>{const file=e.target.files?.[0]||null;setForm(old=>({...old,apk_file:file,platforms:{...old.platforms,android:{...old.platforms.android,enabled:true}}}))}}/></label>}
      {isAdmin&&form.apk_file&&<><ApkMetadataPanel file={form.apk_file} onResult={setApkMetadata} onApply={(data,selected)=>setForm(old=>applyApkDraft(old,data,selected))} busy={submitBusy}/><div className="review-actions"><button type="button" className="secondary" disabled={submitBusy} onClick={()=>setForm(old=>({...old,apk_file:null}))}>إزالة ملف APK المحدد</button>{form.package_id&&newAppMode!=='store'&&<button type="button" className="secondary" disabled={submitBusy} onClick={()=>setNewAppMode('store')}>استكمال البيانات من Google Play</button>}</div></>}
      <label>اسم التطبيق<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      {isAdmin&&<div className="new-app-slug"><label>معرّف رابط التطبيق<input dir="ltr" value={newAppSlug} onChange={e=>setForm({...form,slug_override:e.target.value.toLowerCase()})} placeholder="com.example.app"/></label><small dir="ltr">#/app/{newAppSlug||'…'}</small>{form.slug_override!==null&&<button type="button" className="secondary" onClick={()=>setForm({...form,slug_override:null})}>استخدام المعرّف التلقائي</button>}</div>}
      <label>وصف مختصر<input value={form.tagline} onChange={e=>setForm({...form,tagline:e.target.value})}/></label>
      <label>الوصف الكامل<textarea required rows="4" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
      <div className="category-multi"><b>تصنيفات التطبيق</b><small>يمكن اختيار أكثر من تصنيف.</small><div>{categories.map(c=><label key={c.id}><input type="checkbox" checked={(form.category_ids||[]).includes(c.id)} onChange={e=>setForm({...form,category_ids:e.target.checked?[...(form.category_ids||[]),c.id]:(form.category_ids||[]).filter(id=>id!==c.id)})}/><span>{c.icon} {categoryLabel(c,categories)}</span></label>)}</div></div>
      <label>رابط الأيقونة<input type="url" value={form.icon_url} onChange={e=>setForm({...form,icon_url:e.target.value})}/></label>
      {isAdmin&&<ManualImageUploads draft={form} setDraft={setForm} busy={submitBusy}/>}
      {isAdmin&&<label>لقطات الشاشة (رابط في كل سطر)<textarea dir="ltr" rows="4" value={form.screenshots_text} onChange={e=>setForm({...form,screenshots_text:e.target.value})}/></label>}
      {isAdmin&&<label>اسم المطور الحقيقي (معلومة فقط، غير قابلة للضغط)<input value={form.original_developer_name} onChange={e=>setForm({...form,original_developer_name:e.target.value})}/></label>}
      <div className="platform-picker"><b>المنصات المتاحة</b><p>اختر منصة واحدة أو أكثر، وستظهر حقولها.</p>
        {Object.keys(platformNames).map(platform=><label className="platform-check" key={platform}><input type="checkbox" checked={form.platforms[platform].enabled} onChange={e=>setForm({...form,platforms:{...form.platforms,[platform]:{...form.platforms[platform],enabled:e.target.checked}}})}/><span>{platformNames[platform]}</span></label>)}
      </div>
      {form.platforms.android.enabled&&<div className="platform-form"><h3>Android</h3><label>رابط Google Play<input type="url" placeholder="https://play.google.com/store/apps/..." value={form.platforms.android.store_url} onChange={e=>setForm({...form,platforms:{...form.platforms,android:{...form.platforms.android,store_url:e.target.value}}})}/></label><label>رابط APK خارجي (اختياري)<input type="url" placeholder="رابط تنزيل مباشر" value={form.apk_url} onChange={e=>setForm({...form,apk_url:e.target.value})}/></label>{!(isAdmin&&newAppMode==='apk')&&<label>أو رفع ملف APK<input type="file" accept=".apk,application/vnd.android.package-archive,application/octet-stream" onChange={e=>setForm({...form,apk_file:e.target.files?.[0]||null})}/></label>}{form.apk_file&&<small>الملف المحدد: {form.apk_file.name}</small>}<div className="form-row"><label>رقم الإصدار<input value={form.version_name} onChange={e=>setForm({...form,version_name:e.target.value})}/></label><label>ملاحظات الإصدار<input value={form.release_notes} onChange={e=>setForm({...form,release_notes:e.target.value})}/></label></div></div>}
      {form.platforms.ios.enabled&&<div className="platform-form"><h3>Apple / iOS</h3><label>رابط App Store<input required type="url" placeholder="https://apps.apple.com/..." value={form.platforms.ios.store_url} onChange={e=>setForm({...form,platforms:{...form.platforms,ios:{...form.platforms.ios,store_url:e.target.value}}})}/></label></div>}
      {form.platforms.web.enabled&&<div className="platform-form"><h3>موقع الويب</h3><label>رابط الموقع<input required type="url" placeholder="https://example.com" value={form.platforms.web.website_url} onChange={e=>setForm({...form,platforms:{...form.platforms,web:{...form.platforms.web,website_url:e.target.value}}})}/></label></div>}
      </fieldset>
      {isAdmin&&<AdminDraftPreview draft={form} platformNames={platformNames}/>}
      <div className="notice">{isAdmin?'سيتم نشر التطبيق مباشرة من حساب الإدارة.':'لن يظهر التطبيق للزوار حتى تراجعه الإدارة وتوافق عليه.'} يمكن الجمع بين رابط المتجر وملف APK. {isAdmin?'ينشر الملف دون فحص.':'يبقى الملف بانتظار اعتماد الإدارة.'}</div>
      {submitBusy&&apkUploadProgress!==null&&<div role="status">رفع APK: {apkUploadProgress}% <progress max={100} value={apkUploadProgress}/></div>}<button className="primary" disabled={submitBusy||newAppImporting||apkMetadataPending}>{submitBusy?'جارٍ حفظ التطبيق...':isAdmin?'إضافة ونشر التطبيق':trustedDeveloper(developer)?'حفظ ونشر التطبيق':'إرسال للمراجعة'}</button>{isAdmin&&findDuplicateApp(form.name,[...apps,...adminData.allApps])&&<button type="button" className="secondary" onClick={()=>{const match=findDuplicateApp(form.name,[...apps,...adminData.allApps]);setAdminSourceTarget(match.id);setAdminTab('applications');location.hash='/admin'}}>إدارة ملفات التطبيق الموجود</button>}{message&&<p className="message">{message}</p>}
    </form>}</main>}

    {(route==='account'||(route==='dashboard'&&(!session||!developer)))&&<AccountPage authReady={authReady} session={session} profile={profile} developer={developer} isAdmin={isAdmin} profileName={profileName} onNameChange={setProfileName} saving={profileSaving} onSave={saveProfile} onPassword={()=>{setEmail(session?.user?.email||'');setMessage('');setAuthMode('reset');setLoginOpen(true)}} onSignOut={signOut} onLogin={requestLogin} onSignup={()=>{setMessage('');setAuthMode('signup');setLoginOpen(true)}} favorites={favoriteState} updates={updates} message={message}/>}
    {route==='favorites'&&<FavoritesPage key={session?.user?.id||'guest'} authReady={authReady} session={session} favorites={favoriteState} apps={apps} catalogLoading={loading} catalogError={catalogError} onRetryCatalog={refreshCatalog} onLogin={requestLogin} device={devicePlatform}/>}
    {route==='updates'&&<UpdatesPage session={session} authReady={authReady} updates={updates} loading={loading} catalogError={catalogError} onRetryCatalog={refreshCatalog} onLogin={requestLogin}/>}
    {route==='dashboard'&&session&&developer&&<main className="inner">{!authReady?<div className="panel" role="status">جارٍ تحميل الحساب...</div>:<><div className="page-title"><h1>لوحة المطور</h1><p>تابع تطبيقاتك وإصداراتها وطلبات النقل والتعديلات.</p>{trustedDeveloper(developer)&&<p className="notice">حساب موثوق: تنشر الروابط والملفات مباشرة بعد التحقق من اكتمال رفعها. إذا تعذر التأكيد، راجع حالة المصدر؛ لا يعني النشر أن الملف مفحوص.</p>}<a className="back" href="#/account">← الحساب الشخصي</a></div>{!isApprovedDeveloper?<section className="panel"><p>حساب المطور غير معتمد حالياً.</p><a className="secondary" href="#/developer">متابعة طلب الاعتماد</a></section>:<>
      <div className="stats-grid"><div><b>{myApps.length}</b><small>إجمالي التطبيقات</small></div><div><b>{myApps.filter(a=>a.status==='published').length}</b><small>منشورة</small></div><div><b>{myApps.filter(a=>a.status==='pending').length}</b><small>قيد المراجعة</small></div></div>
      <div className="dashboard-actions"><a className="primary" href="#/submit">+ إضافة تطبيق جديد</a><button className="secondary" onClick={()=>setMyAppsRetry(n=>n+1)}>تحديث البيانات ↻</button></div>
      <nav className="developer-tabs" aria-label="أقسام لوحة المطور">{[['apps','تطبيقاتي'],['requests','طلباتي'],['transfer','نقل تطبيق']].map(([id,label])=><button key={id} type="button" className={devTab===id?'active':''} aria-pressed={devTab===id} onClick={()=>{setDevTab(id);setDevQuery('');setDevStatus('all')}}>{label}</button>)}</nav>
      {message&&<p className="message" role="status">{message}</p>}
      {myAppsStatus==='loading'?<div className="panel" role="status">جارٍ تحميل تطبيقاتك وطلباتك...</div>:myAppsStatus==='error'?<div className="panel" role="alert">تعذر تحميل بيانات لوحة المطور. <button className="secondary" onClick={()=>setMyAppsRetry(n=>n+1)}>إعادة المحاولة</button></div>:<>
      {devTab!=='requests'&&<div className="developer-filters"><input type="search" aria-label="بحث في التطبيقات" placeholder="ابحث باسم التطبيق..." value={devQuery} onChange={e=>setDevQuery(e.target.value)}/>{devTab==='apps'&&<select aria-label="حالة التطبيق" value={devStatus} onChange={e=>setDevStatus(e.target.value)}><option value="all">جميع الحالات</option>{Object.entries(developerStatus).filter(([id])=>id!=='approved').map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>}</div>}
      {devTab==='apps'&&<>
      {dashboardApps(myApps,devQuery,devStatus).map(app=><section className="panel admin-panel" key={app.id}><div className="review-row"><div><strong>{app.name}</strong><small>{app.status==='published'?'منشور':app.status==='pending'?'قيد المراجعة':app.status==='rejected'?'مرفوض':'غير منشور'} · {app.category?.name_ar}</small>{app.rejection_reason&&<p>سبب الرفض: {app.rejection_reason}</p>}</div>{app.status==='published'&&<a className="secondary" href={'#/app/'+encodeURIComponent(app.slug)}>عرض التطبيق</a>}</div>
        {['published','pending','rejected'].includes(app.status)&&<><button className="secondary" disabled={devBusy} onClick={()=>setEditTarget(editTarget===app.id?null:app.id)}>{editTarget===app.id?'إغلاق التعديل':'طلب تعديل البيانات'}</button>{editTarget===app.id&&<form className="form inline-form" onSubmit={e=>submitChange(e,app)}><b>طلب تعديل بيانات التطبيق</b><label>الوصف المختصر<input value={(changeDrafts[app.id]||{tagline:app.tagline||'',description:app.description||''}).tagline} onChange={e=>setChangeDrafts(old=>({...old,[app.id]:{...(old[app.id]||{tagline:app.tagline||'',description:app.description||''}),tagline:e.target.value}}))}/></label><label>الوصف الكامل<textarea value={(changeDrafts[app.id]||{tagline:app.tagline||'',description:app.description||''}).description} onChange={e=>setChangeDrafts(old=>({...old,[app.id]:{...(old[app.id]||{tagline:app.tagline||'',description:app.description||''}),description:e.target.value}}))}/></label><button className="secondary" disabled={devBusy||myRequests.changes.some(r=>r.app_id===app.id&&r.status==='pending')}>إرسال التعديل للمراجعة</button></form>}
        {app.status==='published'&&<>        <button className="secondary" disabled={devBusy} onClick={()=>{setVersionTarget(versionTarget===app.id?null:app.id);setVersionDraft({platform:'android',version_name:'',external_url:'',file:null,release_notes:''})}}>إضافة إصدار جديد</button>
        {versionTarget===app.id&&<form className="form inline-form" onSubmit={e=>submitVersion(e,app)}><label>المنصة<select value={versionDraft.platform} onChange={e=>setVersionDraft({...versionDraft,platform:e.target.value,file:null})}><option value="android">Android</option><option value="ios">Apple</option><option value="web">ويب</option></select></label><label>رقم الإصدار<input value={versionDraft.version_name} onChange={e=>setVersionDraft({...versionDraft,version_name:e.target.value})}/></label><label>رابط ملف خارجي<input type="url" value={versionDraft.external_url} onChange={e=>setVersionDraft({...versionDraft,external_url:e.target.value})}/></label>{versionDraft.platform==='android'&&<label>أو رفع ملف<input type="file" accept=".apk,application/vnd.android.package-archive,application/octet-stream" onChange={e=>setVersionDraft({...versionDraft,file:e.target.files?.[0]||null})}/></label>}<label>ملاحظات التحديث<textarea value={versionDraft.release_notes} onChange={e=>setVersionDraft({...versionDraft,release_notes:e.target.value})}/></label><button className="primary" disabled={devBusy}>{trustedDeveloper(developer)?'حفظ ونشر الإصدار':'إرسال الإصدار للمراجعة'}</button></form>}
        </>}
      </>}
      {app.app_download_sources?.length>0&&<details className="developer-release-list"><summary>الإصدارات ومصادر التنزيل ({app.app_download_sources.length})</summary>{app.app_download_sources.map(r=><div key={r.id}>{platformNames[r.platform]} · {r.version_name||'بدون رقم إصدار'} · {developerStatus[r.status]||r.status}{trustedDeveloper(developer)&&r.status==='pending'&&r.source_type==='hosted_file'&&r.created_by===session.user.id&&['pending','published'].includes(app.status)&&<button type="button" className="secondary" disabled={devBusy} onClick={()=>retryTrustedApk(r)}>إعادة محاولة النشر</button>}</div>)}</details>}
      </section>)}{!dashboardApps(myApps,devQuery,devStatus).length&&<div className="empty">لا توجد تطبيقات مطابقة.</div>}</>}
      {devTab==='requests'&&<section className="panel admin-panel"><h2>حالة الطلبات</h2>{requestRows(myRequests.changes,myRequests.transfers,[...apps,...myApps]).map(r=><div className="review-row" key={r.id}><div><strong>{r.name}</strong><small>{r.kind} · {new Date(r.created_at).toLocaleDateString('ar')}</small>{r.admin_note&&<p>{r.admin_note}</p>}</div><span className="developer-status">{developerStatus[r.status]||r.status}</span></div>)}{!myRequests.changes.length&&!myRequests.transfers.length&&<p>لم ترسل طلبات بعد.</p>}</section>}
      {devTab==='transfer'&&<section className="panel admin-panel"><b>تطبيقات أضافتها الإدارة ويمكنك طلب نقلها إلى حسابك</b>{dashboardApps(apps.filter(a=>a.listing_source==='admin'&&!a.developer_id),devQuery).map(app=><div className="review-row" key={app.id}><div><strong>{app.name}</strong><small>الناشر الحالي: متجر تطبيقات سوريا</small></div><button className="secondary" disabled={devBusy||myRequests.transfers.some(r=>r.app_id===app.id&&r.status==='pending')} onClick={()=>requestTransfer(app)}>{myRequests.transfers.some(r=>r.app_id===app.id&&r.status==='pending')?'قيد المراجعة':'طلب نقل التطبيق'}</button></div>)}{!dashboardApps(apps.filter(a=>a.listing_source==='admin'&&!a.developer_id),devQuery).length&&<p>لا توجد تطبيقات إدارية مطابقة.</p>}</section>}</>}
     </>}</>}</main>}

    {route==='staff'&&(!authReady?<main className="inner"><p className="panel">جارٍ التحقق من الصلاحيات...</p></main>:session&&staffAccess.length>0?<StaffWorkspace key={session.user.id} userId={session.user.id} client={supabase}/>:<main className="inner"><p className="panel">لا توجد صلاحيات موظف لهذا الحساب.</p></main>)}
    {route==='admin'&&<main className="inner admin-workspace" data-admin-tab={adminTab}>{!authReady?<div className="panel">جارٍ التحقق من جلسة الدخول...</div>:!session?<section className="panel access-panel"><div className="page-title"><small>منطقة محمية</small><h1>تسجيل الدخول مطلوب</h1><p>يجب تسجيل الدخول بحساب الإدارة للوصول إلى لوحة التحكم.</p></div><button className="primary" onClick={()=>{setAuthMode('login');setLoginOpen(true)}}>تسجيل الدخول</button><a className="back" href="#/">العودة إلى المتجر</a></section>:!isAdmin?<section className="panel access-panel"><h1>لا تملك صلاحية الوصول</h1><p>هذا القسم متاح لحسابات الإدارة فقط.</p><a className="back" href="#/">العودة إلى المتجر</a></section>:<><div className="page-title"><small>إدارة المتجر</small><h1>لوحة الإدارة</h1><p>إدارة التطبيقات والمطورين والمراجعات والترويج.</p></div>
      <div className="dashboard-actions"><a className="primary" href="#/submit">+ إضافة تطبيق إدارياً</a><button className="secondary" onClick={()=>{refreshCatalog();refreshAdmin()}}>تحديث البيانات ↻</button></div>
      {adminLoadError&&<p className="message admin-load-warning">تعذر تحميل بعض أقسام الإدارة: {adminLoadError}</p>}
      <AdminNavigation tab={adminTab} onChange={tab=>{setAdminTab(tab);window.scrollTo({top:0,behavior:'auto'})}} busy={adminBulkBusy||adminSaving} dirty={adminDirty} requests={adminData.apps.length+adminData.developers.length+adminData.sources.length+adminData.versions.length+adminData.changes.length+adminData.transfers.length} reports={adminData.reports.length}/>
      <h2 className="admin-current-title">{adminTabLabel(adminTab)}</h2>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="backup">{adminTab==='backup'&&<AdminCatalogBackup key={session.user.id} client={supabase} onImported={refreshAdmin}/>}</section>
      <div className="admin-overview-grid admin-tab-panel" data-admin-section="overview"><button type="button" onClick={()=>{setAdminAppStatus('all');setAdminAppQuery('');setAdminTab('applications')}}><LayoutGrid size={21}/><small>كل التطبيقات</small><b>{adminData.allApps.length}</b></button>
        <button type="button" onClick={()=>{setAdminAppStatus("published");setAdminAppQuery("");setAdminTab("applications")}}><CheckCircle2 size={21}/><small>تطبيقات منشورة</small><b>{adminData.allApps.filter(a=>a.status==='published').length}</b></button>
        <button type="button" onClick={()=>setAdminTab("requests")}><ClipboardList size={21}/><small>طلبات بانتظار القرار</small><b>{adminData.apps.length+adminData.developers.length+adminData.sources.length+adminData.versions.length+adminData.changes.length+adminData.transfers.length}</b></button>
        <button type="button" onClick={()=>setAdminTab("reports")}><Flag size={21}/><small>بلاغات مفتوحة</small><b>{adminData.reports.length}</b></button>
        <button type="button" onClick={()=>setAdminTab("promotions")}><Megaphone size={21}/><small>عناصر الترويج</small><b>{promotions.length}</b></button>
        <button type="button" onClick={()=>setAdminTab("applications")}><Download size={21}/><small>عمليات تنزيل مسجلة</small><b>{downloadEvents.length}</b></button>
      </div>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="overview"><h2>مهام تحتاج إلى متابعة</h2><div className="admin-task-list">{adminTasks(adminData).filter(task=>task.count>0).map(task=><button type="button" className="secondary" key={task.label} onClick={()=>{if(task.status){setAdminAppStatus(task.status);setAdminAppQuery('')}setAdminTab(task.tab)}}><span>{task.label}</span><b>{task.count}</b></button>)}</div>{!adminTasks(adminData).some(task=>task.count>0)&&<p>{adminLoadError?'تعذر التأكد من المهام. حدّث البيانات.':'لا توجد مهام انتظار في البيانات المحمّلة.'}</p>}</section><div className="admin-quick-links admin-tab-panel" data-admin-section="overview"><button type="button" onClick={()=>setAdminTab('home')}>إدارة الرئيسية</button><button type="button" onClick={()=>setAdminTab('requests')}>مراجعة الطلبات</button><button type="button" onClick={()=>setAdminTab('reports')}>البلاغات</button><button type="button" onClick={()=>setAdminTab('applications')}>إدارة التطبيقات</button><button type="button" onClick={()=>setAdminTab('categories')}>التصنيفات</button></div>
      <div className="admin-notices-slot"><AdminNotices key={session.user.id} client={supabase} revision={adminData} onOpen={tab=>{setAdminTab(tab);refreshAdmin()}}/></div>
      <section className="panel admin-panel admin-tab-panel admin-recent-apps" data-admin-section="overview"><div className="admin-recent-heading"><h2>آخر التطبيقات</h2><button type="button" className="text-button" onClick={()=>{setAdminAppStatus('all');setAdminAppQuery('');setAdminTab('applications')}}>إدارة الكل ←</button></div>{adminData.allApps.slice(0,4).map(app=><div className="admin-recent-row" key={app.id}><AppIcon key={app.icon_url||app.id} name={app.name} url={app.icon_url}/><div><strong>{app.name}</strong><small>{appStatusLabels[app.status]||app.status}</small></div><button type="button" className="secondary" disabled={adminSaving||adminBulkBusy} onClick={()=>openAdminEdit(app)}>{app.status==='draft'?'استكمال':'تعديل'}</button></div>)}{!adminData.allApps.length&&<p>لا توجد تطبيقات محمّلة حاليًا.</p>}</section>
      <div className="admin-tab-panel" data-admin-section="overview"><ApkStorageUsage client={supabase} userId={session.user.id}/></div>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="staff">{adminTab==='staff'&&<StaffAccessEditor client={supabase} users={adminData.users}/>}</section><section className="panel admin-panel admin-tab-panel" data-admin-section="activity">{adminTab==='activity'&&<AdminActivity client={supabase} users={adminData.users} apps={adminData.allApps}/>}</section>
      <section id="admin-pending" className="panel admin-panel admin-tab-panel" data-admin-section="developers"><b>طلبات اعتماد المطورين ({adminData.developers.length})</b>{adminData.developers.map(d=><div className="review-row" key={d.id}><div><strong>{d.organization_name||d.full_name}</strong><small>{d.full_name} · {d.phone||'لا يوجد هاتف'} · واتساب {d.whatsapp||'—'}</small><small>{d.website_url||'لا يوجد موقع'}</small><p>{d.description}</p></div><div className="review-actions"><button className="approve" onClick={()=>moderateDeveloper(d.id,'approved')}>اعتماد</button><button className="reject" onClick={()=>moderateDeveloper(d.id,'rejected')}>رفض</button></div></div>)}{!adminData.developers.length&&<p>لا توجد طلبات اعتماد معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="developers"><b>إدارة حسابات المطورين ({adminData.allDevelopers.length})</b>{adminData.allDevelopers.map(d=><div className="review-row" key={d.id}><div><strong>{d.organization_name||d.full_name||'مطور'}</strong><small>{d.full_name||'—'} · {d.phone||'لا يوجد هاتف'} · {d.whatsapp||'لا يوجد واتساب'}</small><small>{d.website_url||'لا يوجد موقع'} · الحالة: {({pending:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض',suspended:'موقوف'})[d.status]||d.status}</small><p>{d.description}</p></div><div className="review-actions">{d.status!=='approved'&&<button className="approve" onClick={()=>moderateDeveloper(d.id,'approved')}>اعتماد / إعادة تفعيل</button>}{d.status==='approved'&&<DeveloperTrustEditor key={d.id} client={supabase} developer={d} onChanged={async()=>{await refreshAdmin();await refreshCatalog()}}/>}{d.status==='approved'&&<button className="reject" onClick={()=>moderateDeveloper(d.id,'suspended')}>إيقاف الحساب</button>}{d.status==='pending'&&<button className="secondary" onClick={()=>moderateDeveloper(d.id,'rejected')}>رفض</button>}</div></div>)}{!adminData.allDevelopers.length&&<p>لا توجد حسابات مطورين مسجلة حتى الآن.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>تطبيقات بانتظار المراجعة ({adminData.apps.length})</b>{adminData.apps.map(a=><div className="review-row" key={a.id}><div><strong>{a.name}</strong><small>{a.listing_source==='admin'?'إضافة إدارية':publicName(a.developer)}</small><p>{a.tagline}</p></div><div className="review-actions"><button className="approve" onClick={()=>approveApp(a.id)}>قبول ونشر</button><button className="reject" onClick={()=>rejectApp(a.id)}>رفض</button></div></div>)}{!adminData.apps.length&&<p>لا توجد تطبيقات معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>إصدارات التطبيقات المرفوعة ({adminData.versions.length})</b>{adminData.versions.map(v=><div className="review-row" key={v.id}><div><strong>{v.app?.name||'تطبيق'}</strong><small>الإصدار {v.version_name} · {v.source_type==='hosted_apk'?'ملف مستضاف':v.source_type==='external_apk'?'رابط APK خارجي':'رابط رسمي'}</small><p>{v.release_notes||'لا توجد ملاحظات إصدار.'}</p></div><div className="review-actions">{v.source_type==='hosted_apk'?<small>الملفات القديمة تحتاج إعادة إرسالها عبر مصادر التنزيل.</small>:<button className="approve" onClick={()=>moderateVersion(v.id,'published')}>اعتماد الإصدار</button>}<button className="reject" onClick={()=>moderateVersion(v.id,'rejected')}>رفض</button></div></div>)}{!adminData.versions.length&&<p>لا توجد إصدارات معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>مصادر تنزيل وإصدارات جديدة ({adminData.sources.length})</b>{adminData.sources.map(s=><div className="review-row" key={s.id}><div><strong>{s.app?.name||'تطبيق'}</strong><small>{platformNames[s.platform]} · {s.version_name||'إصدار جديد'} · {s.source_type==='hosted_file'?'ملف مرفوع':'رابط خارجي'}</small></div><div className="review-actions"><button className="approve" onClick={()=>moderateSource(s.id,'published')}>اعتماد ونشر دون فحص</button><button className="reject" onClick={()=>moderateSource(s.id,'rejected')}>رفض</button></div></div>)}{!adminData.sources.length&&<p>لا توجد مصادر تنزيل معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>طلبات تعديل التطبيقات ({adminData.changes.length})</b>{adminData.changes.map(item=><div className="review-row" key={item.id}><div><strong>{item.app?.name}</strong><small>المطور: {publicName(item.developer)}</small><p>{item.payload?.tagline}</p></div><div className="review-actions"><button className="approve" onClick={()=>moderateChange(item,'approved')}>اعتماد</button><button className="reject" onClick={()=>moderateChange(item,'rejected')}>رفض</button></div></div>)}{!adminData.changes.length&&<p>لا توجد تعديلات معلقة.</p>}</section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="requests"><b>طلبات نقل التطبيقات إلى المطورين ({adminData.transfers.length})</b>{adminData.transfers.map(item=><div className="review-row" key={item.id}><div><strong>{item.app?.name}</strong><small>طالب النقل: {publicName(item.developer)}</small><p>{item.message}</p></div><div className="review-actions"><button className="approve" onClick={()=>moderateTransfer(item,'approved')}>موافقة ونقل</button><button className="reject" onClick={()=>moderateTransfer(item,'rejected')}>رفض</button></div></div>)}{!adminData.transfers.length&&<p>لا توجد طلبات نقل معلقة.</p>}</section>
      <section id="admin-home" className="panel admin-panel admin-tab-panel" data-admin-section="home"><HomeSettingsEditor settings={homeSettings} available={homeSettingsAvailable} apps={apps} categories={categoriesView} rankings={{trending:trendingApps,promoted:promotedApps,popular:popularApps,newest:newApps}} onSave={saveHomeSettings}/></section>
      <section id="admin-promotions" className="panel admin-panel admin-tab-panel" data-admin-section="promotions"><b>ترويج التطبيقات</b><div className="form-row"><label>التطبيق<select value={promoAppId} onChange={e=>setPromoAppId(e.target.value)}><option value="">اختر تطبيقاً</option>{apps.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label>القسم<select value={promoPlacement} onChange={e=>setPromoPlacement(e.target.value)}><option value="trending">اختيارات المتجر / البطاقة المميزة</option><option value="promoted">تطبيقات تستحق التجربة</option></select></label><label>الترتيب (الأصغر أولاً)<input min="0" max="9999" type="number" step="1" value={promoOrder} onChange={e=>setPromoOrder(e.target.value)}/></label></div><button className="primary" onClick={setPromotion}>حفظ الاختيار</button>{promotions.map(p=><div className="review-row" key={p.id}><div><strong>{apps.find(a=>a.id===p.app_id)?.name||'تطبيق'}</strong><small>{(p.placement==='trending'?'اختيار المتجر':'ترشيح الإدارة')+' · ترتيب '+p.sort_order}</small></div><button className="reject" onClick={()=>removePromotion(p.id)}>إزالة</button></div>)}</section>
      <section id="admin-reports" className="panel admin-panel admin-tab-panel" data-admin-section="reports"><b>البلاغات ({adminData.reports.length})</b>{adminData.reports.map(r=><div className="review-row" key={r.id}><div><strong>{r.app?.name||'تطبيق'}</strong><small>{reportReasons[r.reason]||r.reason} · {r.details||'دون تفاصيل'}</small></div><div className="review-actions">{r.status==='open'&&<button className="secondary" onClick={()=>updateReport(r.id,'reviewing')}>قيد المعالجة</button>}<button className="approve" onClick={()=>updateReport(r.id,'resolved')}>تم الحل</button><button className="reject" onClick={()=>updateReport(r.id,'dismissed')}>إغلاق</button></div></div>)}{!adminData.reports.length&&<p>لا توجد بلاغات مفتوحة.</p>}</section>
      <section id="admin-categories" className="panel admin-panel admin-tab-panel" data-admin-section="categories"><b>إدارة التصنيفات</b><form className="form form-row" onSubmit={createCategory}><label>اسم التصنيف<input required value={categoryForm.name_ar} onChange={e=>setCategoryForm({...categoryForm,name_ar:e.target.value})}/></label><label>الأيقونة<input value={categoryForm.icon} onChange={e=>setCategoryForm({...categoryForm,icon:e.target.value})}/></label><label>التصنيف الرئيسي<select disabled={!adminData.categories.some(c=>Object.hasOwn(c,'parent_id'))} value={categoryForm.parent_id} onChange={e=>setCategoryForm({...categoryForm,parent_id:e.target.value})}><option value="">تصنيف رئيسي مستقل</option>{rootCategories(adminData.categories).filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name_ar}</option>)}</select></label><button className="primary">إضافة تصنيف</button></form><div className="category-admin-list">{adminData.categories.map(c=><div className="category-admin-row" key={c.id}><span>{c.icon} {categoryLabel(c,adminData.categories)} {!c.is_active&&<small> (مخفي)</small>}</span><div>{Object.hasOwn(c,'parent_id')&&!childCategories(adminData.categories,c.id).length&&<label className="category-parent-control">التصنيف الرئيسي<select value={c.parent_id||''} onChange={e=>changeCategoryParent(c,e.target.value)}><option value="">مستقل</option>{rootCategories(adminData.categories).filter(p=>p.id!==c.id&&(!c.is_active||p.is_active)).map(p=><option key={p.id} value={p.id}>{p.name_ar}</option>)}</select></label>}<button type="button" className="secondary" onClick={()=>editCategory(c)}>تعديل</button><button type="button" className={c.is_active?'reject':'approve'} onClick={()=>toggleCategoryActive(c)}>{c.is_active?'إخفاء':'تفعيل'}</button></div></div>)}</div></section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="users"><b>حسابات المستخدمين ({adminData.users.length})</b><div className="admin-app-tools"><input aria-label="بحث في المستخدمين" placeholder="ابحث بالاسم أو معرّف الحساب..." value={adminUserQuery} onChange={e=>setAdminUserQuery(e.target.value)}/></div>{adminData.users.filter(u=>normalize(u.full_name||'').includes(normalize(adminUserQuery))||u.id.toLowerCase().includes(normalize(adminUserQuery))).map(u=><div className="review-row" key={u.id}><div><strong>{u.full_name||'مستخدم بلا اسم'}</strong><small>نوع الحساب: {u.role==='admin'?'مدير':'مستخدم'} · تاريخ التسجيل: {new Date(u.created_at).toLocaleDateString('ar')}</small><small dir="ltr">{u.id}</small></div><span>عرض فقط</span></div>)}{!adminData.users.length&&<p>لا توجد حسابات ظاهرة أو لا تسمح صلاحيات قاعدة البيانات بعرضها.</p>}<p className="notice">إدارة الحظر وتعطيل تسجيل الدخول غير متاحة حالياً من الواجهة؛ لن أضع زر تعطيل لا ينفّذ إجراءً آمناً في قاعدة البيانات.</p></section>
      <section className="panel admin-panel admin-tab-panel" data-admin-section="tags"><b>إدارة الوسوم ({adminData.tags.length})</b><p>الوسوم تصف التطبيق بصفات تتجاوز التصنيف، مثل: حكومي، رسمي، دفع إلكتروني، بدون إنترنت.</p><form className="form form-row" onSubmit={createTag}><label>اسم الوسم<input required value={tagForm.name} onChange={e=>setTagForm({...tagForm,name:e.target.value})}/></label><label>المعرّف (اختياري)<input dir="ltr" value={tagForm.slug} onChange={e=>setTagForm({...tagForm,slug:e.target.value})} placeholder="official"/></label><button className="primary">إضافة وسم</button></form><div className="category-admin-list">{adminData.tags.map(tag=><div className="category-admin-row" key={tag.id}><span>{tag.name} <small dir="ltr">/{tag.slug}/</small> {!tag.is_active&&<small>(مخفي)</small>}</span><div><button type="button" className="secondary" onClick={()=>editTag(tag)}>تعديل</button><button type="button" className={tag.is_active?'reject':'approve'} onClick={()=>toggleTagActive(tag)}>{tag.is_active?'إخفاء':'تفعيل'}</button></div></div>)}</div>{!adminData.tags.length&&<p>لا توجد وسوم بعد. أضف الوسم الأول من النموذج أعلاه.</p>}</section>
      <section id="admin-applications" className={'panel admin-panel admin-tab-panel'+(adminEdit||adminSourceTarget?' editor-focused':'')} data-admin-section="applications">{adminSourceTarget&&<><div className="review-row"><strong>مصادر: {adminData.allApps.find(a=>a.id===(adminSourceTarget||adminEdit?.id))?.name||"التطبيق"}</strong>{adminSourceTarget&&<button type="button" className="secondary" onClick={()=>setAdminSourceTarget(null)}>إغلاق</button>}</div><AdminDownloadSources key={session.user.id+":"+(adminSourceTarget||adminEdit?.id)} client={supabase} appId={adminSourceTarget||adminEdit?.id} appStatus={adminData.allApps.find(a=>a.id===(adminSourceTarget||adminEdit?.id))?.status||"unavailable"} userId={session.user.id} onReview={moderateSource} onChanged={()=>{refreshAdmin();refreshCatalog()}}/></>}{adminEdit&&<form id="admin-app-editor" key={adminEdit.id} className="form inline-form editor-form app-editor" onSubmit={saveAdminEdit} onInvalidCapture={e=>{const section=e.target.closest('details');if(section)section.open=true}}>
      <div className="app-editor-heading"><div><h2>تعديل {adminEdit.name||'التطبيق'}</h2><small>{adminDirty?'تعديلات غير محفوظة':'بيانات محفوظة'}</small></div><div className="editor-heading-actions"><button type="button" className="secondary" disabled={adminSaving||mediaImporting} onClick={()=>{if(!canDiscardAdminDraft())return;const id=adminEdit.id;adminOpenGeneration.current++;mediaRequest.current++;setMediaImportStatus('');setAdminEdit(null);setAdminSourceTarget(id);window.scrollTo({top:0,behavior:'auto'})}}>مصادر التنزيل</button><button type="button" className="secondary" disabled={adminSaving} onClick={cancelAdminEdit}>إغلاق</button></div></div>
      <fieldset disabled={adminSaving} className="app-editor-fields">
      <AdminEditorSection title="الاستيراد من المتاجر" description="التحقق من البيانات والصور من رابط المتجر"><label>رابط صفحة التطبيق في Google Play أو App Store<input type="url" dir="ltr" placeholder="https://play.google.com/store/apps/details?id=..." value={mediaImportUrl} disabled={mediaImporting} onChange={e=>{setMediaImportUrl(e.target.value);setMediaImportStatus('');setStoreCandidate(null);setSelectedStoreFields([])}}/></label>{Object.entries(adminEdit.platforms||{}).filter(([,p])=>supportedStoreUrl(p.store_url)).length>0&&<div className="media-store-links">{Object.entries(adminEdit.platforms||{}).filter(([,p])=>supportedStoreUrl(p.store_url)).map(([platform,p])=><button type="button" key={platform} className="secondary" disabled={mediaImporting} onClick={()=>{setMediaImportUrl(p.store_url);setMediaImportStatus('');setStoreCandidate(null);setSelectedStoreFields([])}}>استخدام رابط {platformNames[platform]}</button>)}</div>}<label className="media-replace"><input type="checkbox" checked={mediaReplace} disabled={mediaImporting} onChange={e=>{setMediaReplace(e.target.checked);setStoreCandidate(null);setSelectedStoreFields([])}}/> استبدال اللقطات الحالية (بدلاً من إضافة الجديدة إليها)</label><button type="button" className="secondary" disabled={mediaImporting||!mediaImportUrl.trim()} onClick={importStoreMedia}>{mediaImporting?"جارٍ جلب البيانات...":"التحقق من تحديثات المتجر"}</button><small>اختر البيانات المطلوبة قبل تطبيقها؛ لن تتغير البيانات المنشورة حتى تحفظ التعديلات.</small>{mediaImportStatus&&<p className="message" role="status">{mediaImportStatus}</p>}{storeCandidate?.appId===adminEdit.id&&<StoreUpdateReview draft={adminEdit} candidate={storeCandidate} selected={selectedStoreFields} setSelected={setSelectedStoreFields} onApply={chosen=>{setAdminEdit(old=>old?.id===storeCandidate.appId?applyStoreUpdate(old,storeCandidate,chosen,storeCandidate.replace):old);setStoreCandidate(null);setMediaImportStatus('طُبقت الحقول المختارة على المسودة. احفظ التعديلات لاعتمادها.')}}/>}</AdminEditorSection><AdminEditorSection title="المعلومات الأساسية" initiallyOpen><div className="editor-grid"><label>اسم التطبيق<input required value={adminEdit.name} onChange={e=>setAdminEdit({...adminEdit,name:e.target.value})}/></label><label>وصف مختصر<input value={adminEdit.tagline||''} onChange={e=>setAdminEdit({...adminEdit,tagline:e.target.value})}/></label></div><label>الوصف الكامل<textarea rows="5" value={adminEdit.description||''} onChange={e=>setAdminEdit({...adminEdit,description:e.target.value})}/></label><label>اسم المطور الحقيقي<input value={adminEdit.original_developer_name||''} onChange={e=>setAdminEdit({...adminEdit,original_developer_name:e.target.value})}/></label></AdminEditorSection><AdminEditorSection title="الأيقونة ولقطات الشاشة"><ManualImageUploads draft={adminEdit} setDraft={setAdminEdit} busy={adminSaving}/><label>رابط أيقونة التطبيق<input type="url" dir="ltr" placeholder="https://..." value={adminEdit.icon_url||''} onChange={e=>setAdminEdit({...adminEdit,icon_url:e.target.value})}/></label>{adminEdit.icon_url&&<div className="editor-preview"><AdminMediaImage client={supabase} url={adminEdit.icon_url} alt="معاينة الأيقونة"/><small>معاينة الأيقونة</small></div>}<label>روابط صور/لقطات الشاشة (رابط واحد في كل سطر)<textarea rows="4" dir="ltr" placeholder="https://image-1.jpg&#10;https://image-2.jpg" value={adminEdit.screenshots_text||''} onChange={e=>setAdminEdit({...adminEdit,screenshots_text:e.target.value})}/></label>{(adminEdit.screenshots_text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).length>0&&<div className="screenshot-editor-preview">{(adminEdit.screenshots_text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((url,i)=><AdminMediaImage key={i} client={supabase} url={url} alt={'معاينة الصورة '+(i+1)}/>)}</div>}</AdminEditorSection><AdminEditorSection title="التصنيفات والوسوم"><div className="category-multi"><b>تصنيفات التطبيق</b><small>اختر كل التصنيفات المناسبة.</small><div>{adminData.categories.map(c=><label key={c.id}><input type="checkbox" checked={(adminEdit.category_ids||[]).includes(c.id)} onChange={e=>setAdminEdit({...adminEdit,category_ids:e.target.checked?[...(adminEdit.category_ids||[]),c.id]:(adminEdit.category_ids||[]).filter(id=>id!==c.id)})}/><span>{c.icon} {categoryLabel(c,adminData.categories)}{!c.is_active?' (مخفي)':''}</span></label>)}</div></div><div className="category-multi"><b>وسوم التطبيق</b><small>يمكن اختيار أكثر من وسم، وهي مستقلة عن التصنيفات.</small><div>{adminData.tags.map(tag=><label key={tag.id}><input type="checkbox" checked={(adminEdit.tag_ids||[]).includes(tag.id)} onChange={e=>setAdminEdit({...adminEdit,tag_ids:e.target.checked?[...(adminEdit.tag_ids||[]),tag.id]:(adminEdit.tag_ids||[]).filter(id=>id!==tag.id)})}/><span>{tag.name}{!tag.is_active?" (مخفي)":""}</span></label>)}</div>{!adminData.tags.length&&<small>أضف وسوماً من تبويب الوسوم أولاً.</small>}</div></AdminEditorSection><AdminEditorSection title="المنصات والروابط"><div className="platform-editor"><b>المنصات وروابطها</b>{Object.keys(platformNames).map(platform=><div key={platform}><label className="platform-check"><input type="checkbox" checked={adminEdit.platforms[platform].enabled} onChange={e=>setAdminEdit({...adminEdit,platforms:{...adminEdit.platforms,[platform]:{...adminEdit.platforms[platform],enabled:e.target.checked}}})}/><span>{platformNames[platform]}</span></label>{adminEdit.platforms[platform].enabled&&<input dir="ltr" type="url" placeholder={platform==='android'?'رابط Google Play':platform==='ios'?'رابط App Store':'رابط الموقع'} value={platform==='web'?adminEdit.platforms[platform].website_url:adminEdit.platforms[platform].store_url} onChange={e=>setAdminEdit({...adminEdit,platforms:{...adminEdit.platforms,[platform]:{...adminEdit.platforms[platform],[platform==='web'?'website_url':'store_url']:e.target.value}}})}/>}</div>)}</div><div className="editor-grid"><label>الموقع الرسمي<input type="url" dir="ltr" value={adminEdit.website_url||''} onChange={e=>setAdminEdit({...adminEdit,website_url:e.target.value})}/></label><label>سياسة الخصوصية<input type="url" dir="ltr" value={adminEdit.privacy_policy_url||''} onChange={e=>setAdminEdit({...adminEdit,privacy_policy_url:e.target.value})}/></label></div></AdminEditorSection>
      </fieldset>
      {Object.hasOwn(adminEdit,'related_app_ids')&&<AdminEditorSection title="التطبيقات المشابهة"><RelatedAppsEditor apps={adminData.allApps} appId={adminEdit.id} selected={adminEdit.related_app_ids} onChange={related_app_ids=>setAdminEdit(old=>({...old,related_app_ids}))}/></AdminEditorSection>}
      <AdminDraftPreview draft={adminEdit} platformNames={platformNames}/>
      {message&&<p role="status" className="message">{message}</p>}
      <div className="app-editor-save"><span>{adminDirty?'لم تُحفظ التعديلات':'لا توجد تعديلات'}</span><button type="button" className="secondary" disabled={adminSaving} onClick={cancelAdminEdit}>إلغاء</button><button className="primary" disabled={adminSaving||mediaImporting||!adminDirty}>{adminSaving?'جارٍ الحفظ...':'حفظ جميع التعديلات'}</button></div></form>}<AdminAppsManager key={session.user.id} client={supabase} apps={adminData.allApps} categories={adminData.categories} query={adminAppQuery} setQuery={setAdminAppQuery} status={adminAppStatus} setStatus={setAdminAppStatus} downloads={downloadEvents} onEdit={openAdminEdit} onSources={a=>{setAdminEdit(null);setAdminSourceTarget(a.id);document.getElementById('admin-applications')?.scrollIntoView({block:'start',behavior:'smooth'})}} onFeatured={toggleFeatured} onRestore={restoreApp} onArchive={archiveApp} editorOpen={Boolean(adminEdit||adminSourceTarget)} busy={adminBulkBusy||adminSaving} onBusy={setAdminBulkBusy} onChanged={async()=>{await Promise.all([refreshAdmin(),refreshCatalog()])}}/></section>
      {message&&<p className="message">{message}</p>}
    </>}</main>}

    {route==='reset-password'&&<main className="inner narrow">
      {!recoveryMode?<section className="panel access-panel"><div className="page-title"><small>أمان الحساب</small><h1>استعادة كلمة المرور</h1><p>لا توجد جلسة استعادة صالحة في هذه الصفحة. اطلب رابطاً جديداً للمتابعة.</p></div><button className="primary" onClick={()=>{setAuthMode('reset');setLoginOpen(true)}}>طلب رابط استعادة جديد</button><a className="back" href="#/">العودة إلى المتجر</a>{message&&<p className="message">{message}</p>}</section>:<><div className="page-title"><small>أمان الحساب</small><h1>تعيين كلمة مرور جديدة</h1><p>أدخل كلمة مرور جديدة لحسابك، ثم احفظ التغيير.</p></div><form className="panel form" onSubmit={updatePassword}>
        <label>كلمة المرور الجديدة<input type="password" minLength="8" required autoComplete="new-password" placeholder="8 أحرف على الأقل" value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)}/></label>
        <button className="primary" disabled={recoveryBusy}>{recoveryBusy?"جارٍ حفظ كلمة المرور...":"حفظ كلمة المرور"}</button>
        {message&&<p className="message">{message}</p>}
      </form></>}
    </main>}
    {!isBrowse&&!['home','categories','privacy','usage','publishing','report','publisher','developer','submit','dashboard','account','favorites','updates','admin','staff','reset-password'].includes(route)&&!route.startsWith('app/')&&!route.startsWith('category/')&&!route.startsWith('developer-profile/')&&<main className="inner"><div className="empty"><b>الصفحة غير موجودة</b><a className="secondary" href="#/">العودة للرئيسية</a></div></main>}
    <footer><InstallControl/><b>متجر تطبيقات سوريا</b><span>منصة مستقلة لاكتشاف التطبيقات والخدمات الرقمية السورية.</span><span><a href="#/privacy">الخصوصية</a> · <a href="#/usage">شروط الاستخدام</a> · <a href="#/publishing">سياسة النشر</a> · <a href="#/report">الإبلاغ عن محتوى</a></span><small>© {new Date().getFullYear()} جميع الحقوق محفوظة</small></footer>

    <nav className="mobile-store-nav" aria-label="التنقل الرئيسي">
      <a className={route==='home'?'active':''} aria-current={route==='home'?'page':undefined} href="#/"><House size={23}/><small>الرئيسية</small></a>
      <a className={route==='categories'||route.startsWith('category/')?'active':''} aria-current={route==='categories'||route.startsWith('category/')?'page':undefined} href="#/categories"><LayoutGrid size={23}/><small>التصنيفات</small></a>
      <a className={isBrowse||route.startsWith('app/')?'active':''} aria-current={isBrowse?'page':undefined} href="#/browse"><Search size={23}/><small>بحث</small></a>
      <a className={route==='favorites'?'active':''} aria-current={route==='favorites'?'page':undefined} href="#/favorites"><Heart size={23}/><small>المفضلة</small></a>
      <a className={['account','admin','dashboard','updates'].includes(route)?'active':''} aria-current={route==='account'?'page':undefined} href="#/account"><span className="nav-account-icon"><UserRound size={23}/>{updates.unread>0&&<i className="nav-update-dot" aria-label={updates.unread+' تحديث جديد'}/>}</span><small>حسابي</small></a>
    </nav>

    {loginOpen&&<div className="overlay" onClick={()=>setLoginOpen(false)}><div className="login-panel" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setLoginOpen(false)}>×</button>
      {previewMode?<><b>معاينة دون تسجيل حقيقي</b><p>لا تدخل بيانات حسابك. يمكنك تجربة لوحة المدير من الزر التالي.</p><button className="primary" type="button" onClick={()=>{setLoginOpen(false);setDemoRole('admin');location.hash='/admin'}}>فتح المدير التجريبي</button></>:authMode==='recovery'?<><b>تعيين كلمة مرور جديدة</b><p>أدخل كلمة المرور الجديدة لحسابك.</p><form onSubmit={updatePassword}><input type="password" minLength="8" required placeholder="كلمة المرور الجديدة" value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)}/><button className="primary" disabled={recoveryBusy}>{recoveryBusy?"جارٍ الحفظ...":"حفظ كلمة المرور"}</button></form></>:
      authMode==='reset'?<><b>استعادة كلمة المرور</b><p>سنرسل رابط استعادة إلى بريدك الإلكتروني.</p><form onSubmit={sendRecovery}><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><button className="primary" disabled={recoveryBusy}>{recoveryBusy?"جارٍ الإرسال...":"إرسال رابط الاستعادة"}</button></form><button className="text-button" onClick={()=>setAuthMode('login')}>العودة لتسجيل الدخول</button></>:
      authMode==='signup'?<><b>إنشاء حساب جديد</b><p>استخدم بريدك الإلكتروني وكلمة مرور آمنة.</p><form onSubmit={signUp}><input required placeholder="الاسم الكامل" value={fullName} onChange={e=>setFullName(e.target.value)}/><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" minLength="8" required placeholder="كلمة المرور (8 أحرف على الأقل)" value={password} onChange={e=>setPassword(e.target.value)}/><button className="primary" disabled={authBusy}>{authBusy?"جارٍ إنشاء الحساب...":"إنشاء الحساب"}</button></form><button className="text-button" onClick={()=>setAuthMode('login')}>لدي حساب بالفعل</button></>:
      <><b>تسجيل الدخول</b><p>أدخل بريدك الإلكتروني وكلمة المرور.</p><form onSubmit={signIn}><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" required placeholder="كلمة المرور" value={password} onChange={e=>setPassword(e.target.value)}/><button className="primary" disabled={authBusy}>{authBusy?"جارٍ تسجيل الدخول...":"تسجيل الدخول"}</button></form><div className="auth-links"><button className="text-button" onClick={()=>setAuthMode('reset')}>نسيت كلمة المرور؟</button><button className="text-button" onClick={()=>setAuthMode('signup')}>إنشاء حساب</button></div></>}
      {message&&<p className="message">{message}</p>}
    </div></div>}
    {!isSupabaseConfigured&&<div className="dev-note">نسخة تطوير أولية — بانتظار إعداد Supabase</div>}
  </div></QuickPreviewProvider>
}
