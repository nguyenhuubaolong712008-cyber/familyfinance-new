const CACHE_NAME = 'finledger-pwa-v8';
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './icon-192.png',
    './icon-512.png'
];

const CDN_HOSTS = [
    'unpkg.com',
    'cdn.jsdelivr.net',
    'fonts.googleapis.com',
    'fonts.gstatic.com'
];

const BYPASS_HOSTS = [
    'firebaseio.com',
    'firebasedatabase.app',
    'generativelanguage.googleapis.com'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
    );
    self.skipWaiting();
});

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
    if (req.method !== 'GET') return;

    const url = new URL(req.url);

    // Không bao giờ cache các API dữ liệu realtime (Firebase, Gemini Vision)
    if (BYPASS_HOSTS.some((host) => url.hostname.includes(host))) {
        return;
    }

    // Navigation requests (bao gồm ?sms=..., ?action=scan, ?action=add...): Network-first, fallback về index.html trong cache
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res && res.status === 200) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
                    }
                    return res;
                })
                .catch(() => caches.match('./index.html'))
        );
        return;
    }

    // CDN assets (Lucide, Chart.js, Confetti, Tesseract OCR, Google Fonts): Stale-While-Revalidate
    if (CDN_HOSTS.some((host) => url.hostname.includes(host))) {
        event.respondWith(
            caches.match(req).then((cached) => {
                const networkFetch = fetch(req)
                    .then((res) => {
                        if (res && (res.status === 200 || res.type === 'opaque')) {
                            const copy = res.clone();
                            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                        }
                        return res;
                    })
                    .catch(() => cached);
                return cached || networkFetch;
            })
        );
        return;
    }

    // Same-origin static assets: Cache-first, fallback to network
    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(req).then((cached) => {
                return (
                    cached ||
                    fetch(req).then((res) => {
                        if (res && res.status === 200) {
                            const copy = res.clone();
                            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                        }
                        return res;
                    })
                );
            })
        );
    }
});
