// Guarda o app no aparelho para funcionar sem internet
var CACHE = 'cifrario-v2';
var FILES = ['./', 'index.html', 'config.js', 'firebase-sync.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function fromNet(req) {
  return fetch(req).then(function (r) {
    if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return r;
  });
}
self.addEventListener('fetch', function (e) {
  var req = e.request;
  // Só cuida dos arquivos do próprio app; login e banco de dados do Google passam direto
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  var big = /firebase-sync\.js$/.test(req.url);
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    if (big && hit) { fromNet(req).catch(function () {}); return hit; }
    // Demais arquivos: tenta a versão nova por até 3 s; sem internet, usa a guardada
    return new Promise(function (resolve) {
      var done = false;
      var t = setTimeout(function () { if (hit && !done) { done = true; resolve(hit); } }, 3000);
      fromNet(req).then(function (r) { if (!done) { done = true; clearTimeout(t); resolve(r); } })
        .catch(function () { if (!done) { done = true; clearTimeout(t); resolve(hit || caches.match('index.html')); } });
    });
  }));
});
