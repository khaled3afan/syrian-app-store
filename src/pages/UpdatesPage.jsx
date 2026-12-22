import {Bell,RefreshCw} from 'lucide-react'
import {platformNames} from '../features/marketplaceHelpers.js'
export function UpdatesPage({session,authReady,updates,loading,catalogError,onRetryCatalog,onLogin}){
  return <main className="inner updates-page">
    <a className="back" href="#/account">← حسابي</a>
    <header className="favorites-heading"><span><Bell size={27}/></span><div><h1>التحديثات</h1><p>الإصدارات التي نشرتها الإدارة للتطبيقات المحفوظة في مفضلتك.</p></div></header>
    {!authReady?<div className="panel" role="status">جارٍ تحميل الحساب...</div>:!session?<section className="panel account-guest"><Bell size={34}/><h2>تابع تحديثات تطبيقاتك</h2><p>سجّل الدخول واحفظ التطبيقات التي تريد متابعتها.</p><button className="primary" onClick={onLogin}>تسجيل الدخول</button></section>:<>
      <div className="dashboard-actions"><button className="secondary" onClick={()=>{updates.reload();onRetryCatalog()}}><RefreshCw size={17}/> تحديث القائمة</button><button className="secondary" disabled={!updates.unread||loading||!!catalogError} onClick={updates.markRead}>تحديد الكل كمقروء ({updates.unread})</button></div>
      {updates.status==='loading'||loading?<div className="panel" role="status">جارٍ تحميل الإصدارات...</div>:updates.status==='error'||catalogError?<div className="empty" role="alert">تعذر تحميل التحديثات كاملة. أعد المحاولة.</div>:!updates.items.length?<section className="panel account-guest"><Bell size={32}/><h2>لا توجد إصدارات مسجلة بعد</h2><a className="primary" href="#/favorites">المفضلة</a></section>:<div className="updates-list">{updates.items.map(r=><article className={'panel update-item'+(r.unread?' unread':'')} key={r.id}><div className="update-top"><a href={'#/app/'+encodeURIComponent(r.app.slug)}><strong>{r.app.name}</strong></a>{r.unread&&<span className="update-new">جديد</span>}</div><p>{r.version?'الإصدار '+r.version:'تحديث'} · {platformNames[r.platform]||'منصة غير محددة'} · <time dateTime={r.publishedAt}>{new Date(r.publishedAt).toLocaleDateString('ar')}</time></p>{r.notes.map((note,i)=><p className="update-note" key={i}>{note}</p>)}<a className="back" href={'#/app/'+encodeURIComponent(r.app.slug)}>عرض تفاصيل التطبيق ←</a></article>)}</div>}
      <p className="notice">نعرض الإصدارات المسجلة في الدليل، وليس مقارنة بالإصدار المثبت على جهازك. حالة القراءة محفوظة على هذا المتصفح فقط؛ لا ترسل تنبيهات خارج المتجر.</p>
    </>}
  </main>
}
