import {Heart,UserRound,Shield,Code2,Settings,LogOut,ChevronLeft,Mail,Bell} from 'lucide-react'
import {initials} from '../features/marketplaceHelpers.js'

export function AccountPage({authReady,session,profile,developer,isAdmin,profileName,onNameChange,saving,onSave,onPassword,onSignOut,onLogin,onSignup,favorites,updates,message}){
  if(!authReady)return <main className="inner narrow"><div className="panel" role="status">جارٍ تحميل الحساب...</div></main>
  if(!session)return <main className="inner narrow"><section className="account-guest panel"><UserRound size={36}/><h1>حسابي</h1><p>سجّل الدخول للاحتفاظ بتطبيقاتك المفضلة والوصول إليها من أجهزتك الأخرى.</p><div className="account-guest-actions"><button className="primary" onClick={onLogin}>تسجيل الدخول</button><button className="secondary" onClick={onSignup}>إنشاء حساب</button></div><a className="back" href="#/browse">متابعة تصفح التطبيقات</a></section></main>
  return <main className="inner account-page">
    <section className="account-hero"><span className="account-avatar" aria-hidden="true">{initials(profile?.full_name||profileName||'حسابي')}</span><div><h1>{profile?.full_name||profileName||'حسابي'}</h1><p dir="ltr">{session.user.email}</p><small>{isAdmin?'مدير المتجر':developer?.status==='approved'?'مطور معتمد':'حساب شخصي'}</small></div></section>
    <div className="account-shortcuts">
      <a className="account-shortcut" href="#/favorites"><span className="account-shortcut-icon"><Heart size={23}/></span><span><b>المفضلة</b><small>{favorites.status==='ready'?favorites.ids.length+' عنصر محفوظ':'عرض تطبيقاتك المحفوظة'}</small></span><ChevronLeft size={19}/></a>
      <a className="account-shortcut" href="#/updates"><span className="account-shortcut-icon"><Bell size={23}/></span><span><b>التحديثات</b><small>{updates?.unread?updates.unread+" تحديث جديد":"متابعة إصدارات المفضلة"}</small></span><ChevronLeft size={19}/></a>
      {isAdmin&&<a className="account-shortcut" href="#/admin"><span className="account-shortcut-icon"><Settings size={23}/></span><span><b>لوحة الإدارة</b><small>إدارة المتجر</small></span><ChevronLeft size={19}/></a>}
      <a className="account-shortcut" href={developer?.status==='approved'?'#/dashboard':'#/developer'}><span className="account-shortcut-icon"><Code2 size={23}/></span><span><b>{developer?.status==='approved'?'لوحة المطور':developer?'حالة طلب المطور':'انشر تطبيقك'}</b><small>{developer?.status==='approved'?'إدارة التطبيقات والإصدارات':developer?'متابعة حالة الاعتماد':'طلب اعتماد مطور'}</small></span><ChevronLeft size={19}/></a>
    </div>
    <section className="panel account-panel"><h2><UserRound size={21}/> بيانات الحساب</h2><form className="form" onSubmit={onSave}><label>الاسم الظاهر<input required maxLength={100} autoComplete="name" value={profileName} onChange={e=>onNameChange(e.target.value)}/></label><label>البريد الإلكتروني <input type="email" value={session.user.email||''} readOnly aria-readonly="true"/></label><button className="primary" disabled={saving}>{saving?'جارٍ الحفظ...':'حفظ التعديلات'}</button></form></section>
    <section className="panel account-panel"><h2><Shield size={21}/> أمان الحساب</h2><button className="secondary account-action" onClick={onPassword}><Mail size={18}/> إرسال رابط تغيير كلمة المرور</button><button className="reject account-action" onClick={onSignOut}><LogOut size={18}/> تسجيل الخروج</button></section>
    {message&&<p className="message" role="status">{message}</p>}
  </main>
}
