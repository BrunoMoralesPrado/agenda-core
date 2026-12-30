const CACHE_NAME = "agenda-core-shell-v1";

const PRECACHE_URLS = [
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png"
];

const OFFLINE_HTML = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>Sin conexión — Agenda Core</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f7f6f2;
      --card: #ffffff;
      --border: #e2e0d8;
      --ink: #141918;
      --muted: #4f5856;
      --spine: #1b4332;
      --marker: #c9a66b;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #121817;
        --card: #1a2220;
        --border: #2d3a37;
        --ink: #eef3f2;
        --muted: #b1bfbc;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      display: grid;
      place-items: center;
      padding: 1.5rem;
      background: var(--bg);
      color: var(--ink);
      font-family: system-ui, -apple-system, sans-serif;
    }
    main {
      max-width: 26rem;
      width: 100%;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 1rem;
      padding: 1.75rem;
    }
    .badge {
      display: inline-block;
      width: 2.5rem;
      height: 0.35rem;
      border-radius: 999px;
      background: var(--marker);
      margin-bottom: 1rem;
    }
    h1 {
      margin: 0 0 0.65rem;
      font-size: 1.35rem;
      line-height: 1.25;
    }
    p {
      margin: 0 0 1.25rem;
      color: var(--muted);
      font-size: 0.95rem;
      line-height: 1.55;
    }
    button {
      min-height: 48px;
      padding: 0.65rem 1.15rem;
      border-radius: 0.75rem;
      border: 0;
      background: var(--spine);
      color: #fcfbf8;
      font-size: 0.95rem;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <main>
    <span class="badge" aria-hidden="true"></span>
    <h1>No hay conexión a internet en este momento</h1>
    <p>Para mostrar horarios reales y evitar citas encimadas, Agenda Core necesita conectarse un instante. Revisa tu señal y vuelve a intentar.</p>
    <button type="button" onclick="window.location.reload()">Reintentar conexión</button>
  </main>
</body>
</html>`;

function isExcludedPath(pathname) {
  if (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/registro" ||
    pathname.startsWith("/registro/")
  ) {
    return true;
  }
  if (/^\/[^/]+\/admin(?:\/|$)/.test(pathname)) {
    return true;
  }
  return false;
}

function isStaticCacheableAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (isExcludedPath(url.pathname)) {
    return;
  }

  const acceptHeader = request.headers.get("accept") || "";
  if (acceptHeader.includes("text/event-stream")) {
    return;
  }

  if (isStaticCacheableAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached;
        }
        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const cloned = networkResponse.clone();
            void caches.open(CACHE_NAME).then((cache) => {
              void cache.put(request, cloned);
            });
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 200,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store"
            }
          })
      )
    );
  }
});
