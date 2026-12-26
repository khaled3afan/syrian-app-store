# مرجع قاعدة البيانات — التطبيقات ومصادرها
تحقق من ملفات المستودع في 26 ديسمبر 2026، وليس من اختبار سياسات RLS حي لهذه الجولة. لا إعادة تشغيل عمياء لمخططات SQL المطبقة.

## التطبيقات والروابط واللقطات
- `public.apps`: المعرّف UUID، `slug` فريد وغير فارغ، `status` enum (draft,pending,published,rejected,archived)، `category_id` و`submitted_by` و`developer_id`. سياسات الإدارة تسمح بالإنشاء والتعديل؛ المطور المعتمد يُنشئ تطبيقه pending فقط. القراءة العامة للمُنشَر. `prevent_duplicate_app_names.sql` يحمي الاسم المطبع بمعاملة وقفل استشاري، ويستثني المؤرشف.
- `public.app_platforms`: مفتاح فريد (app_id,platform)، روابط store_url وwebsite_url. القراءة العامة مرتبطة بنشر التطبيق؛ الإدارة تدير الصفوف. المصدر: marketplace_extension.sql.
- `public.app_screenshots`: app_id مقابل apps مع حذف تابع، image_url وalt_text وsort_order. القراءة العامة مرتبطة بالنشر، الإدراج للإدارة أو مالك تطبيق pending. المصدر: schema.sql.
- `public.app_download_sources`: app_id,platform,source_type,external_url,storage_path,status,created_by. العام يقرأ المصادر المنشورة التابعة لتطبيق منشور. الإدارة تديرها؛ المطور المعتمد يضيف pending وفق السياسة. قيد direct_apk_publication.sql يجيز نشر APK دون أدلة الفحص. ملف R2 خاص، Worker يتحقق من نشر التطبيق والمصدر قبل تقديمه.
- التدفق الجديد (فرع release/v2.0): إنشاء المدير draft ثم إدراج التصنيفات والمنصات واللقطات والمصدر الاختياري ثم update status=published مع التحقق من الصف. لا تغيير لمخطط DB؛ هذا ليس معاملة ذرية. اختبار الواجهة مع قاعدة معزولة لم ينفذ بعد. المطور يبقى pending.
