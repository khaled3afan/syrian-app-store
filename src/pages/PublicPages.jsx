import { AppIcon } from '../components/AppIcon.jsx'
import { ReportForm } from '../components/ReportForm.jsx'
import { AppCard, AppSection } from '../components/AppCards.jsx'
import { defaults, initials, platformNames, publicName, safeExternalUrl } from '../features/marketplaceHelpers.js'

export function HomePage({searchBox,categoriesView,loading,catalogError,homeSections,apps,onRetry}) {
  return <main>
      <section className="hero store-hero">
        <div className="hero-copy"><h1>اكتشف تطبيقك التالي.</h1><p>تطبيقات وخدمات سورية في مكان واحد، مع معلومات واضحة ومصادر تنزيل متعددة.</p>{searchBox}</div>
       </section>
      <div className="store-shortcuts"><a className="shortcut-all" href="#/browse">جميع التطبيقات ←</a><a href="#/categories">استكشاف التصنيفات</a><a href="#/browse/trending">اختيارات المتجر</a><a href="#/browse/popular">الأكثر نقرًا على التنزيل</a><a href="#/browse/new">أُضيفت حديثاً</a></div>
      <section className="section" id="categories"><div className="section-head"><div><small>تصفح حسب المجال</small><h2>التصنيفات</h2></div><a href="#/categories">كل التصنيفات ←</a></div><div className="categories">{categoriesView.map((c,i)=><a key={c.id||c.slug} className="category" href={'#/category/'+c.slug}><i>{c.icon||defaults[i]?.[2]||'◈'}</i><b>{c.name_ar}</b></a>)}</div></section>
      {loading?<div className="empty">جارٍ تحميل التطبيقات...</div>:<>{catalogError&&<div className="empty">تعذر تحميل بعض بيانات الدليل. <button className="secondary" onClick={onRetry}>إعادة المحاولة</button></div>}
        {homeSections.map((section,index)=>{const categoryIndex=categoriesView.findIndex(c=>c.slug===section.key);const layout=section.key==='trending'?'grid':section.key==='government'?'tile':section.key==='popular'||section.key==='new'?'shelf':section.key==='communication'?'list':(['compact','grid','shelf','list'][Math.max(0,categoryIndex)%4]);return <AppSection key={section.key} id={section.key} title={section.title} subtitle={section.subtitle} items={section.items} layout={layout} href={['trending','popular','new'].includes(section.key)?'#/browse/'+section.key:categoryIndex>=0?'#/category/'+section.key:'#/browse'}/>})}
        {!apps.length&&!catalogError&&<div className="empty">لم تتم إضافة تطبيقات بعد.</div>}
      </>}
      <section className="developer-banner"><div><small>هل أنت مطور تطبيقات؟</small><h2>أضف تطبيقك إلى الدليل السوري</h2><p>قدّم تطبيقك للمراجعة واجعله متاحاً للباحثين عن الخدمات السورية.</p></div><a href="#/developer">انضم كمطور ←</a></section>
    </main>
}

export function CategoriesPage({categoriesView}) {
  return <main className="inner"><div className="page-title"><small>اكتشف التطبيقات</small><h1>جميع التصنيفات</h1><p>اختر مجالاً لعرض التطبيقات المنشورة ضمنه.</p></div><div className="categories category-page">{categoriesView.map((c,i)=><a key={c.id||c.slug} className="category" href={'#/category/'+c.slug}><i>{c.icon||defaults[i]?.[2]||'◈'}</i><b>{c.name_ar}</b></a>)}</div></main>
}

export function CategoryPage({categoriesView,selectedCategory,categoryApps}) {
  return <main className="inner"><a className="back" href="#/">← الرئيسية</a><div className="page-title"><small>التصنيف</small><h1>{categoriesView.find(c=>c.slug===selectedCategory)?.name_ar||'التطبيقات'}</h1><p>{categoryApps.length} تطبيق منشور</p></div><div className="app-grid">{categoryApps.map(a=><AppCard key={a.id} app={a}/>)}</div>{!categoryApps.length&&<div className="empty">لا توجد تطبيقات منشورة في هذا التصنيف حالياً.</div>}</main>
}

export function PublisherPage({publisherApps}) {
  return <main className="inner"><a className="back" href="#/">← الرئيسية</a><div className="page-title"><small>الناشر</small><h1>متجر تطبيقات سوريا</h1><p>التطبيقات التي أضافتها إدارة المتجر مباشرة.</p></div><div className="app-grid">{publisherApps.map(a=><AppCard key={a.id} app={a}/>)}</div>{!publisherApps.length&&<div className="empty">لا توجد تطبيقات ضمن هذه الصفحة حالياً.</div>}</main>
}

export function DeveloperProfilePage({publicDeveloper,developerApps,loading}) {
  return <main className="inner"><a className="back" href="#/">← الرئيسية</a>{publicDeveloper?<><div className="page-title"><small>المطور</small><h1>{publicName(publicDeveloper)}</h1><p>{publicDeveloper.description||'تطبيقات منشورة في متجر تطبيقات سوريا.'}</p>{safeExternalUrl(publicDeveloper.website_url)&&<a className="secondary" href={safeExternalUrl(publicDeveloper.website_url)} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}</div><div className="app-grid">{developerApps.map(a=><AppCard key={a.id} app={a}/>)}</div>{!developerApps.length&&<div className="empty">لا توجد تطبيقات منشورة لهذا المطور حالياً.</div>}</>:<div className="empty">{loading?'جارٍ تحميل صفحة المطور...':'صفحة المطور غير متاحة حالياً.'}</div>}</main>
}

export function AppDetailPage({detail,isAdmin,openAdminEdit,openDownload,favorites,toggleFavorite,reportApp,canReport,requestLogin,relatedApps,detailPromoted,message,loading,error,onRetry}) {
  return <main className="inner narrow">{detail?<><a className="back" href="#/">← العودة للتطبيقات</a><article className="detail">
      <div className="detail-top"><AppIcon key={detail.icon_url||detail.id} large name={detail.name} url={detail.icon_url}/><div className="detail-heading"><small>{detail.category?.slug?<a href={'#/category/'+detail.category.slug}>{detail.category.name_ar}</a>: 'تطبيق سوري'}</small><h1>{detail.name}</h1><p>{detail.tagline}</p>
        {detail.listing_source==='admin'?<><a className="publisher-link" href="#/publisher">الناشر: متجر تطبيقات سوريا</a>{detail.original_developer_name&&<small className="original-developer">المطور: {detail.original_developer_name}</small>}</>:<a className="developer-link" href={detail.developer_id?'#/developer-profile/'+detail.developer_id:'#/developer'}>المطور: {publicName(detail.developer)}</a>}
      </div></div>
      <div className="detail-actions">{((detail.app_platforms||[]).length>0||(detail.app_versions||[]).some(v=>v.status==='published'&&safeExternalUrl(v.external_url)))&&<button className="primary detail-install" onClick={()=>document.getElementById('download-options')?.scrollIntoView({block:'start',behavior:'smooth'})}>خيارات التنزيل ↓</button>}{isAdmin&&<button className="approve" onClick={()=>openAdminEdit(detail)}>✎ تعديل التطبيق</button>}<button className="secondary" onClick={()=>toggleFavorite(detail.id)}>{favorites.includes(detail.id)?'★ في المفضلة':'☆ أضف للمفضلة'}</button><ReportForm key={detail.id} canReport={canReport} requestLogin={requestLogin} onReport={(reason,details)=>reportApp(detail.id,reason,details)}/></div>
      <div className="detail-facts">{(detail.app_platforms||[]).map(p=><span key={p.id}>{platformNames[p.platform]}</span>)}{(detail.app_tags||[]).map((x,i)=>x.tag&&<span className="detail-tag" key={i}>{x.tag.name}</span>)}</div>
      <div id="download-options" className="platform-downloads"><h3>المنصات والتنزيل</h3>{(detail.app_platforms||[]).map(p=><div className="platform-row" key={p.id}><b>{platformNames[p.platform]}</b><div className="platform-links">{safeExternalUrl(p.store_url)&&<button className="primary" onClick={()=>openDownload(detail,p.platform,null,p.store_url)}>{p.platform==='android'?'Google Play':p.platform==='ios'?'App Store':'فتح الموقع'} ↗</button>}{safeExternalUrl(p.website_url)&&<button className="secondary" onClick={()=>openDownload(detail,p.platform,null,p.website_url)}>زيارة الموقع ↗</button>}{(detail.app_download_sources||[]).filter(s=>s.platform===p.platform&&s.status==='published').map(s=><button key={s.id} className="secondary" onClick={()=>openDownload(detail,p.platform,s)}>{s.label||(s.source_type==='hosted_file'?'ملف APK':'رابط تنزيل خارجي')}{s.version_name?' · إصدار '+s.version_name:''}{s.source_type==='hosted_file'?' ↓':' ↗'}</button>)}</div></div>)}
        {!(detail.app_platforms||[]).length&&(detail.app_versions||[]).filter(v=>v.status==='published'&&safeExternalUrl(v.external_url)).map(v=><a key={v.id} className="primary" href={safeExternalUrl(v.external_url)} target="_blank" rel="noreferrer">مصدر التنزيل ↗</a>)}
      </div>
      {(detail.app_download_sources||[]).filter(s=>s.status==='published'&&s.reviewed_sha256).map(s=><details key={s.id} className="notice"><summary>بيانات مراجعة الملف {s.version_name||''}</summary><p>{s.review_note}</p><small>بصمة الملف SHA-256</small><p dir="ltr" style={{overflowWrap:'anywhere'}}>{s.reviewed_sha256}</p><small>بصمة شهادة التوقيع SHA-256</small><p dir="ltr" style={{overflowWrap:'anywhere'}}>{s.reviewed_signature_sha256}</p><p>مراجعة يدوية؛ ليست ضماناً لخلو الملف من المخاطر.</p></details>)}
      {(detail.app_screenshots||[]).length>0&&<div className="screenshots"><h3>صور التطبيق</h3><div>{[...detail.app_screenshots].sort((a,b)=>a.sort_order-b.sort_order).map(s=><img key={s.id} src={s.image_url} alt={s.alt_text||detail.name} loading="lazy" decoding="async"/>)}</div></div>}
      <div className="description"><h3>حول التطبيق</h3><p>{detail.description}</p></div>
      {safeExternalUrl(detail.website_url)&&<a className="secondary official-site" href={safeExternalUrl(detail.website_url)} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}
      {message&&<p className="message" role="status">{message}</p>}
      <div className="notice">يتم توجيهك إلى روابط التنزيل التي أضيفت وراجعتها إدارة المتجر. تحقق دائماً من اسم الناشر داخل المتجر الرسمي.</div>
    </article>
    {relatedApps.length>0&&<AppSection title="تطبيقات مشابهة" subtitle="من التصنيف نفسه" items={relatedApps}/>}
    {detailPromoted.length>0&&<AppSection title="تطبيقات ننصحك بها" subtitle="ترشيحات إدارة المتجر" items={detailPromoted}/>}
    </>:<div className="empty" role="status">{loading?'جارٍ تحميل تفاصيل التطبيق...':error?'تعذر تحميل التطبيق.':'التطبيق غير موجود أو غير متاح حالياً.'}{!loading&&<><a className="secondary" href="#/browse">استكشف التطبيقات</a>{error&&<button className="secondary" onClick={onRetry}>إعادة المحاولة</button>}</>}</div>}</main>
}

