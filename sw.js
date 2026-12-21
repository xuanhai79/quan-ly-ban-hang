// Service worker ban dien thoai: luu het app de mo duoc khi KHONG co mang.
// Mo app: tra ngay ban da luu, dong thoi tai ban moi ve cho lan mo sau.
const KHO = 'banhang-dt-baf1b512f0';
const LUU = ["./", "index.html", "cuc_bo.js", "ban_quyen.js", "manifest.webmanifest", "icons/apple-touch-icon.png", "icons/favicon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/logo.png", "icons/maskable-192.png", "icons/maskable-512.png"];
self.addEventListener('install', e => {
  // cache:'reload' = bo qua bo nho trinh duyet (GitHub Pages cho giu 10 phut) -> luon lay dung ban moi
  e.waitUntil(caches.open(KHO).then(c => c.addAll(LUU.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== KHO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const khoa = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(KHO).then(async c => {
    const cu = await c.match(khoa, {ignoreSearch: true});
    const url = e.request.mode === 'navigate' ? './' : e.request.url;
    const moi = fetch(url, {cache: 'no-cache'}).then(r => { if (r.ok) c.put(khoa, r.clone()); return r; }).catch(() => cu);
    return cu || moi;
  }));
});
