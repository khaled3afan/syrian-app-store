import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function cleanUrl(value: string) {
  const u = new URL(value);
  if (u.protocol !== "https:" || !["play.google.com", "apps.apple.com"].includes(u.hostname)) {
    throw new Error("الرابط يجب أن يكون HTTPS ومن Google Play أو App Store.");
  }
  return u;
}
function normalizeImageUrl(value: string) {
  const decoded = value
    .replace(/\\u003d/g, "=")
    .replace(/\\u0026/g, "&")
    .replace(/&amp;/g, "&")
    .replace(/\\\//g, "/")
    .trim();
  try {
    const url = new URL(decoded);
    if (url.protocol !== "https:") return "";
    // Google Play image IDs need a size/format suffix; a bare ID can return HTTP 400.
    if (url.hostname === "play-lh.googleusercontent.com" && !url.pathname.includes("=")) {
      url.pathname += "=s0";
    }
    return url.toString();
  } catch {
    return "";
  }
}
function uniqueImages(values: string[], exclude = "") {
  const normalizedExclude = normalizeImageUrl(exclude);
  return [...new Set(values.map(normalizeImageUrl)
    .filter(x => x && x !== normalizedExclude && /googleusercontent\\.com|\\.(?:png|jpe?g|webp)(?:[?#=]|$)/i.test(x)))].slice(0, 10);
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
    const { data: profile } = await client.from("profiles").select("role").eq("id", userData.user.id).maybeSingle();
    if (profile?.role !== "admin") return response({ success: false, error: "هذه العملية متاحة للمدير فقط." }, 403);
    const body = await req.json();
    if (typeof body.url !== "string") return response({ success: false, error: "رابط المتجر مطلوب." }, 400);
    const storeUrl = cleanUrl(body.url);
    let icon_url = "";
    let screenshots: string[] = [];
    if (storeUrl.hostname === "apps.apple.com") {
      const match = storeUrl.pathname.match(/id(\d+)/);
      if (!match) throw new Error("لم أتمكن من استخراج رقم التطبيق من رابط App Store.");
      const lookup = await fetch("https://itunes.apple.com/lookup?id=" + match[1]);
      if (!lookup.ok) throw new Error("تعذر الوصول إلى بيانات App Store.");
      const item = (await lookup.json()).results?.[0];
      if (!item) throw new Error("لم يتم العثور على التطبيق في App Store.");
      icon_url = item.artworkUrl512 || item.artworkUrl100 || "";
      screenshots = uniqueImages([...(item.screenshotUrls || []), ...(item.ipadScreenshotUrls || [])], icon_url);
    } else {
      const page = await fetch(storeUrl.toString(), { headers: { "User-Agent": "Mozilla/5.0 (compatible; SyrianAppsCatalog/1.0)" } });
      if (!page.ok) throw new Error("تعذر فتح صفحة التطبيق في Google Play.");
      const html = await page.text();
      const meta = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      icon_url = normalizeImageUrl(meta?.[1] || "");
      const raw = [...html.matchAll(/https?:\\?\/\\?\/play-lh\.googleusercontent\.com\\?\/[^"'\s<>\\]+/g)]
        .map(m => m[0].replace(/\\\//g, "/").replace(/\\u003d/g, "=").replace(/\\u0026/g, "&"));
      screenshots = uniqueImages(raw, icon_url).slice(0, 8);
    }
    if (!icon_url && !screenshots.length) throw new Error("لم أتمكن من استخراج صور من صفحة المتجر؛ قد لا تكون متاحة أو قد تكون الصفحة محجوبة.");
    return response({ success: true, icon_url, screenshots });
  } catch (error) {
    return response({ success: false, error: error instanceof Error ? error.message : "حدث خطأ أثناء جلب الصور." }, 400);
  }
});