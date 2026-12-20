// Deliberately network-only. A rollback must never be masked by a cached bundle.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>new Response('Yoteliq　オフラインです。接続を確認して再読み込みしてください。',{headers:{'Content-Type':'text/plain;charset=utf-8'}})))
})
self.addEventListener('push',e=>e.waitUntil((async()=>{
 const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true})
 for(const c of clients)c.postMessage('yq-refresh')
 await self.registration.showNotification('Yoteliq',{body:'新しいお知らせがあります。ログインして確認してください。',icon:'/icon192.png',tag:'yoteliq'})
})()))
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 e.waitUntil((async()=>{
  const [client]=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  if(client){await client.focus();client.postMessage('yq-open')}
  else await self.clients.openWindow('/?inbox=1')
 })())
})
