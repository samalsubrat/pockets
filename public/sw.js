/* Pocket service worker
 * - App shell: every screen's HTML is cached (network-first) so the app cold-starts offline.
 * - Static assets: cache-first (hashed by Next.js, safe to keep).
 * - API GETs: network-first with cached fallback ("last-loaded data").
 * - Offline entry queue: Background Sync flushes the IndexedDB outbox written by the app.
 * - Web Push: budget alerts and daily reminders.
 */
const VERSION = "v1";
const SHELL = `pocket-shell-${VERSION}`;
const STATIC = `pocket-static-${VERSION}`;
const DATA = `pocket-data-${VERSION}`;
const KEEP = [SHELL, STATIC, DATA];
const PRECACHE = ["/offline", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];
const NAV_TIMEOUT_MS = 4000;
const STATIC_MAX_ENTRIES = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(new Request(u, { cache: "reload" })))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("pocket-") && !KEEP.includes(k)).map((k) => caches.delete(k)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "WARM" && Array.isArray(msg.urls)) {
    event.waitUntil(warm(msg.urls));
  } else if (msg.type === "CLEAR") {
    event.waitUntil(Promise.all([caches.delete(SHELL), caches.delete(DATA)]));
  } else if (msg.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function warm(urls) {
  const cache = await caches.open(SHELL);
  await Promise.allSettled(
    urls.map(async (u) => {
      const res = await fetch(u, { credentials: "same-origin" });
      if (isCacheablePage(res)) await cache.put(u, res);
    }),
  );
}

function isCacheablePage(res) {
  return res && res.ok && !res.redirected && (res.headers.get("content-type") || "").includes("text/html");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/auth") || url.pathname === "/api/export" || url.pathname.startsWith("/api/cron")) return;

  // React Server Component payloads: network only. When offline we fail fast so Next.js
  // falls back to a full navigation, which the cached app shell below can serve.
  if (req.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) {
    event.respondWith(fetch(req).catch(() => Response.error()));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(navigate(event, url));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(?:woff2?|png|svg|ico)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(req));
    return;
  }

  if (url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirstData(req));
  }
});

async function navigate(event, url) {
  const cache = await caches.open(SHELL);
  const key = url.pathname;
  try {
    const preload = await event.preloadResponse;
    const res = preload || (await withTimeout(fetch(event.request), NAV_TIMEOUT_MS));
    if (isCacheablePage(res)) cache.put(key, res.clone());
    return res;
  } catch {
    const cached = (await cache.match(key, { ignoreSearch: true })) || (await caches.match(key, { ignoreSearch: true }));
    if (cached) return cached;
    const offline = await cache.match("/offline");
    return offline || new Response("You're offline", { status: 503, headers: { "Content-Type": "text/plain" } });
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    trim(cache, STATIC_MAX_ENTRIES);
  }
  return res;
}

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function networkFirstData(req) {
  const cache = await caches.open(DATA);
  try {
    const res = await fetch(req);
    if (res.ok) await cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req);
    if (hit) return hit;
    return new Response(JSON.stringify({ error: "offline" }), { status: 503, headers: { "Content-Type": "application/json" } });
  }
}

// ───────────── Background Sync: flush the offline outbox ─────────────

self.addEventListener("sync", (event) => {
  if (event.tag === "pocket-outbox") event.waitUntil(flushOutbox());
});

function idbOpen() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("pocket-outbox");
    r.onupgradeneeded = () => r.result.createObjectStore("ops");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function idbAll(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("ops", "readonly");
    const r = tx.objectStore("ops").getAll();
    r.onsuccess = () => resolve(r.result || []);
    r.onerror = () => reject(r.error);
  });
}

function idbDelete(db, keys) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("ops", "readwrite");
    const store = tx.objectStore("ops");
    keys.forEach((k) => store.delete(k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function flushOutbox() {
  const db = await idbOpen();
  const ops = (await idbAll(db)).sort((a, b) => a.ts - b.ts);
  if (!ops.length) return;
  for (let i = 0; i < ops.length; i += 100) {
    const batch = ops.slice(i, i + 100);
    const res = await fetch("/api/transactions/sync", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ops: batch }),
    });
    if (!res.ok) throw new Error(`sync ${res.status}`); // let the browser retry later; the page handles 400s
    const data = await res.json();
    await idbDelete(db, [...data.applied, ...data.failed.map((f) => f.opId)]);
  }
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  clients.forEach((c) => c.postMessage({ type: "OUTBOX_SYNCED" }));
}

// ───────────── Push ─────────────

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Pocket", body: event.data && event.data.text() };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Pocket", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag,
      renotify: Boolean(data.tag),
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of all) {
        if ("focus" in c) {
          await c.focus();
          if ("navigate" in c) await c.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
