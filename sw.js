// V3 shell update: preserve existing offline copies.
// Reuse v1's scope-specific cache so existing concert copies survive the upgrade.
const CACHE='soc-offline-v1:'+new URL(self.registration.scope).pathname;
const FILES=['index.html','concert.json','poster.webp','manifest.webmanifest','icon-192.png','icon-512.png'];
const path=n=>new URL(n,self.registration.scope).href;
async function network(request,ms=2300){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(request,{cache:'no-store',signal:c.signal});if(!r.ok)throw Error('HTTP '+r.status);let body=await r.arrayBuffer(),headers=new Headers(r.headers);headers.delete('content-encoding');headers.delete('content-length');return new Response(body,{status:r.status,headers});}finally{clearTimeout(t);}}
async function update(request,key){const response=await network(request);if(key===path('concert.json')){const d=await response.clone().json();if(d.schema!==1||!Array.isArray(d.performances))throw Error('Invalid concert data');}const c=await caches.open(CACHE);await c.put(key,response.clone());return response;}
async function prime(){await Promise.allSettled(FILES.map(n=>update(path(n),path(n))));}
async function notify(){for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true}))client.postMessage({type:'CACHE_UPDATED'});}
self.addEventListener('install',event=>{event.waitUntil(prime().then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim().then(notify));});
self.addEventListener('message',event=>{if(event.data?.type==='PRIME_MISSING')event.waitUntil((async()=>{const c=await caches.open(CACHE);await Promise.allSettled(FILES.map(async n=>{if(!await c.match(path(n)))await update(path(n),path(n));}));await notify();})());});
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);if(url.hostname==='api.github.com')return; // Never intercept authenticated API requests.
 if(req.method!=='GET'||!url.href.startsWith(self.registration.scope)||url.origin!==self.location.origin)return;
 // Explicit refresh never returns stale data; the page validates before committing.
 if(url.searchParams.has('refresh')){event.respondWith(network(req,5000).catch(()=>Response.error()));return;}
 const name=req.mode==='navigate'?'index.html':FILES.find(n=>url.pathname===new URL(path(n)).pathname);if(!name)return;
 const key=path(name),cached=caches.open(CACHE).then(c=>c.match(key));
 const fresh=update(req,key).catch(()=>null);
 event.waitUntil(fresh.then(notify).catch(()=>{}));
 event.respondWith((async()=>{const hit=await cached;if(hit)return hit;const response=await fresh;return response||new Response('Offline copy unavailable. Reconnect and reload.',{status:503,headers:{'Content-Type':'text/plain'}});})());
});
