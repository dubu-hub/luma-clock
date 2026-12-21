const CACHE = 'luma-clock-v13';
const files = ['./','./index.html','./style.css','./app.js','./digits.js','./layout.js','./island.js','./calendar.js','./countdown.js','./lights.js','./sound.js','./manifest.webmanifest',
  './assets/icon.svg','./assets/paper.png','./assets/apple-touch.png','./assets/icon-192.png','./assets/icon-512.png','./assets/blue-hour.mp3'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(store => store.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('luma-clock-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const request = e.request;
  if (request.method !== 'GET' || !files.some(file => new URL(file,self.registration.scope).href === request.url)) return;
  e.respondWith((async () => {
    const store = await caches.open(CACHE);
    const range = request.headers.get('range');
    try {
      const response = await fetch(request);
      if (response.status === 200 && !range) await store.put(request,response.clone());
      return response;
    } catch {
      const stored = await store.match(request.url);
      if (!stored) return Response.error();
      const match = range?.match(/^bytes=(\d+)-(\d*)$/);
      if (!match) return stored;
      const bytes = await stored.arrayBuffer();
      const start = Number(match[1]);
      const end = Math.min(Number(match[2] || bytes.byteLength-1),bytes.byteLength-1);
      if (start > end) return new Response(null,{status:416});
      return new Response(bytes.slice(start,end+1), {status:206, headers:{
        'Content-Type':stored.headers.get('Content-Type'), 'Content-Length':String(end-start+1),
        'Accept-Ranges':'bytes', 'Content-Range':`bytes ${start}-${end}/${bytes.byteLength}`
      }});
    }
  })());
});
