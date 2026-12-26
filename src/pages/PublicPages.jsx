import {ShareControls} from '../components/QuickAppPreview.jsx'
import {rootCategories,childCategories} from '../features/categoryHierarchy.js'
import {Globe,ExternalLink,MonitorSmartphone,Heart} from 'lucide-react'
import {isWebOnly} from '../features/homeLayout.js'
import {websiteAccess} from '../features/websiteAccess.js'
import {ReleaseHistory} from '../components/ReleaseHistory.jsx'
import {CatalogPage} from './CatalogPage.jsx'
import {buildDownloadOptions, mainDownloadOption} from '../features/downloadOptions.js'
import {DownloadOptions} from '../components/DownloadOptions.jsx'
import {platformMatches} from '../features/devicePlatform.js'
import { ScreenshotGallery } from '../components/ScreenshotGallery.jsx'
import { AppIcon } from '../components/AppIcon.jsx'
import { ReportForm } from '../components/ReportForm.jsx'
import { AppCard, AppSection } from '../components/AppCards.jsx'
import { defaults, platformNames, publicName, safeExternalUrl } from '../features/marketplaceHelpers.js'

export function CategoriesPage({categoriesView}) {
  return <main className="inner"><div className="page-title"><h1>جميع التصنيفات</h1><p>اختر مجالاً لعرض التطبيقات المنشورة ضمنه.</p></div><div className="categories category-page"><a className="category" href="#/browse/web-only"><i>🌐</i><b>خدمات الويب فقط</b></a>{rootCategories(categoriesView).map((c,i)=><div key={c.id||c.slug} className="category-group"><a className="category" href={'#/category/'+c.slug}><i>{c.icon||defaults[i]?.[2]||'◈'}</i><b>{c.name_ar}</b></a>{childCategories(categoriesView,c.id).map(child=><a className="category-child" key={child.id} href={'#/category/'+child.slug}>{child.icon} {child.name_ar}</a>)}</div>)}</div></main>
}

export function CategoryPage({categoriesView,selectedCategory,categoryApps}) {
  return <main className="inner"><a className="back" href="#/">← الرئيسية</a><div className="page-title"><small>التصنيف</small><h1>{categoriesView.find(c=>c.slug===selectedCategory)?.name_ar||'التطبيقات'}</h1><p>{categoryApps.length} تطبيق منشور</p></div><div className="app-grid">{categoryApps.map(a=><AppCard key={a.id} app={a}/>)}</div>{!categoryApps.length&&<div className="empty">لا توجد تطبيقات منشورة في هذا التصنيف حالياً.</div>}</main>
}

export function PublisherPage({publisherApps,...catalogProps}) {
  return <CatalogPage scope="publisher" title="متجر تطبيقات سوريا" description="التطبيقات التي أضافتها إدارة المتجر مباشرة. متجر تطبيقات سوريا دليل مستقل وليس المطور الأصلي لهذه التطبيقات." apps={publisherApps} showDirectory={false} {...catalogProps}/>
}

export function DeveloperProfilePage({publicDeveloper,developerApps,profileLoading,profileError,onRetryProfile,...catalogProps}) {
  if(!publicDeveloper)return <main className="inner narrow"><a className="back" href="#/browse">← التطبيقات</a><div className="empty" role="status">{profileLoading?'جارٍ تحميل صفحة المطور...':profileError?'تعذر تحميل صفحة المطور.':'صفحة المطور غير متاحة حالياً.'}{profileError&&<button className="secondary" onClick={onRetryProfile}>إعادة المحاولة</button>}</div></main>
  const website=safeExternalUrl(publicDeveloper.website_url)
  return <CatalogPage scope="publisher" title={publicName(publicDeveloper)} description={publicDeveloper.description||'تطبيقات منشورة في متجر تطبيقات سوريا.'} titleExtra={<>{publicDeveloper.is_verified&&<span className="verified-publisher">✓ مطور موثّق</span>}{website&&<a className="secondary publisher-website" href={website} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}</>} apps={developerApps} showDirectory={false} {...catalogProps}/>
}

export function AppDetailPage({detail,backHref="#/browse",isAdmin,openAdminEdit,openDownload,favorites,favoriteState,signedIn,toggleFavorite,reportApp,canReport,requestLogin,relatedApps,detailPromoted,message,loading,error,onRetry,platform='auto',device='all',onPlatformChange}) {
  const webOnly=!!detail&&isWebOnly(detail)
  const access=websiteAccess(detail)
  const main=mainDownloadOption(detail,platform,device)
  return <main className="inner narrow">{detail?<><a className="back" href={backHref}>← العودة للدليل</a><article className={'detail'+(webOnly?' website-detail':'')}>
      {webOnly&&<div className="website-type"><Globe size={17}/> خدمة ويب</div>}
      <div className="detail-top"><AppIcon key={detail.icon_url||detail.id} large name={detail.name} url={detail.icon_url}/><div className="detail-heading"><small>{detail.category?.slug?<a href={'#/category/'+detail.category.slug}>{detail.category.name_ar}</a>: webOnly?'خدمة ويب سورية':'تطبيق سوري'}</small><h1>{detail.name}</h1><p>{detail.tagline}</p>
        {detail.listing_source==='admin'?<><a className="publisher-link" href="#/publisher">الناشر: متجر تطبيقات سوريا</a>{detail.original_developer_name&&<small className="original-developer">المطور: {detail.original_developer_name}</small>}</>:<a className="developer-link" href={detail.developer_id?'#/developer-profile/'+detail.developer_id:'#/developer'}>المطور: {publicName(detail.developer)} {detail.developer?.is_verified&&<span className="verified-publisher">✓ موثّق</span>}</a>}
      </div></div>
      {webOnly&&<section className="website-access" aria-label="الوصول إلى الموقع"><div className="website-browser-bar"><Globe size={18} aria-hidden="true"/><span dir="ltr">{access?.host||'—'}</span></div><div className="website-access-body"><div className="website-access-copy"><h2>تصفح الموقع مباشرة</h2><p><MonitorSmartphone size={18} aria-hidden="true"/> يعمل من المتصفح دون تنزيل تطبيق.</p></div>{access?<button className="primary website-visit" onClick={()=>openDownload(detail,'web',access.source,access.url)}>تصفح الموقع <ExternalLink size={19}/></button>:<p className="notice" role="status">رابط الموقع غير متاح حالياً.</p>}</div>{access&&<small className="website-external-hint">يفتح في تبويب جديد.</small>}</section>}
      <div className="detail-actions">{!webOnly&&(buildDownloadOptions(detail).length>0||(detail.app_versions||[]).some(v=>v.status==='published'&&safeExternalUrl(v.external_url)))&&<button className="primary detail-install" onClick={()=>main?openDownload(detail,main.platform,main.source||null,main.url):document.getElementById('download-options')?.scrollIntoView({block:'start',behavior:'smooth'})}>{main?.label||'خيارات التنزيل ↓'}</button>}{isAdmin&&<button className="approve" onClick={()=>openAdminEdit(detail)}>✎ {webOnly?'تعديل الموقع':'تعديل التطبيق'}</button>}<button className={'secondary favorite-toggle'+(favorites.includes(detail.id)?' saved':'')} aria-pressed={favorites.includes(detail.id)} disabled={signedIn&&(favoriteState.status!=='ready'||favoriteState.pending.includes(detail.id))} onClick={()=>toggleFavorite(detail.id)}><Heart size={18} fill={favorites.includes(detail.id)?'currentColor':'none'}/>{favorites.includes(detail.id)?'في المفضلة':'أضف للمفضلة'}</button><ReportForm key={'report:'+detail.id} canReport={canReport} requestLogin={requestLogin} onReport={(reason,details)=>reportApp(detail.id,reason,details)}/></div>
      {signedIn&&favoriteState.status==='error'&&<p className="notice" role="alert">{favoriteState.error} <button className="secondary" onClick={favoriteState.reload}>إعادة المحاولة</button></p>}
      {signedIn&&favoriteState.mutationError&&<p className="notice" role="alert">{favoriteState.mutationError}</p>}
      <ShareControls key={'share:'+detail.id} app={detail}/>
      <div className="detail-facts">{(webOnly?[]:detail.app_platforms||[]).filter(p=>platformMatches([p.platform],platform,device)).map(p=><span key={p.id}>{platformNames[p.platform]}</span>)}{(detail.app_tags||[]).map((x,i)=>x.tag&&<span className="detail-tag" key={i}>{x.tag.name}</span>)}</div>
      {isAdmin&&!webOnly&&(detail.app_download_sources||[]).some(s=>s.source_type==='hosted_file'&&s.status!=='published')&&<p className="notice" role="status">يوجد ملف APK غير منشور لهذا التطبيق. راجع حالته من الإدارة ← التطبيقات ← ملفات ومصادر التنزيل. لن يظهر للزوار قبل الاعتماد.</p>}
      {!webOnly&&<><DownloadOptions app={detail} preference={platform} device={device} openDownload={openDownload} onPlatformChange={onPlatformChange}/>
      {(detail.app_download_sources||[]).filter(s=>s.status==='published'&&s.reviewed_sha256).map(s=><details key={s.id} className="notice"><summary>بيانات مراجعة الملف {s.version_name||''}</summary><p>{s.review_note}</p><small>بصمة الملف SHA-256</small><p dir="ltr" style={{overflowWrap:'anywhere'}}>{s.reviewed_sha256}</p><small>بصمة شهادة التوقيع SHA-256</small><p dir="ltr" style={{overflowWrap:'anywhere'}}>{s.reviewed_signature_sha256}</p><p>مراجعة يدوية؛ ليست ضماناً لخلو الملف من المخاطر.</p></details>)}
      <ReleaseHistory key={'history:'+detail.id} app={detail} preference={platform} device={device}/></>}
      <ScreenshotGallery key={'gallery:'+detail.id} screenshots={detail.app_screenshots} name={detail.name}/>
      <div className="description"><h3>{webOnly?'حول الموقع':'حول التطبيق'}</h3><p>{detail.description}</p></div>
      <div className="app-resource-links">{!webOnly&&safeExternalUrl(detail.website_url)&&<a className="secondary official-site" href={safeExternalUrl(detail.website_url)} target="_blank" rel="noreferrer">الموقع الرسمي ↗</a>}{safeExternalUrl(detail.privacy_policy_url)&&<a className="secondary" href={safeExternalUrl(detail.privacy_policy_url)} target="_blank" rel="noreferrer">سياسة الخصوصية ↗</a>}</div>
      {message&&<p className="message" role="status">{message}</p>}
      <div className="notice">{webOnly?'أنت تنتقل إلى موقع خارجي. تحقق من عنوان الموقع قبل إدخال بياناتك الشخصية.':'مصادر التنزيل منشورة بموافقة الإدارة؛ لا يعني النشر أن الملف مفحوص أو آمن. تحقق من الناشر والمصدر الرسمي قبل التثبيت.'}</div>
    </article>
    {relatedApps.length>0&&<AppSection title={webOnly?'خدمات وتطبيقات مشابهة':'تطبيقات مشابهة'} subtitle="بحسب المجال واختيارات الإدارة" items={relatedApps} preference={platform} device={device}/>}
    {detailPromoted.length>0&&<AppSection title="تطبيقات ننصحك بها" subtitle="ترشيحات إدارة المتجر" items={detailPromoted} preference={platform} device={device}/>}
    </>:<div className="empty" role="status">{loading?'جارٍ تحميل تفاصيل التطبيق...':error?'تعذر تحميل التطبيق.':'التطبيق غير موجود أو غير متاح حالياً.'}{!loading&&<><a className="secondary" href="#/browse">استكشف التطبيقات</a>{error&&<button className="secondary" onClick={onRetry}>إعادة المحاولة</button>}</>}</div>}</main>
}

