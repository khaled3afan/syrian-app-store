// Cache only the public offline notice. Never cache pages, APIs, account data,
// authentication callbacks, or download files.
const CACHE='syrian-store-offline-v1'
const offline=new URL('offline.html',self.registration.scope).href
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.add(offline)).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('syrian-store-offline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
})
self.addEventListener('fetch',event=>{
  if(new URL(event.request.url).search||event.request.method!=='GET'||event.request.mode!=='navigate'||!event.request.url.startsWith(self.registration.scope))return
  event.respondWith(fetch(event.request).catch(async()=>await caches.match(offline)||Response.error()))
})
