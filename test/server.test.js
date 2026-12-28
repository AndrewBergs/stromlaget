import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('pages and files are served even with every source down', async (t) => {
  const port = 20_000 + Math.floor(Math.random() * 20_000), base = `http://localhost:${port}`;
  const p = spawn(process.execPath, ['--import', './tools/no-network.mjs', 'server.js'], { cwd: root, env: { PATH: process.env.PATH, PORT: port, RECORD: '0', VERCEL_ENV: 'production' }, stdio: ['ignore', 'pipe', 'ignore'] });
  t.after(() => p.kill());
  await once(p.stdout, 'data');

  for (const path of ['/', '/en', '/oversikt', '/en/oversikt', '/kraftverk', '/kraftverk/forsmarks-karnkraftverk', '/snitten', '/elpris', '/elpris/orebro', '/en/elpris/umea', '/datakallor', '/om']) {
    const r = await fetch(base + path), html = await r.text();
    assert.equal(r.status, 200, path);
    assert.doesNotMatch(html.replace(/<script type="application\/json".*?<\/script>/gs, ''), /\bNaN\b|undefined|\[object/, path);
    for (const [, url] of html.matchAll(/(?:href|src)="(\/v\/[^"]+)"/g)) {
      const f = await fetch(base + url);
      assert.equal(f.status, 200, url);
      assert.match(f.headers.get('cache-control'), /immutable/, url);
    }
  }
  const home = await (await fetch(base)).text();
  assert.match(home, /js\/count\.js/);
  const image = home.match(/og:image" content="([^"]+)"/)[1];
  assert.equal((await fetch(image)).headers.get('content-type'), 'image/png');

  const sw = await fetch(`${base}/sw.js`);
  assert.deepEqual([sw.status, sw.headers.get('x-site')], [200, 'stromlaget']);
  assert.doesNotMatch(sw.headers.get('cache-control'), /immutable/);
  // A page from before a release still gets its files, but must not keep them.
  const old = await fetch(`${base}/v/0000000000/js/map.js`);
  assert.equal(old.status, 200);
  assert.doesNotMatch(old.headers.get('cache-control'), /immutable/);
  assert.equal((await fetch(`${base}/v/0000000000/../../server.js`)).status, 404);
  for (const path of ['/finns-inte', '/elpris/finns-inte', '/elpris/__proto__']) assert.equal((await fetch(base + path)).status, 404);
  for (const path of ['/%5Cexample.com/', '/%09/example.com/', '/%2F%2Fexample.com/', '/%0d%0aX-Bad:1/', '/om/']) {
    const r = await fetch(base + path, { redirect: 'manual' });
    assert.equal(r.status, 301, path);
    assert.equal(new URL(r.headers.get('location'), base).origin, base, path);
  }
  const facts = async (path) => JSON.parse((await (await fetch(base + path)).text()).match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? 'null');
  assert.equal((await facts('/')).name, 'Strömläget');
  assert.equal(await facts('/en'), null);
  for (const [path, all] of [['/elpris/orebro', '/elpris'], ['/en/elpris/umea', '/en/elpris'], ['/kraftverk/forsmarks-karnkraftverk', '/kraftverk']]) {
    assert.deepEqual((await facts(path)).itemListElement.map((x) => new URL(x.item).pathname), [all, path]);
  }
  const map = await (await fetch(`${base}/sitemap.xml`)).text();
  assert.match(map, /\/elpris\/orebro</);
});
