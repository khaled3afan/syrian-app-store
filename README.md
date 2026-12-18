# متجر تطبيقات سوريا

منصة عربية لاكتشاف التطبيقات والخدمات الرقمية المرتبطة بسوريا. نسخة MVP مبنية باستخدام React وVite وSupabase، وتُنشر عبر GitHub Pages.

## التشغيل المحلي

1. انسخ .env.example إلى .env.local.
2. ضع رابط Supabase ومفتاح Publishable فقط.
3. نفّذ npm install ثم npm run dev.

## قاعدة البيانات

المخطط الأولي موجود في supabase/schema.sql. يُطبّق على مشروع Supabase جديد مخصص لهذا المتجر فقط. لا تستخدم قاعدة بيانات مشروع جوال سوريا.

## النشر

أضف أسرار المستودع التالية من Settings ثم Secrets and variables ثم Actions:
- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY

ومن Settings ثم Pages اختر GitHub Actions كمصدر النشر. رابط الموقع المتوقع: https://khaled3afan.github.io/syrian-app-store/

## تعيين أول مدير

بعد إنشاء أول حساب، نفّذ في SQL Editor مع استبدال البريد:

    update public.profiles set role = 'admin'
    where id = (select id from auth.users where email = 'YOUR_EMAIL');

لا تضع مفتاح service_role أو أي مفتاح سري في الواجهة أو GitHub.

## ملفات التطبيقات

في MVP لا تُرفع ملفات APK إلى قاعدة البيانات أو GitHub. يُحفظ رابط مصدر التنزيل الرسمي في app_versions.external_url. التصميم يدعم لاحقاً تخزيناً مستقلاً مثل Cloudflare R2 مع فحص الملف والتوقيع قبل النشر.
