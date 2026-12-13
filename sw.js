/* 오프라인 캐시 — 앱(PWA) 설치 대비 최소 셸
   2026-11-27: cache-first → **network-first** 로 바꿈.
   예전 방식은 한 번 캐시되면 새 발행분이 영원히 안 보였다(새 섹션을 올려도 옛 화면이 뜸).
   이제는 항상 네트워크를 먼저 보고, 오프라인일 때만 캐시를 쓴다.
   v6 W2(2026-11-30): 실패 시 index.html 폴백은 **문서 이동(navigate)에만** 쓴다.
   예전에는 모든 GET 에 HTML 을 돌려줘 지연 로드 JSON(data/*.json)이 HTML 로 바뀌어 파싱 오류가 났다.
   data/*.json 은 network-first + 캐시, 둘 다 없으면 503 JSON 으로 끝낸다(HTML 금지). */
const CACHE = 'market-radar-detail-home-1';  // 트리 셸과 이전 브라우저 캐시가 섞이지 않게 갱신한다.
const ASSETS = ['./', './index.html', './desktop-dashboard.html', './home-responsive.css?v=1', './entity-action.css?v=1','./market-entity.js?v=1', './desktop-latest.css?v=3', './desktop-market-place.js?v=1', './noncommercial-home.css?v=2', './noncommercial-home.js?v=2', './styles.css', './app.js', './manifest.webmanifest',
                './data/core.json', './data/search.json', './data/board.json',
                './v3-original.css', './v3-desk.template.html', './v3-desk-view.js', './v3-desk-view.js?v=signals-20261213', './site-shared.js?v=1', './home-etf-overlap.css?v=1',
                './market-briefing.html', './market-entry.js?v=1', './market-summary.html', './market-detail.html', './public-session-reference.js?v=20261209-briefing', './public-collection-status.js?v=1',
                './v3-home.js?v=canonical-action-1', './v3-public-chart.js', './v3-runtime.js', './v3-public-data.js?v=canonical-action-1', './v3-tones.js', './vendor/react.js', './vendor/react-dom.js', './assets/v3-pretendard.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const isDoc = (req) => req.mode === 'navigate' || req.destination === 'document';
const isData = (url) => /\/data\/[^?#]*\.json(?:$|[?#])/.test(url);
const offline = () => new Response(JSON.stringify({ error: 'offline' }),
  { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(req).then((res) => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
    }
    return res;
  }).catch(() => caches.match(req).then((hit) => {
    if (hit) return hit;
    if (isDoc(req)) return caches.match('./index.html');
    if (isData(req.url)) return offline();
    return Response.error();
  })));
});
