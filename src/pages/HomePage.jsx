import {QuickCard} from '../components/QuickAppPreview.jsx'
import {rootCategories} from '../features/categoryHierarchy.js'
import {ArrowLeft,ArrowUpLeft,Landmark,Wallet,ShoppingBag,Car,GraduationCap,Newspaper,Smartphone,Globe,Wrench,Gamepad2,HeartPulse,Plane,Grid2X2,LayoutGrid,Star} from 'lucide-react'
import {AppIcon} from '../components/AppIcon.jsx'
import {AppCard} from '../components/AppCards.jsx'
import {PlatformPreferenceSelect} from '../components/PlatformPreference.jsx'


const categoryIcons={government:Landmark,finance:Wallet,shopping:ShoppingBag,delivery:Car,education:GraduationCap,news:Newspaper,communication:Smartphone,services:Globe,tools:Wrench,games:Gamepad2,health:HeartPulse,travel:Plane}
const appHref=app=>'#/app/'+encodeURIComponent(app.slug)
function SectionHeading({title,href,description}){
  return <header className="home-section-heading"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{href&&<a href={href}>عرض الكل <ArrowLeft size={16}/></a>}</header>
}
function MiniApp({app}){return <QuickCard app={app} mini><a className="home-mini-app" href={appHref(app)}><AppIcon key={app.icon_url||app.id} name={app.name} url={app.icon_url}/><b>{app.name}</b><small>{app.tagline||app.category?.name_ar||'تطبيق سوري'}</small></a></QuickCard>}

function SectionItems({items,layout,platform,device}){
  if(layout==='ranked')return <div className="home-ranked">{items.map((a,i)=><div className="home-rank-row" key={a.id}><span className="home-rank">{i+1}</span><AppCard app={a} preference={platform} device={device}/></div>)}</div>
  if(layout==='list')return <div className="home-custom-list">{items.map(a=><AppCard key={a.id} app={a} preference={platform} device={device}/>)}</div>
  return <div className={layout==='shelf'?'home-new-shelf':'home-mini-grid'}>{items.map(a=><MiniApp key={a.id} app={a}/>)}</div>
}
export function HomePage({searchBox,categoriesView,loading,catalogError,homeLayout,apps,onRetry,platform='auto',device='all',onPlatformChange,preview=false}) {
  const Root=preview?'div':'main'
  const feature=homeLayout.featured
  const items=(key,apps)=><SectionItems items={apps} layout={homeLayout.sectionLayouts[key]} platform={platform} device={device}/>
  const section={
    featured:feature&&<section className="home-feature" aria-label="تطبيق مميز">
      <div className="home-feature-copy"><span className="feature-label">{homeLayout.featureChosen?<><Star size={15}/> اختيار المتجر</>:<><Smartphone size={15}/> اكتشف تطبيقاً</>}</span><h2>{feature.name}</h2><p>{feature.tagline||feature.description?.slice(0,140)||'استكشف تفاصيل التطبيق ومصادر التنزيل.'}</p><a className="home-feature-cta" href={appHref(feature)}>اكتشف التطبيق <ArrowLeft size={19}/></a></div>
      <div className="home-feature-art"><div className="feature-ring ring-one"/><div className="feature-ring ring-two"/><div className="feature-icon"><AppIcon name={feature.name} url={feature.icon_url} large/></div><div className="feature-float"><Smartphone size={22}/></div><div className="feature-float float-two"><LayoutGrid size={22}/></div></div>
    </section>,
    categories:<section className="home-section home-category-section" id="categories"><SectionHeading title="استكشف حسب المجال" href="#/categories"/><div className="home-category-grid">{rootCategories(categoriesView).slice(0,6).map((c,i)=>{const Icon=categoryIcons[c.slug]||Grid2X2;return <a className={'home-category-link category-tone-'+i%4} key={c.id||c.slug} href={'#/category/'+c.slug}><span><Icon size={25} strokeWidth={1.8}/></span><b>{c.name_ar}</b></a>})}<a className="home-category-link category-tone-2" href="#/browse/web-only"><span><Globe size={25}/></span><b>ويب فقط</b></a><a className="home-category-link home-category-all" href="#/categories"><span><LayoutGrid size={25}/></span><b>كل التصنيفات</b></a></div></section>,
    recommended:homeLayout.recommended.length>0&&<section className="home-section"><SectionHeading title="تطبيقات تستحق التجربة" description="ترشيحات إدارة المتجر" href="#/browse/recommended"/>{items('recommended',homeLayout.recommended)}</section>,
    web:homeLayout.web.length>0&&<section className="home-section"><SectionHeading title="خدمات الويب فقط" description="خدمات تُستخدم من المتصفح دون تطبيق هاتف مسجل في الدليل" href="#/browse/web-only"/>{items('web',homeLayout.web)}</section>,
    collections:homeLayout.collections.length>0&&<section className="home-section"><SectionHeading title="تطبيقات حسب احتياجك"/><div className="home-collections">{homeLayout.collections.map(c=><a key={c.id} className={'home-collection theme-'+c.theme} href={'#/browse/collection/'+c.id}><div className="collection-copy"><h3>{c.title}</h3><p>{c.count} تطبيق</p></div><div className="collection-icons">{c.items.map(a=><AppIcon key={a.id} name={a.name} url={a.icon_url}/>)}</div><ArrowUpLeft className="collection-arrow" size={20}/></a>)}</div></section>,
    popular:homeLayout.popular.length>0&&<section className="home-section"><SectionHeading title="الأكثر رواجاً" description="بحسب نقرات التنزيل المسجلة" href="#/browse/popular"/>{items('popular',homeLayout.popular)}</section>,
    new:homeLayout.newest.length>0&&<section className="home-section"><SectionHeading title="أُضيف حديثاً" href="#/browse/new"/>{items('new',homeLayout.newest)}</section>
  }
  for(const custom of homeLayout.customSections){
    if(custom.items.length)section[custom.key]=<section className="home-section" data-home-section={custom.key}><SectionHeading title={custom.title} description={custom.description} href={'#/browse/section/'+custom.key}/><SectionItems items={custom.items} layout={custom.layout} platform={platform} device={device}/></section>
  }
  return <Root className="home-discovery">
    <div className="home-intro"><div><h1>اكتشف تطبيقك التالي.</h1><p>التطبيقات والخدمات السورية في مكان واحد.</p></div><a className="home-browse-link" href="#/browse">جميع التطبيقات <ArrowLeft size={18}/></a></div>
    <div className="home-searchbar">{searchBox}<PlatformPreferenceSelect compact preference={platform} device={device} onChange={onPlatformChange}/></div>
    {catalogError&&<div className="empty" role="alert">تعذر تحميل بعض بيانات الدليل. <button className="secondary" onClick={onRetry}>إعادة المحاولة</button></div>}
    {loading&&!apps.length?<><div className="home-feature-placeholder" aria-busy="true" role="status">جارٍ تحميل التطبيقات...</div>{homeLayout.sectionOrder.includes('categories')&&section.categories}</>:<>
      {homeLayout.sectionOrder.map(key=>section[key]&&<div className="home-section-slot" key={key}>{section[key]}</div>)}
      {!apps.length&&!catalogError&&<div className="empty">لا توجد تطبيقات للمنصة المحددة.{platform!=='all'&&<button className="secondary" onClick={()=>onPlatformChange('all')}>عرض جميع المنصات</button>}</div>}
    </>}
    <section className="home-developer"><div><h2>لديك تطبيق سوري؟</h2><p>انشر تطبيقك وساعد المستخدمين في الوصول إليه.</p></div><a href="#/developer">أضف تطبيقك <ArrowLeft size={17}/></a></section>
  </Root>
}
