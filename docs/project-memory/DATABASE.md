# مرجع قاعدة البيانات — التطبيقات ومصادرها
تحقق من ملفات المستودع في 26 ديسمبر 2026، وليس من اختبار سياسات RLS حي لهذه الجولة. لا إعادة تشغيل عمياء لمخططات SQL المطبقة.

## التطبيقات والروابط واللقطات
- `public.apps`: المعرّف UUID، `slug` فريد وغير فارغ، `status` enum (draft,pending,published,rejected,archived)، `category_id` و`submitted_by` و`developer_id`. سياسات الإدارة تسمح بالإنشاء والتعديل؛ المطور المعتمد يُنشئ تطبيقه pending فقط. القراءة العامة للمُنشَر. `prevent_duplicate_app_names.sql` يحمي الاسم المطبع بمعاملة وقفل استشاري، ويستثني المؤرشف.
- `public.app_platforms`: مفتاح فريد (app_id,platform)، روابط store_url وwebsite_url. القراءة العامة مرتبطة بنشر التطبيق؛ الإدارة تدير الصفوف. المصدر: marketplace_extension.sql.
- `public.app_screenshots`: app_id مقابل apps مع حذف تابع، image_url وalt_text وsort_order. القراءة العامة مرتبطة بالنشر، الإدراج للإدارة أو مالك تطبيق pending. المصدر: schema.sql.
- `public.app_download_sources`: app_id,platform,source_type,external_url,storage_path,status,created_by. العام يقرأ المصادر المنشورة التابعة لتطبيق منشور. الإدارة تديرها؛ المطور المعتمد يضيف pending وفق السياسة. قيد direct_apk_publication.sql يجيز نشر APK دون أدلة الفحص. ملف R2 خاص، Worker يتحقق من نشر التطبيق والمصدر قبل تقديمه.
- التدفق الجديد (فرع release/v2.0): إنشاء المدير draft ثم إدراج التصنيفات والمنصات واللقطات والمصدر الاختياري ثم update status=published مع التحقق من الصف. لا تغيير لمخطط DB؛ هذا ليس معاملة ذرية. اختبار الواجهة مع قاعدة معزولة لم ينفذ بعد. المطور يبقى pending.

## دفتر حجوزات Cloudflare R2 (ليس جدول Supabase)
- `ApkQuota` DO يحتفظ بجدول reservations(path,bytes) القديم وcounters لعمليات القراءة. الفرع 2.0 يضيف جدول multipart(path,bytes,upload_id,parts,state,touched) باستخدام CREATE TABLE IF NOT EXISTS، ولا يصفر الحجوزات القديمة. عتبة 9 GB تنبيه فقط.
- مسارات الملفات لا تتغير: user UUID/app UUID/r2/object UUID.apk؛ جلسة الرفع مقيدة بمستخدمها وتطبيقها. الأجزاء المحفوظة تُجمع بأرقامها وETag من الخادم لا من مدخلات المتصفح. الجلسات غير المكتملة تُلغى بعد 24 ساعة خمول مع إبقاء الحجز إذا تعذر إثبات الإلغاء؛ لا حذف للأصل المكتمل من مسار الإلغاء.
- المصدر: cloudflare/apk-worker.mjs وcloudflare/multipart.mjs؛ تحقق محلي باختبارات SQLite/R2 مزيفة، ولم تطبق على الخدمة الحية أو تختبر استعادة الحجوزات.

## ترحيل مصادر التنزيل v2 (اقتراح الفرع، غير مطبق)
- `apps.primary_download_key` nullable: store:android / store:ios، website:web، أو source:<uuid>. تغيير التفضيل محصور بالإدارة، وتجاهل المفتاح غير المتاح في الواجهة.
- `app_download_sources.storage_deleted_at`: تاريخ تأكيد حذف الملف، وليس حذف السجل. قيد unique لمسارات hosted وقيد partial unique لإصدار hosted منشور واحد للتطبيق. المصدر المؤرشف لا يُستعاد؛ يحتفظ بسجل الإصدار، ويُخفى عن غير المدير. لا تغيير لسياسات التخزين الحالية.
- RPC `publish_hosted_apk(p_app_id,p_source_id,p_expected_status)`: security invoker + صلاحية الإدارة + قفل سجل التطبيق ثم المصدر، أرشفة القديم وتفعيل البديل في نفس المعاملة، ترحيل تفضيل المصدر القديم عند اختياره، ثم ترجع قائمة الأرشيف. العميل يتحقق من وجود الملف قبل RPC، وينظف الملفات بعد تأكيد نجاحها فقط عبر مسار الحذف الحالي. الإزالة ليست جزءًا من معاملة SQL؛ يمكن إعادة المحاولة عند فشلها.
- قبل التطبيق: استعلامات جرد read-only للصفوف المتعارضة، نسخة احتياطية واستعادة معزولة، اختبار صلاحيات وأقفال وتزامن فعلي، اختبار R2/Storage وحذف فعلي في بيئة معاينة. لا ترحيل إنتاجي قبل الموافقة.
