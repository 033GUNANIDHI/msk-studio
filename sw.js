/**
 * MSK STUDIO - Lightweight Network-First Service Worker (PWA)
 * Ensures live Supabase /api/* calls and deployments are never stuck on stale cache.
 */
const MSK_CACHE_NAME = "msk-studio-shell-v7";
const SHELL_ASSETS = [
    "./",
    "./index.html",
    "./css/style.css",
    "./css/animations.css",
    "./js/data.js",
    "./js/storage.js",
    "./js/main.js",
    "./assets/images/logo.jpg",
    "./assets/blender/hero-finale.webp",
    "./assets/blender/frame-wall-bg.webp",
    "./assets/blender/loops/loop-lens.webp",
    "./assets/blender/loops/loop-frame.webp",
    "./assets/blender/loops/loop-invite.webp"
];

self.addEventListener("install", (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(MSK_CACHE_NAME)
            .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys.filter((k) => k !== MSK_CACHE_NAME).map((k) => caches.delete(k))
            )
        ).then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const req = event.request;
    if (req.method !== "GET") return;

    const url = new URL(req.url);

    // Never intercept API routes, Supabase traffic, or dynamic studio-data.json
    if (
        url.pathname.startsWith("/api/") ||
        url.pathname.endsWith("studio-data.json") ||
        url.origin !== self.location.origin
    ) {
        return;
    }

    // Network-first so fresh deployments always win; fallback to cache offline
    event.respondWith(
        fetch(req)
            .then((networkRes) => {
                if (networkRes && networkRes.status === 200 && networkRes.type === "basic") {
                    const copy = networkRes.clone();
                    caches.open(MSK_CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
                }
                return networkRes;
            })
            .catch(() => caches.match(req))
    );
});
