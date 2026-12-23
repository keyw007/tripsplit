// 離線殼：App 檔案與 Firebase SDK 存在手機上，沒網路也能打開。
// App 檔案快取優先：訊號很弱（連得上但沒回應）時也能馬上打開。
// 新版靠 VERSION 改變觸發安裝，整組抓完才換，不會新舊檔案混在一起，所以改版一定要調高 VERSION。
// 帳目資料由 Firestore 自己的離線快取處理，這裡不攔截 Firestore 的連線。
const VERSION = 'tripsplit-v1.5.5';
const SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/help.js',
  './js/config.js',
  './js/firebase.js',
  './js/money.js',
  './js/parse.js',
  './js/store.js',
  './js/ai.js',
  './js/rates.js',
  './js/importer.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-512.png',
];
const SDK = 'https://www.gstatic.com/firebasejs/13.2.0/';
const SDK_FILES = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js', 'firebase-ai.js', 'firebase-app-check.js'].map((f) => SDK + f);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))); // 不用瀏覽器 HTTP 快取，避免存到舊檔
    // SDK 網址帶版本號、內容不會變：舊快取有就直接搬過來。抓不到不影響安裝，之後用到時會再快取
    await Promise.all(SDK_FILES.map(async (u) => {
      const old = await caches.match(u);
      if (old) await cache.put(u, old); else await cache.add(u).catch(() => null);
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isShell = url.origin === self.location.origin;
  const isSdk = url.href.startsWith('https://www.gstatic.com/firebasejs/');
  if (!isShell && !isSdk) return; // Firestore、登入、AI 等請求直接走網路
  if (url.searchParams.has('vcheck')) return; // 檢查更新：直接問伺服器，不經過快取

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    if (isSdk) {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    }
    // App 檔案：先用這一版的快取，沒有才走網路
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(req);
    } catch (err) {
      const index = req.mode === 'navigate' && await cache.match('./index.html');
      if (index) return index;
      throw err;
    }
  })());
});
