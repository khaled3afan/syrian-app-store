const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fixture=[{id:'a1',name:'تطبيق تجريبي',slug:'sample-app',tagline:'خدمة سورية',description:'خدمة لإدارة الأموال',category_id:'c1',category:{id:'c1',slug:'finance',name_ar:'مال'},platform:'android',app_platforms:[{id:'p1',platform:'android',store_url:'https://example.invalid/store'}],is_featured:true,listing_source:'admin',created_at:'2026-01-01',status:'published'},{id:'a2',name:'محفظة تجريبية',slug:'sample-wallet',description:'وصف مالي',category_id:'c1',category:{id:'c1',slug:'finance',name_ar:'مال'},platform:'web',app_platforms:[{id:'p2',platform:'web',website_url:'https://example.invalid/'}],listing_source:'admin',created_at:'2026-01-02',status:'published'}];
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:360,height:800},isMobile:true,hasTouch:true,deviceScaleFactor:1,colorScheme:'dark',userAgent:'Mozilla/5.0 Android Mobile'});
const page=await context.newPage(),errors=[];
page.setDefaultTimeout(15000);
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',async route=>{
 const u=new URL(route.request().url());
 if(u.hostname==='127.0.0.1')return route.continue();
 if(u.hostname!=='fixture.invalid')return route.abort();
 const table=u.pathname.split('/').pop();
 let data=table==='apps'?fixture:table==='categories'?[{id:'c1',slug:'finance',name_ar:'مال',is_active:true,icon:'💳'}]:table==='store_home_settings'?{config:{}}:table==='app_categories'?[{app_id:'a1',category_id:'c1'},{app_id:'a2',category_id:'c1'}]:[];
 if(table==='apps'&&u.searchParams.has('slug'))data={...fixture.find(x=>'eq.'+x.slug===u.searchParams.get('slug')),app_download_sources:[],app_screenshots:[],app_versions:[],app_tags:[],related_app_ids:['a2']};
 await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,OPTIONS'},body:JSON.stringify(data)});
});
await page.goto('http://127.0.0.1:5175/syrian-app-store/#/');
await page.getByRole('heading',{name:'تطبيق تجريبي'}).waitFor();
assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
const input=page.getByRole('combobox',{name:'البحث',exact:true});
await input.fill('تجريبي');await page.getByRole('option',{name:'تطبيق تجريبي'}).waitFor();
assert.equal(await page.getByRole('listbox').getByRole('option').count(),2);
await input.fill('الأموال');assert.equal(await page.getByRole('listbox').getByRole('option').count(),0);
await page.getByRole('button',{name:'بحث',exact:true}).click();
await page.getByRole('heading',{name:'جميع التطبيقات'}).waitFor();
await page.getByRole('button',{name:'معاينة تطبيق تجريبي'}).click();
await page.getByRole('dialog').waitFor();assert.equal(await page.getByRole('dialog').getByRole('heading').textContent(),'تطبيق تجريبي');
await page.screenshot({path:'/tmp/store-mobile-preview.png'});
await page.getByRole('button',{name:'إغلاق المعاينة'}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
assert.equal(await page.getByRole('combobox',{name:'بحث في جميع التطبيقات'}).inputValue(),'الأموال');
await page.getByRole('button',{name:'معاينة تطبيق تجريبي'}).click();await page.getByRole('link',{name:'التفاصيل ومصادر التنزيل'}).click();await page.getByRole('heading',{name:'تطبيق تجريبي',exact:true}).waitFor();
assert.equal(await page.getByRole('heading',{name:'تطبيقات مشابهة'}).count(),1);
await page.getByRole('link',{name:'العودة للدليل'}).click();
assert.equal(await page.getByRole('combobox',{name:'بحث في جميع التطبيقات'}).inputValue(),'الأموال');
await page.locator('.theme-control summary').click();await page.getByRole('radio',{name:'فاتح'}).check();assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
await page.reload();await page.getByRole('heading',{name:'جميع التطبيقات'}).waitFor();assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
await page.locator('.theme-control summary').click();await page.getByRole('radio',{name:'داكن'}).check();
await page.goto('http://127.0.0.1:5175/syrian-app-store/#/');
await page.getByRole('heading',{name:'تطبيق تجريبي'}).waitFor();
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
await page.screenshot({path:'/tmp/store-mobile-home.png',fullPage:true});
await page.setViewportSize({width:1280,height:900});
await page.screenshot({path:'/tmp/store-desktop-home.png',fullPage:true});
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
// Actual Chromium Canvas and WebP encoding, not a mocked canvas.
const media=await page.evaluate(async()=>{
 const {compressImagePreview}=await import('/syrian-app-store/src/features/imageMedia.js');
 const canvas=document.createElement('canvas');canvas.width=1800;canvas.height=1200;
 const ctx=canvas.getContext('2d'),gradient=ctx.createLinearGradient(0,0,1800,1200);
 gradient.addColorStop(0,'#132d50');gradient.addColorStop(1,'#f7b82d');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,1800,1200);
 for(let i=0;i<180;i++){ctx.fillStyle='hsla('+(i*37%360)+',75%,55%,0.65)';ctx.fillRect(i*71%1700,i*43%1100,100,100)}
 const original=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))).join(',');
 const before=await digest(original),results=[];
 for(const kind of ['icon','screenshot']){
   const preview=await compressImagePreview(original,kind),decoded=await createImageBitmap(preview);
   results.push({kind,type:preview.type,size:preview.size,width:decoded.width,height:decoded.height});
   decoded.close();
 }
 return {results,originalUnchanged:before===await digest(original)};
});
assert.equal(media.originalUnchanged,true);
for(const result of media.results){
 const [edge,bytes]=result.kind==='icon'?[256,90000]:[1280,350000];
 assert.equal(result.type,'image/webp');assert.ok(result.size>0&&result.size<=bytes);
 assert.ok(Math.max(result.width,result.height)<=edge);assert.ok(Math.abs(result.width/result.height-1.5)<0.02);
}
console.log('Actual Chromium Canvas WebP compression and original-byte integrity passed',media.results);
assert.deepEqual(errors,[]);
await browser.close();console.log('Synthetic Chromium: mobile/desktop dark/light, suggestions, full search, preview, detail/return, related, persistence and overflow passed');
})().catch(e=>{console.error(e);process.exit(1)});
