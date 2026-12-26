import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.89.0";
import { getStoreMedia } from "./media.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return response({ success: false, error: "Method not allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return response({ success: false, error: "يلزم تسجيل الدخول بحساب المدير." }, 401);
    const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData.user) return response({ success: false, error: "جلسة الدخول غير صالحة." }, 401);
    const { data: profile, error: profileError } = await client.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
    if (profileError || profile?.role !== "admin") return response({ success: false, error: "هذه العملية متاحة للمدير فقط." }, 403);
    const body = await req.json();
    if (typeof body.url !== "string" || body.url.length > 2048) return response({ success: false, error: "رابط المتجر مطلوب." }, 400);
    const media = await getStoreMedia(body.url);
    if (!media.icon_url && !media.screenshots.length && !media.metadata?.name && !media.metadata?.description) return response({success:false,error:"لم يُعثر على بيانات قابلة للاستيراد في صفحة التطبيق. تأكد من الرابط وتوفر التطبيق في المتجر."}, 422);
    return response({ success: true, ...media, warning: media.screenshots.length ? null : "لم يوفر المتجر لقطات شاشة." });
  } catch (error) {
    return response({ success: false, error: error instanceof Error ? error.message : "حدث خطأ أثناء جلب الصور." }, 400);
  }
});
