import {useMemo,useState} from 'react'
import {Heart,Search,X,Bell} from 'lucide-react'
import {AppCard} from '../components/AppCards.jsx'
import {favoriteCatalog} from '../features/favorites.js'
import {filterCatalogApps} from '../features/catalog.js'

export function FavoritesPage({authReady,session,favorites,apps,catalogLoading,catalogError,onRetryCatalog,onLogin,device}){
  const [query,setQuery]=useState('')
  const [platform,setPlatform]=useState('all')
  const {items,unavailable}=useMemo(()=>favoriteCatalog(favorites.ids,apps),[favorites.ids,apps])
  const results=useMemo(()=>filterCatalogApps(items,{query,platform,device}),[items,query,platform,device])
  return <main className="inner favorites-page">
    <div className="dashboard-actions"><a className="back" href="#/account">← حسابي</a><a className="secondary" href="#/updates"><Bell size={17}/> التحديثات</a></div>
    <header className="favorites-heading"><span><Heart size={27}/></span><div><h1>المفضلة</h1><p>تطبيقاتك وخدماتك المحفوظة في مكان واحد.</p></div></header>
    {!authReady?<div className="panel" role="status">جارٍ التحقق من الحساب...</div>:!session?<section className="panel account-guest"><Heart size={34}/><h2>احتفظ بتطبيقاتك المفضلة</h2><p>سجّل الدخول لمزامنة قائمتك بين الأجهزة.</p><button className="primary" onClick={onLogin}>تسجيل الدخول</button></section>:favorites.status==='loading'||catalogLoading?<div className="panel" role="status">جارٍ تحميل المفضلة...</div>:favorites.status==='error'?<div className="empty" role="alert">{favorites.error}<button className="secondary" onClick={favorites.reload}>إعادة المحاولة</button></div>:<>
      {catalogError&&<div className="catalog-status" role="alert">تعذر تحميل بعض التطبيقات. <button className="secondary" onClick={onRetryCatalog}>إعادة المحاولة</button></div>}
      {favorites.mutationError&&<p className="notice" role="alert">{favorites.mutationError}</p>}
      {!catalogError&&unavailable>0&&<p className="notice">{unavailable} من العناصر المحفوظة غير متاحة في الدليل حالياً.</p>}
      {items.length>0&&<><div className="favorites-filters"><label className="catalog-search"><Search size={20}/><input type="search" aria-label="بحث في المفضلة" placeholder="ابحث في المفضلة..." value={query} onChange={e=>setQuery(e.target.value)}/></label><label>المنصة<select value={platform} onChange={e=>setPlatform(e.target.value)}><option value="all">جميع المنصات</option><option value="android">Android</option><option value="ios">iPhone وiPad</option><option value="web">مواقع الويب</option></select></label></div><p role="status" className="favorites-count">{results.length} عنصر</p><div className="favorites-list">{results.map(app=><div className="favorite-row" key={app.id}><AppCard app={app} preference="all" device={device}/><button type="button" className="favorite-remove" aria-label={'إزالة '+app.name+' من المفضلة'} title="إزالة من المفضلة" disabled={favorites.pending.includes(app.id)} onClick={()=>favorites.toggle(app.id)}><X size={19}/></button></div>)}</div>{!results.length&&<div className="empty">لا توجد نتائج مطابقة. <button className="secondary" onClick={()=>{setQuery('');setPlatform('all')}}>إعادة ضبط البحث</button></div>}</>}
      {!items.length&&!catalogError&&<section className="panel account-guest"><Heart size={33}/><h2>{favorites.ids.length?'العناصر المحفوظة غير متاحة حالياً':'قائمتك فارغة'}</h2><p>تصفح المتجر وأضف التطبيقات التي تهمك إلى المفضلة.</p><a className="primary" href="#/browse">استكشف التطبيقات</a></section>}
    </>}
  </main>
}
