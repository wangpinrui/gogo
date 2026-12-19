const CACHE_NAME = 'jp27-adventure-v11';
const APP_SHELL = [
  './',
  './index.html',
  './icon.JPEG'
];

// 安裝時快取核心頁面與圖示，並立即跳過等待
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// 啟用時自動清除所有舊版快取，並立即接管所有分頁
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // 只處理 GET 請求
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1. 外部 API 與第三方資源直接走網路，不快取（避免幹擾 Gemini API、天氣、匯率、翻譯）
  if (url.origin !== self.location.origin) {
    return;
  }

  // 2. HTML 頁面（導航請求或 index.html）：採用 Network First（優先抓最新，斷網才用快取）
  const isHtml =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.html');

  if (isHtml) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // 3. 其他同源靜態檔案：Cache First（先讀快取，沒快取才抓網路並存起來）
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
