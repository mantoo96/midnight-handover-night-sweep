const BUILD = {"version":"d3398cd3eb0895765810df0e","files":{"index.html":"sha256-RDpMm+FW3qfPMMOUCNd52L30K/OXhNuuNsbJW1Mk5EQ=","assets/index-BmnkRgmM.js":"sha256-XkebwoyIGHonptL0NoriTF+Ho4OOiEooqNqdYps1b/c=","assets/style-DbsgC-nU.css":"sha256-tciYU61silImX30ZQoMb0bccPFTwy4RnS6nz5sxdigA="}};
// The build prepends BUILD: the version and SHA-256 integrity of the hosted HTML, JS and CSS.
const scope = self.registration.scope;
const prefix = 'midnight-handover/verified/' + encodeURIComponent(scope) + '/';
const cacheName = prefix + BUILD.version;
const entry = new URL('index.html', scope).href;
const files = new Map(Object.entries(BUILD.files).map(([path, hash]) => [new URL(path, scope).href, hash]));
const NAVIGATION_WAIT_MS = 2000;
const mediaType = response => (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
const jsTypes = new Set(['text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript', 'application/x-javascript']);

async function verifyFile(url, integrity) {
  const response = await fetch(url, { integrity, cache: 'reload', redirect: 'error' });
  const type = mediaType(response);
  const usable = url === entry ? type === 'text/html' : url.endsWith('.css') ? type === 'text/css'
    : url.endsWith('.js') && jsTypes.has(type);
  if (response.status !== 200 || !usable) throw new Error('Unusable game resource: ' + url);
  return [url, response];
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Validate real responses exactly once, before writing even the first entry.
    const verified = await Promise.all(Array.from(files, ([url, hash]) => verifyFile(url, hash)));
    const existed = await caches.has(cacheName);
    const cache = await caches.open(cacheName);
    try {
      for (const [url, response] of verified) await cache.put(url, response);
    } catch (error) {
      if (!existed) await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // An update activates after the previous worker's clients leave. Keep their assets until then.
    const old = (await caches.keys()).filter(name =>
      (name.startsWith(prefix) && name !== cacheName) || name === 'midnight-handover/page/' + scope);
    await Promise.all(old.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function matchesEntry(response) {
  if (response.status !== 200 || mediaType(response) !== 'text/html') return false;
  const bytes = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  return 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(bytes))) === files.get(entry);
}

const cached = url => caches.match(url, { cacheName }).catch(() => undefined);

async function navigate(request) {
  const lastGood = await cached(entry);
  const controller = new AbortController();
  let timer;
  const network = async () => {
    const response = await fetch(request, { signal: controller.signal });
    // Pass explicit redirects and known denials immediately, without waiting for their body.
    if (response.redirected || (!response.ok && response.status < 500) || !lastGood) return response;
    return await matchesEntry(response) ? response : lastGood;
  };
  try {
    if (!lastGood) return await network();
    const deadline = new Promise(resolve => {
      timer = setTimeout(() => { resolve(lastGood); controller.abort(); }, NAVIGATION_WAIT_MS);
    });
    // Bound both waiting for headers and reading a response that never finishes.
    return await Promise.race([network(), deadline]);
  } catch (error) {
    if (lastGood) return lastGood;
    throw error;
  } finally { clearTimeout(timer); }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  if (request.mode === 'navigate' && (url.href === scope || url.href === entry)) {
    event.respondWith(navigate(request));
  } else if (url.href !== entry && files.has(url.href)) {
    event.respondWith(cached(url.href).then(hit => hit || fetch(request)));
  }
});
