// Downloads fresh map data, rebuilds the map files and refuses results that look broken.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'map-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const save = (name, body) => fs.writeFileSync(path.join(dir, name), body);

async function get(url, options = {}) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { ...options, headers: { 'user-agent': 'stromlaget-map-refresh', ...options.headers }, signal: AbortSignal.timeout(200_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i === 5) throw new Error(`${url}: ${e.message}`);
      console.log(`${new URL(url).host}: ${e.message}, trying again`);
      await sleep((i + 1) * 30_000);
    }
  }
}

async function osm(name, query) {
  const body = await get('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:180];area["ISO3166-1"="SE"][admin_level=2]->.a;${query}` }) });
  if (!JSON.parse(body).elements.length) throw new Error(`${name}: empty answer`);
  save(`${name}.json`, body);
  await sleep(5000);
}

const raw = 'https://raw.githubusercontent.com';
for (const n of [1, 2, 3, 4]) save(`SE${n}.json`, await get(`${raw}/EnergieID/entsoe-py/master/entsoe/geo/geojson/SE_${n}.geojson`));
save('ne.json', await get(`${raw}/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson`));
save('lakes.json', await get(`${raw}/nvkelso/natural-earth-vector/master/geojson/ne_50m_lakes.geojson`));
save('SE.zip', await get('https://download.geonames.org/export/zip/SE.zip'));
save('postcodes.txt', execFileSync('unzip', ['-p', path.join(dir, 'SE.zip'), 'SE.txt'], { maxBuffer: 1e8 }));
await osm('lines', 'way["power"="line"]["voltage"~"400000|380000|220000"](area.a);out tags geom;');
await osm('plants', 'nwr["power"="plant"]["plant:output:electricity"](area.a);out tags center;');
await osm('turbines', 'node["generator:source"="wind"](area.a);out;');

const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const count = () => ({ lines: read('public/lines.json').features.length, plants: read('data/plants.json').length, turbines: read('public/turbines.json').turbines.length, places: read('public/places.json').length, sections: read('public/geo.json').sections.length });
const before = count();
execFileSync('node', ['tools/build-geo.mjs', dir], { stdio: 'inherit' });
const after = count();
console.log({ before, after });
const bad = Object.keys(before).filter((k) => after[k] < before[k] * 0.85);
const nuclear = read('data/plants.json').filter((p) => p.fuel === 'nuclear').map((p) => p.slug).sort().join();
if (nuclear !== 'forsmarks-karnkraftverk,oskarshamns-karnkraftverk,ringhals-karnkraftverk') bad.push('nuclear plants');
fs.rmSync(dir, { recursive: true });
if (bad.length) { console.error(`Not using this: ${bad.join(', ')} look wrong`); process.exit(1); }
