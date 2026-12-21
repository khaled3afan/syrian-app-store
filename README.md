# متجر تطبيقات سوريا

منصة عربية لاكتشاف التطبيقات والخدمات الرقمية المرتبطة بسوريا. مبنية باستخدام React وVite وSupabase، وتُنشر عبر GitHub Pages.

## التشغيل المحلي

1. انسخ `.env.example` إلى `.env.local`.
2. ضع رابط Supabase ومفتاح Publishable فقط.
3. نفّذ `npm install` ثم `npm run dev`.

## قاعدة البيانات

- المخطط الأساسي: `supabase/schema.sql`.
- توسعة السوق متعددة المنصات: `supabase/marketplace_extension.sql`.
- طبّق المخطط الأساسي أولاً ثم ملف التوسعة على مشروع Supabase المخصص لهذا المتجر فقط.
- ملف التوسعة إضافي ويحافظ على التطبيقات والحسابات الموجودة.

تشمل التوسعة:
- روابط Android وApple والويب لكل تطبيق.
- مصادر تنزيل متعددة، بما فيها APK خارجي أو ملف مرفوع إلى Supabase Storage.
- طلبات مراجعة التعديلات وطلبات نقل التطبيقات من الناشر الإداري إلى حساب المطور.
- الترويج والتطبيقات الرائجة وتسجيل ضغطات التنزيل.
- سياسات RLS منفصلة للزوار والمطورين والإدارة.

## النشر

أضف أسرار المستودع التالية من Settings ثم Secrets and variables ثم Actions:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

ومن Settings ثم Pages اختر GitHub Actions كمصدر النشر. رابط الموقع:
https://khaled3afan.github.io/syrian-app-store/

## تعيين أول مدير

بعد إنشاء أول حساب، نفّذ في SQL Editor مع استبدال البريد:

    update public.profiles set role = 'admin'
    where id = (select id from auth.users where email = 'YOUR_EMAIL');

لا تضع مفتاح `service_role` أو أي مفتاح سري في الواجهة أو GitHub.

## ملفات التطبيقات

يُرفع APK إلى حاوية Supabase Storage باسم `app-files` مع صلاحيات رفع مقيدة بحساب المستخدم، وتبقى الملفات قابلة للتنزيل العام بعد نشر مصدرها. لا يُنصح برفع ملفات IPA؛ تطبيقات Apple تعتمد رابط App Store.

## وثائق التطوير والاختبارات

- [المواصفات](SPEC.md)
- [خارطة الطريق](ROADMAP.md)
- [خطة الاختبار](TESTING.md)

استخدم `npm ci` لتثبيت الاعتماديات وفق ملف القفل، ثم `npm test` لاختبارات الوحدات و`npm run build` للتحقق من البناء.

## سجل الأمان

- [نتائج مراجعة الأمان](SECURITY.md).
- [قيود الأمان المطبقة](supabase/security_hardening.sql). لا تعِد تشغيل سكربتات التأسيس أو الترحيلات المسجلة على قاعدة الإنتاج.

- [اختبار أدوار قاعدة البيانات](supabase/tests/security_roles.sql) (لبيئة مخصصة للاختبار). ترحيل خصوصية المطورين ومراجعة APK محفوظ في سجل Supabase الخاص.
