// Shows the last saved copy of a page at once while the server is waking up or the network is gone.
// Only the pages below and the files they link to are kept, and only in the visitor's own browser.
const CACHE = 'saved-2';
const PAGES = new Set(['/', '/en', '/oversikt', '/en/oversikt']);
const WAIT = 2500;

addEventListener('install', () => skipWaiting());
addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await clients.claim();
})()));

const versionOf = (text) => text.match(/\/v\/([A-Za-z0-9]+)\//)?.[1];

async function keep(path, response) {
  const cache = await caches.open(CACHE), version = versionOf(await response.clone().text());
  if (!version) return;
  // Files from an older release, and pages that need them, go together.
  const old = (await cache.keys()).map((r) => new URL(r.url).pathname).filter((p) => versionOf(p) && versionOf(p) !== version);
  if (old.length) for (const r of await cache.keys()) if (versionOf(new URL(r.url).pathname) !== version) await cache.delete(r);
  await cache.put(path, response);
}

/** A saved page, if the files it starts from are saved too. Without them it would run a newer release's scripts. */
async function copyOf(path) {
  const cache = await caches.open(CACHE), copy = await cache.match(path);
  if (!copy) return undefined;
  const files = new Set([...(await copy.clone().text()).matchAll(/(?:src|stylesheet" href)="(\/v\/[^"]+)"/g)].map((m) => m[1]));
  for (const f of files) if (!(await cache.match(f))) return undefined;
  return copy;
}

async function page(event, path) {
  const answer = fetch(event.request).then((r) => {
    const ours = r.ok && r.headers.get('x-site') === 'stromlaget';
    if (ours) event.waitUntil(keep(path, r.clone()));
    return { r, ours };
  });
  const saved = await copyOf(path);
  if (!saved) return (await answer).r;
  const late = new Promise((done) => setTimeout(done, WAIT, { r: saved }));
  return Promise.race([answer.then((a) => (a.ours ? a : { r: saved })), late]).then((a) => a.r, () => saved);
}

async function file(event, path) {
  const cache = await caches.open(CACHE), hit = await cache.match(path);
  if (hit) return hit;
  const r = await fetch(event.request);
  if (r.ok && r.headers.get('cache-control')?.includes('immutable')) event.waitUntil(cache.put(path, r.clone()));
  return r;
}

addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate' && PAGES.has(url.pathname)) e.respondWith(page(e, url.pathname));
  else if (versionOf(url.pathname)) e.respondWith(file(e, url.pathname));
});
