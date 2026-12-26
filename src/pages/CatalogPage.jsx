import {AppSearch} from '../components/AppSearch.jsx'
import {categoryLabel} from '../features/categoryHierarchy.js'
import {useEffect,useMemo,useState} from 'react'
import {SlidersHorizontal,Heart} from 'lucide-react'
import {AppCard} from '../components/AppCards.jsx'
import {filterCatalogApps,searchCatalog,browsePath,catalogSearchScope} from '../features/catalog.js'
import { PlatformPreferenceSelect } from '../components/PlatformPreference.jsx'

export function CatalogPage({title='جميع التطبيقات',description,titleExtra=null,scope='all',lockPlatform=false,initialQuery='',initialSort='relevance',apps,categories,developers=[],counts={},loading,error,onRetry,showDirectory=true,platform='auto',device='all',onPlatformChange,initialState,onStateChange,onGlobalSearch,favoriteState,signedIn,onToggleFavorite}) {
  const [query,setQuery]=useState(initialState?.query??initialQuery)
  const [category,setCategory]=useState(initialState?.category??'all')
  const [sort,setSort]=useState(initialState?.sort??initialSort)
  const [limit,setLimit]=useState(initialState?.limit??24)
  const scopeInfo=useMemo(()=>catalogSearchScope(scope,apps,categories),[scope,apps,categories])
  const scoped=!!scopeInfo.label
  const effectiveCategory=scopeInfo.showCategory&&scopeInfo.categories.some(c=>c.slug===category)?category:'all'
  const effectivePlatform=lockPlatform?'web':platform
  const results=useMemo(()=>filterCatalogApps(apps,{query,category:effectiveCategory,platform:effectivePlatform,device,sort,counts,categories}),[apps,query,effectiveCategory,effectivePlatform,device,sort,counts,categories])
  const suggestionApps=useMemo(()=>filterCatalogApps(apps,{category:effectiveCategory,platform:effectivePlatform,device,categories}),[apps,effectiveCategory,effectivePlatform,device,categories])
  useEffect(()=>{onStateChange?.({query,category,sort,limit})},[query,category,sort,limit,onStateChange])
  const directory=showDirectory&&scopeInfo.showDirectory&&query.trim().length>=2?searchCatalog(query,apps,categories,developers,{includeApps:false}):[]
  const reset=()=>{setQuery('');setCategory('all');if(!lockPlatform)onPlatformChange('auto');setSort(initialSort);setLimit(24)}
  return <main className="inner catalog-page">
    <a className="back" href="#/">العودة للرئيسية</a>
    <div className="page-title"><h1>{title}</h1><p>{description||(scoped?'تصفح التطبيقات ضمن '+scopeInfo.label+'.':'ابحث عن التطبيقات والخدمات حسب المجال والمنصة.')}</p>{titleExtra}</div>
    <div className="catalog-controls">
      {scoped&&<div className="catalog-scope"><strong>البحث داخل {scopeInfo.label}</strong><a href={browsePath(query)} onClick={()=>onGlobalSearch?.(browsePath(query))}>البحث في كامل المتجر ←</a></div>}
      <AppSearch query={query} onChange={value=>{setQuery(value);setLimit(24)}} apps={suggestionApps} placeholder={scoped?'ابحث داخل '+scopeInfo.label+'…':'اسم التطبيق أو الخدمة...'} label={scoped?'بحث داخل '+scopeInfo.label:'بحث في جميع التطبيقات'}/>
      <div className={'catalog-filters'+(scoped?' scoped-filters':'')}>
        {scopeInfo.showCategory&&<label><span>التصنيف</span><select value={effectiveCategory} onChange={e=>{setCategory(e.target.value);setLimit(24)}}><option value="all">{scoped?'كل التصنيفات المتاحة':'كل التصنيفات'}</option>{scopeInfo.categories.map(c=><option key={c.slug} value={c.slug}>{categoryLabel(c,categories)}</option>)}</select></label>}
        {!lockPlatform&&scopeInfo.showPlatform&&<PlatformPreferenceSelect preference={effectivePlatform} device={device} onChange={value=>{onPlatformChange(value);setLimit(24)}} />}
        <label><span>الترتيب</span><select value={sort} onChange={e=>{setSort(e.target.value);setLimit(24)}}><option value="relevance">الأكثر صلة</option><option value="new">الأحدث</option><option value="name">حسب الاسم</option><option value="popular">نقرات التنزيل</option></select></label>
      </div>
    </div>
    {error&&<div className="catalog-status" role="alert">تعذر تحميل الدليل بالكامل. <button className="secondary" onClick={onRetry}>إعادة المحاولة</button></div>}
    {signedIn&&favoriteState?.status==='error'&&<p className="notice" role="alert">{favoriteState.error} <button className="secondary" onClick={favoriteState.reload}>إعادة المحاولة</button></p>}
    {signedIn&&favoriteState?.mutationError&&<p className="notice" role="alert">{favoriteState.mutationError}</p>}
    {directory.length>0&&<div className="directory-results"><h2>نتائج أخرى</h2>{directory.map(r=><a key={r.href} href={r.href}>{r.title} <small>{r.subtitle}</small> ←</a>)}</div>}
    <div className="catalog-result-head"><span role="status">{loading?'جارٍ تحميل النتائج...':results.length+' تطبيق'+(scoped?' ضمن '+scopeInfo.label:'')}</span><button className="text-button" onClick={reset}><SlidersHorizontal size={16}/> إعادة ضبط</button></div>
    {loading&&!apps.length?<div className="app-grid" aria-busy="true">{Array.from({length:6},(_,i)=><div className="catalog-skeleton" key={i}/>)}</div>:<>
      <div className="app-grid">{results.slice(0,limit).map(a=>onToggleFavorite?<div className="catalog-favorite-row" key={a.id}><AppCard app={a} preference={effectivePlatform} device={device}/><button type="button" className={'favorite-remove'+(favoriteState?.ids.includes(a.id)?' saved':'')} aria-pressed={!!favoriteState?.ids.includes(a.id)} aria-label={(favoriteState?.ids.includes(a.id)?'إزالة من المفضلة: ':'إضافة إلى المفضلة: ')+a.name} disabled={signedIn&&(favoriteState?.status!=='ready'||favoriteState.pending.includes(a.id))} onClick={()=>onToggleFavorite(a.id)}><Heart size={19} fill={favoriteState?.ids.includes(a.id)?'currentColor':'none'}/></button></div>:<AppCard key={a.id} app={a} preference={effectivePlatform} device={device}/>)}</div>
      {!results.length&&!loading&&!error&&<div className="empty"><b>لا توجد تطبيقات مطابقة</b><p>{scoped?'لا توجد نتائج ضمن '+scopeInfo.label+'.':'جرّب عبارة أخرى أو غيّر الفلاتر.'}</p>{scoped&&<a className="secondary" href={browsePath(query)} onClick={()=>onGlobalSearch?.(browsePath(query))}>البحث في كامل المتجر</a>}{!lockPlatform&&platform!=='all'&&<button className="secondary" onClick={()=>onPlatformChange('all')}>عرض جميع المنصات</button>}<button className="secondary" onClick={reset}>إعادة ضبط البحث</button></div>}
      {results.length>limit&&<button className="secondary load-more" onClick={()=>setLimit(n=>n+24)}>عرض المزيد ({results.length-limit})</button>}
    </>}
  </main>
}
