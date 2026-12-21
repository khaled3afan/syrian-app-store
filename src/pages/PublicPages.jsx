import {PlatformPreferenceSelect} from '../components/PlatformPreference.jsx'
import {DownloadOptions} from '../components/DownloadOptions.jsx'
import {appPlatforms} from '../features/catalog.js'
import {platformMatches} from '../features/devicePlatform.js'
import { ScreenshotGallery } from '../components/ScreenshotGallery.jsx'
import { AppIcon } from '../components/AppIcon.jsx'
import { ReportForm } from '../components/ReportForm.jsx'
import { AppCard, AppSection } from '../components/AppCards.jsx'
import { defaults, initials, platformNames, publicName, safeExternalUrl } from '../features/marketplaceHelpers.js'

export function HomePage({searchBox,categoriesView,loading,catalogError,homeSections,apps,onRetry,platform='auto',device='all',onPlatformChange}) {
  return <main>
      <section className="hero store-hero">
        <div className="hero-copy"><h1>اكتشف تطبيقك التالي.</h1><p>تطبيقات وخدمات سورية في مكان واحد، مع معلومات واضحة ومصادر تنزيل متعددة.</p>{searchBox}</div>
       </section>
      <div className="home-platform-row"><PlatformPreferenceSelect compact preference={platform} device={device} onChange={onPlatformChange}/></div>
      <div className="store-shortcuts"><a className="shortcut-all" href="#/browse">جميع التطبيقات ←</a><a href="#/categories">استكشاف التصنيفات</a><a href="#/browse/trending">اختيارات المتجر</a><a href="#/browse/popular">الأكثر نقرًا على التنزيل</a><a href="#/browse/new">أُضيفت حديثاً</a></div>
      <section className="section" id="categories"><div className="section-head"><div><small>تصفح حسب المجال</small><h2>التصنيفات</h2></div><a href="#/categories">كل التصنيفات ←</a></div><div className="categories">{categoriesView.map((c,i)=><a key={c.id||c.slug} className="category" href={'#/category/'+c.slug}><i>{c.icon||defaults[i]?.[2]||'◈'}</i><b>{c.name_ar}</b></a>)}</div></section>
      {loading?<div className="empty">جارٍ تحميل التطبيقات...</div>:<>{catalogError&&<div className="empty">تعذر تحميل بعض بيانات الدليل. <button className="secondary" onClick={onRetry}>إعادة المحاولة</button></div>}
        {homeSections.map((section,index)=>{const categoryIndex=categoriesView.findIndex(c=>c.slug===section.key);const layout=section.key==='trending'?'grid':section.key==='government'?'tile':section.key==='popular'||section.key==='new'?'shelf':section.key==='communication'?'list':(['compact','grid','shelf','list'][Math.max(0,categoryIndex)%4]);return <AppSection key={section.key} id={section.key} title={section.title} subtitle={section.subtitle} items={section.items} layout={layout} preference={platform} device={device} href={['trending','popular','new'].includes(section.key)?'#/browse/'+section.key:categoryIndex>=0?'#/category/'+section.key:'#/browse'}/>})}
        {!apps.length&&!catalogError&&<div className="empty">لا توجد تطبيقات للمنصة المحددة.{platform!=='all'&&<button className="secondary" onClick={()=>onPlatformChange('all')}>عرض جميع المنصات</button>}</div>}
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

export function PublisherPage({publisherApps,platform,device,onPlatformChange}) {
  const visible=publisherApps.filter(a=>platformMatches(appPlatforms(a),platform,device))
  return <main className="inner"><a className="back" href="#/">← الرئيسية</a><div className="page-title"><small>الناشر</small><h1>متجر تطبيقات سوريا</h1><p>التطبيقات التي أضافتها إدارة المتجر مباشرة.</p></div><PlatformPreferenceSelect compact preference={platform} device={device} onChange={onPlatformChange}/><div className="app-grid">{visible.map(a=><AppCard key={a.id} app={a} preference={platform} device={device}/>)}</div>{!visible.length&&<div className="empty">لا توجد تطبيقات ضمن هذه الصفحة حالياً.</div>}</main>
}

export function DeveloperProfilePage({publicDeveloper,developerApps,loading,platform,device,onPlatformChange}) {
  const visible=developerApps.filter(a=>platformMatches(appPlatforms(a),platform,device))
  return <main className="inner"><a className="back" href="#/">← الرئيسية</a>{publicDeveloper?<><div className="page-title"><small>المطور</small><h1>{publicName(publicDeveloper)}</h1><p>{publicDeveloper.description||'تطبيقات منشورة في متجر تطبيقات سوريا.'}</p>{safeExternalUrl(publicDeveloper.website_url)&&<a className="secondary" href={safeExternalUrl(publicDeveloper.website_url)} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}</div><PlatformPreferenceSelect compact preference={platform} device={device} onChange={onPlatformChange}/><div className="app-grid">{visible.map(a=><AppCard key={a.id} app={a} preference={platform} device={device}/>)}</div>{!visible.length&&<div className="empty">لا توجد تطبيقات منشورة لهذا المطور حالياً.</div>}</>:<div className="empty">{loading?'جارٍ تحميل صفحة المطور...':'صفحة المطور غير متاحة حالياً.'}</div>}</main>
}

export function AppDetailPage({detail,backHref="#/browse",isAdmin,openAdminEdit,openDownload,favorites,toggleFavorite,reportApp,canReport,requestLogin,relatedApps,detailPromoted,message,loading,error,onRetry,platform='auto',device='all',onPlatformChange}) {
  return <main className="inner narrow">{detail?<><a className="back" href={backHref}>← العودة للتطبيقات</a><article className="detail">
      <div className="detail-top"><AppIcon key={detail.icon_url||detail.id} large name={detail.name} url={detail.icon_url}/><div className="detail-heading"><small>{detail.category?.slug?<a href={'#/category/'+detail.category.slug}>{detail.category.name_ar}</a>: 'تطبيق سوري'}</small><h1>{detail.name}</h1><p>{detail.tagline}</p>
        {detail.listing_source==='admin'?<><a className="publisher-link" href="#/publisher">الناشر: متجر تطبيقات سوريا</a>{detail.original_developer_name&&<small className="original-developer">المطور: {detail.original_developer_name}</small>}</>:<a className="developer-link" href={detail.developer_id?'#/developer-profile/'+detail.developer_id:'#/developer'}>المطور: {publicName(detail.developer)}</a>}
      </div></div>
      <div className="detail-actions">{((detail.app_platforms||[]).length>0||(detail.app_versions||[]).some(v=>v.status==='published'&&safeExternalUrl(v.external_url)))&&<button className="primary detail-install" onClick={()=>document.getElementById('download-options')?.scrollIntoView({block:'start',behavior:'smooth'})}>خيارات التنزيل ↓</button>}{isAdmin&&<button className="approve" onClick={()=>openAdminEdit(detail)}>✎ تعديل التطبيق</button>}<button className="secondary" onClick={()=>toggleFavorite(detail.id)}>{favorites.includes(detail.id)?'★ في المفضلة':'☆ أضف للمفضلة'}</button><ReportForm key={detail.id} canReport={canReport} requestLogin={requestLogin} onReport={(reason,details)=>reportApp(detail.id,reason,details)}/></div>
      <div className="detail-facts">{(detail.app_platforms||[]).filter(p=>platformMatches([p.platform],platform,device)).map(p=><span key={p.id}>{platformNames[p.platform]}</span>)}{(detail.app_tags||[]).map((x,i)=>x.tag&&<span className="detail-tag" key={i}>{x.tag.name}</span>)}</div>
      <DownloadOptions app={detail} preference={platform} device={device} openDownload={openDownload} onPlatformChange={onPlatformChange}/>
      {(detail.app_download_sources||[]).filter(s=>s.status==='published'&&s.reviewed_sha256).map(s=><details key={s.id} className="notice"><summary>بيانات مراجعة الملف {s.version_name||''}</summary><p>{s.review_note}</p><small>بصمة الملف SHA-256</small><p dir="ltr" style={{overflowWrap:'anywhere'}}>{s.reviewed_sha256}</p><small>بصمة شهادة التوقيع SHA-256</small><p dir="ltr" style={{overflowWrap:'anywhere'}}>{s.reviewed_signature_sha256}</p><p>مراجعة يدوية؛ ليست ضماناً لخلو الملف من المخاطر.</p></details>)}
      <ScreenshotGallery key={detail.id} screenshots={detail.app_screenshots} name={detail.name}/>
      <div className="description"><h3>حول التطبيق</h3><p>{detail.description}</p></div>
      <div className="app-resource-links">{safeExternalUrl(detail.website_url)&&<a className="secondary official-site" href={safeExternalUrl(detail.website_url)} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}{safeExternalUrl(detail.privacy_policy_url)&&<a className="secondary" href={safeExternalUrl(detail.privacy_policy_url)} target="_blank" rel="noreferrer">سياسة خصوصية التطبيق ↗</a>}</div>
      {message&&<p className="message" role="status">{message}</p>}
      <div className="notice">يتم توجيهك إلى روابط التنزيل التي أضيفت وراجعتها إدارة المتجر. تحقق دائماً من اسم الناشر داخل المتجر الرسمي.</div>
    </article>
    {relatedApps.length>0&&<AppSection title="تطبيقات مشابهة" subtitle="من التصنيف نفسه" items={relatedApps} preference={platform} device={device}/>}
    {detailPromoted.length>0&&<AppSection title="تطبيقات ننصحك بها" subtitle="ترشيحات إدارة المتجر" items={detailPromoted} preference={platform} device={device}/>}
    </>:<div className="empty" role="status">{loading?'جارٍ تحميل تفاصيل التطبيق...':error?'تعذر تحميل التطبيق.':'التطبيق غير موجود أو غير متاح حالياً.'}{!loading&&<><a className="secondary" href="#/browse">استكشف التطبيقات</a>{error&&<button className="secondary" onClick={onRetry}>إعادة المحاولة</button>}</>}</div>}</main>
}

