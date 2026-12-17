// Server-rendered pages. Every page has its own H1 and real text before any script runs.
import { COLORS, FUELS, SITE, TEXT, ZONES, formatters, fuelKey, href, liveText, summary } from '../public/js/i18n.js';
import { outagesFor } from './derive.js';
import { PLANTS } from './sources.js';
import { ABOUT, ARTICLE } from './prose.js';

const bySlug = new Map(PLANTS.map((p) => [p.slug, p]));

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const json = (id, v) => `<script type="application/json" id="${id}">${JSON.stringify(v).replace(/</g, '\\u003c')}</script>`;
const NAV = [['map', '/'], ['dash', '/oversikt'], ['plants', '/kraftverk'], ['article', '/snitten'], ['about', '/om']];

function shell({ lang, path, title, desc, body, scripts = [], styles = [], cls = '', preload = [], origin, asset, code = 200, data = '' }) {
  const T = TEXT[lang], other = lang === 'sv' ? 'en' : 'sv';
  const found = code === 200;
  const full = path === '/' ? `${SITE}: ${title}` : `${title} | ${SITE}`;
  const top = path.startsWith('/kraftverk') ? '/kraftverk' : path;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#0a1a1f">
<link rel="icon" href="${asset('/icon.svg')}" type="image/svg+xml">
<link rel="preload" href="${asset('/vendor/grotesk.woff2')}" as="font" type="font/woff2" crossorigin>
${preload.map((u) => `<link rel="preload" href="${asset(u)}" as="fetch" crossorigin>`).join('\n')}
${found ? `<link rel="canonical" href="${origin}${href(lang, path)}">
<link rel="alternate" hreflang="sv" href="${origin}${href('sv', path)}">
<link rel="alternate" hreflang="en" href="${origin}${href('en', path)}">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${origin}${href(lang, path)}">
<meta property="og:image" content="${origin}/share-${lang}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">` : '<meta name="robots" content="noindex">'}
${styles.map((s) => `<link rel="stylesheet" href="${asset(s)}">`).join('\n')}
<link rel="stylesheet" href="${asset('/site.css')}">
</head>
<body class="${cls}">
<a class="skip" href="#main">${T.skip}</a>
<header class="top">
  <a class="word" href="${href(lang, '/')}"><svg viewBox="0 0 12 28" width="10" height="23" aria-hidden="true"><path d="M7 1 2 9l4 4-3 6 4 3-1 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>${SITE}</a>
  <nav aria-label="${lang === 'sv' ? 'Huvudmeny' : 'Main'}">${NAV.map(([k, p]) => `<a href="${href(lang, p)}"${p === top && found ? ' aria-current="page"' : ''}>${T.nav[k]}</a>`).join('')}</nav>
  <a class="lang" href="${href(other, found ? path : '/')}" hreflang="${other}" lang="${other}">${other === 'en' ? 'English' : 'Svenska'}</a>
</header>
${body}
${data}
${scripts.map((s) => `<script ${s.endsWith('maplibre.js') ? 'defer' : 'type="module"'} src="${asset(s)}"></script>`).join('\n')}
</body>
</html>`;
}

const footer = (lang) => `<footer class="foot"><p>${TEXT[lang].foot}</p><p><a href="${href(lang, '/datakallor')}">${TEXT[lang].nav.status}</a> <a href="${href(lang, '/om')}">${TEXT[lang].nav.about}</a></p></footer>`;

function outageList(list, lang) {
  const T = TEXT[lang], f = formatters(lang);
  if (!list) return `<p>${T.unavailable}</p>`;
  if (!list.length) return `<p>${T.noOutage}</p>`;
  return `<ul class="outs">${list.map((o) => `<li><b>${esc(o.unit)}</b> ${esc(T.outUntil(f.power(o.unavailable), `${f.day(o.until)} ${f.time(o.until)}`))}, ${o.planned ? T.planned : T.unplanned}</li>`).join('')}</ul>`;
}

function mapPage(ctx, snap, lang) {
  const T = TEXT[lang], f = formatters(lang), s = summary(snap, lang);
  const mix = s.mix ?? FUELS.map((key) => ({ key, mw: 0, share: 0 }));
  const body = `<main id="main" class="stage">
<section class="read">
  <h1 id="headline">${esc(s.headline[0])}<em style="color:${COLORS[s.top] ?? 'inherit'}">${esc(s.headline[1])}</em></h1>
  <p class="lead"><span id="detail">${esc(s.detail)}</span> <span id="gap">${esc(s.gap ?? '')}</span></p>
  <section class="block"><h2>${T.mix}</h2>
    <div class="bar" id="bar" aria-hidden="true">${mix.map((m) => `<i data-k="${m.key}" style="flex-grow:${m.share.toFixed(2)};background:${COLORS[m.key]}"></i>`).join('')}</div>
    <ul class="rows" id="mix">${mix.map((m) => `<li data-k="${m.key}"><i style="background:${COLORS[m.key]}"></i><span>${T.fuel[m.key]}</span><b>${s.mix ? f.power(m.mw) : '–'}</b><small>${s.mix ? f.pct(m.share) : ''}</small></li>`).join('')}</ul>
    <p class="note" id="mix-at">${s.at ? T.mixAt(f.time(s.at)) : T.unavailable}</p>
    <p class="co2"><span>${T.carbon}</span> <b id="carbon">${esc(s.carbon ?? T.unavailable)}</b></p>
  </section>
  <section class="block" id="place"><h2>${T.place.title}</h2>
    <form id="place-form"><label for="place-in">${T.place.label}</label><div class="field"><input id="place-in" list="place-list" autocomplete="off" spellcheck="false"><button type="submit">${T.place.go}</button></div><datalist id="place-list"></datalist></form>
    <label class="check"><input type="checkbox" class="pay"> ${T.pay}</label>
    <div id="place-out"></div>
  </section>
  <section class="block"><h2 id="price-h">${T.price}</h2>
    <ul class="rows prices" id="prices">${Object.entries(ZONES).map(([z, city]) => `<li data-z="${z}"><i></i><span>${city} <small>${z}</small></span><b>${s.prices?.[z] != null ? f.ore(s.prices[z]) : '–'}</b><em>${s.usual[z] ?? ''}</em></li>`).join('')}</ul>
    <label class="check"><input type="checkbox" class="pay"> ${T.pay}</label>
    <p class="note"><span id="price-note">${T.priceNote}</span> <span id="usual-note">${snap.usual ? T.usualNote(snap.usual.days) : ''}</span></p>
  </section>
  <section class="block"><h2>${T.frequency}</h2>
    <p class="hz"><b id="hz">–</b> Hz</p><div id="hz-line" class="plot"></div>
    <p class="note"><span id="hz-word"></span> ${T.frequencyNote}</p>
  </section>
  <section class="block"><h2>${T.cables}</h2>
    <ul class="rows" id="cables">${snap.flows ? Object.entries(snap.flows.countries).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([c, mw]) => `<li><span>${T.country[c]}</span><b>${mw ? f.power(mw) : '0 MW'}</b><small>${mw ? (mw > 0 ? T.exportWord : T.importWord) : ''}</small></li>`).join('') : `<li>${T.unavailable}</li>`}</ul>
  </section>
  <section class="block"><h2>${T.cuts}</h2><p id="cuts">${esc(s.cuts ?? T.unavailable)}</p><p class="note" id="cuts-note">${esc(s.cutsNote ?? '')}</p></section>
  ${footer(lang)}
</section>
<section class="mapwrap" aria-label="${T.mapLabel}">
  <div id="map"></div>
  <div class="tools"><div class="seg"><button type="button" id="wind" aria-pressed="false">${T.windLayer}</button><button type="button" id="cutsbtn" aria-pressed="false">${T.cutsLayer}</button><button type="button" id="replaybtn" aria-pressed="false">${T.replay.open}</button></div><div class="seg"><button type="button" id="reset">${T.reset}</button><select id="find" aria-label="${T.find}"><option value="">${T.find}</option>${FUELS.map((k) => `<optgroup label="${T.fuel[k]}">${PLANTS.filter((p) => fuelKey(p.fuel) === k).sort((a, b) => a.name.localeCompare(b.name, 'sv')).map((p) => `<option value="${p.slug}">${esc(p.name)}</option>`).join('')}</optgroup>`).join('')}</select></div></div>
  <aside id="card" aria-live="polite" hidden></aside>
  <form id="replay" hidden>
    <button type="button" id="re-play">${T.replay.play}</button>
    <label><span>${T.replay.day}</span><input type="date" id="re-day" min="${ctx.firstDay}"></label>
    <label class="scrub"><span>${T.replay.time}</span><input type="range" id="re-time" min="0" max="95" value="0"></label>
    <output id="re-at" for="re-time"></output>
    <button type="button" id="re-live">${T.replay.live}</button>
    <button type="button" id="re-share">${T.share.button}</button>
    <p class="note" id="re-note" role="status"></p>
  </form>
</section>
</main>`;
  return shell({ ...ctx, lang, path: '/', title: T.title, desc: T.desc, body, cls: 'is-map', styles: ['/vendor/maplibre.css'], scripts: ['/vendor/maplibre.js', '/js/map.js'], preload: ['/geo.json'],
    data: json('snap', { ...snap, production: snap.production?.slice(-1) ?? null }) + json('plants', PLANTS.map((p) => ({ ...p, fuel: fuelKey(p.fuel), outages: snap.outages ? outagesFor(p, snap.outages) : null }))) });
}

function dashPage(ctx, snap, freq, areas, lang) {
  const T = TEXT[lang], D = T.dash, f = formatters(lang), s = summary(snap, lang);
  const used = snap.production?.findLast((p) => p.use !== null);
  const last = snap.production?.at(-1);
  const tile = (label, value, sub) => `<div class="tile"><h3>${label}</h3><p class="fig">${value}</p><p class="note">${sub}</p></div>`;
  const chart = (id, title, sub, note = '') => `<section class="chart" id="${id}"><h3>${title}</h3><p class="note">${sub}</p><div class="plot"></div>${note ? `<p class="note">${note}</p>` : ''}<details><summary>${D.table}</summary><div class="tbl"></div></details></section>`;
  const body = `<main id="main" class="page wide">
<h1>${D.title}</h1>
<p class="lead">${esc([s.detail, s.gap].filter(Boolean).join(' '))}</p>
<div class="tiles">
${tile(D.produced, last ? f.power(last.total) : '–', last ? D.at(f.time(last.t)) : T.unavailable)}
${tile(D.used, used ? f.power(used.use) : '–', used ? D.at(f.time(used.t)) : T.unavailable)}
${tile(D.net, snap.flows ? `${snap.flows.netExport < 0 ? '−' : ''}${f.power(snap.flows.netExport)}` : '–', snap.flows ? D.at(f.time(snap.flows.asOf)) : T.unavailable)}
${tile(T.carbon, s.carbonG !== null ? `${f.num(s.carbonG)} g/kWh` : '–', s.carbonG === null ? T.unavailable : s.carbonForecast ? `${D.now}, ${D.fc}` : D.now)}
</div>
${chart('c-supply', D.supply, D.supplySub)}
${chart('c-price', D.priceT, D.priceSub)}
${chart('c-areas', T.areasT, areas ? T.areasSub(f.day(Date.parse(`${areas.day}T12:00:00Z`))) : '')}
<div class="two">${chart('c-net', D.netT, D.netSub, D.netLag)}${chart('c-freq', D.freqT, D.freqSub)}</div>
${chart('c-carbon', D.carbonT, D.carbonSub)}
${chart('c-cables', D.cablesT, D.cablesSub)}
${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/oversikt', title: D.title, desc: D.desc, body, scripts: ['/js/dash.js'], data: json('snap', snap) + json('freq', freq) + json('areas', areas) });
}

function plantsPage(ctx, snap, lang) {
  const T = TEXT[lang], P = T.plants, f = formatters(lang);
  const groups = FUELS.map((k) => [k, PLANTS.filter((p) => fuelKey(p.fuel) === k)]);
  const state = (p) => {
    if (!snap.outages) return '–';
    const out = outagesFor(p, snap.outages).reduce((n, o) => n + o.unavailable, 0);
    return out ? `<b>−${f.power(out)}</b>` : P.full;
  };
  const body = `<main id="main" class="page">
<h1>${P.title}</h1><p class="lead">${P.count(PLANTS.length)} ${T.noLive}</p>
${groups.map(([k, list]) => `<section><h2><i class="key" style="background:${COLORS[k]}"></i>${T.fuel[k]}</h2>
<div class="scroll"><table class="plants"><thead><tr><th scope="col">${P.name}</th><th scope="col" class="n">${T.capacity}</th><th scope="col">${T.area}</th><th scope="col">${T.outNow}</th></tr></thead><tbody>
${list.map((p) => `<tr><th scope="row"><a href="${href(lang, `/kraftverk/${p.slug}`)}">${esc(p.name)}</a></th><td class="n">${f.num(p.mw)} MW</td><td>${p.zone}</td><td>${state(p)}</td></tr>`).join('\n')}
</tbody></table></div></section>`).join('\n')}
${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/kraftverk', title: P.title, desc: P.desc, body });
}

function plantPage(ctx, snap, p, lang) {
  const T = TEXT[lang], f = formatters(lang), k = fuelKey(p.fuel);
  const live = liveText(snap.nuclear?.[p.slug], lang);
  const near = PLANTS.filter((q) => q !== p && q.zone === p.zone && fuelKey(q.fuel) === k).slice(0, 6);
  const body = `<main id="main" class="page">
<p class="crumb"><a href="${href(lang, '/kraftverk')}">${T.plant.all}</a></p>
<h1>${esc(p.name)}</h1>
<div><p class="note">${T.capacity}</p><p class="fig">${f.num(p.mw)} MW</p></div>
${live ? `<p class="lead">${live}</p>` : ''}
<dl class="facts"><div><dt>${T.source}</dt><dd><i class="key" style="background:${COLORS[k]}"></i>${T.fuelShort[k]}</dd></div><div><dt>${T.area}</dt><dd>${p.zone} ${ZONES[p.zone]}</dd></div>${p.operator ? `<div><dt>${T.operator}</dt><dd>${esc(p.operator)}</dd></div>` : ''}</dl>
<section><h2>${T.outNow}</h2>${outageList(snap.outages && outagesFor(p, snap.outages), lang)}${k === 'nuclear' ? '' : `<p class="note">${T.noLive}</p>`}</section>
<p><a class="btn" href="${href(lang, '/')}#${p.slug}">${T.plant.onMap}</a></p>
${near.length ? `<section><h2>${T.fuel[k]}, ${p.zone}</h2><ul class="links">${near.map((q) => `<li><a href="${href(lang, `/kraftverk/${q.slug}`)}">${esc(q.name)}</a> <small>${f.num(q.mw)} MW</small></li>`).join('')}</ul></section>` : ''}
${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: `/kraftverk/${p.slug}`, title: `${p.name}, ${f.num(p.mw)} MW`, desc: T.plant.desc(p), body });
}

function statusPage(ctx, rows, lang) {
  const T = TEXT[lang], S = T.status, f = formatters(lang);
  const bad = rows.filter((r) => r.state !== 'ok').length;
  const mark = { ok: ['●', S.ok], late: ['▲', S.lateS], down: ['✕', S.down] };
  const body = `<main id="main" class="page"><h1>${bad ? S.some(bad, rows.length) : S.allOk}</h1>
<div class="scroll"><table><thead><tr><th scope="col">${S.data}</th><th scope="col">${S.source}</th><th scope="col">${S.state}</th><th scope="col" class="n">${S.newest}</th></tr></thead><tbody>
${rows.map((r) => `<tr><th scope="row">${S.names[r.key]}</th><td><a href="${r.url}" rel="noopener">${r.name}</a></td><td class="st-${r.state}"><span aria-hidden="true">${mark[r.state][0]}</span> ${mark[r.state][1]}</td><td class="n">${r.asOf ? f.time(r.asOf) : '–'}</td></tr>`).join('')}
</tbody></table></div>${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/datakallor', title: S.title, desc: S.desc, body });
}

const prose = (ctx, doc, path, lang) => shell({ ...ctx, lang, path, title: doc[lang].title, desc: doc[lang].desc, body: `<main id="main" class="page prose"><h1>${doc[lang].title}</h1>${doc[lang].html}${footer(lang)}</main>` });

function notFound(ctx, lang) {
  const N = TEXT[lang].notFound;
  return { code: 404, body: shell({ ...ctx, code: 404, lang, path: '/404', title: N.title, desc: N.body, body: `<main id="main" class="page"><h1>${N.title}</h1><p class="lead">${N.body}</p><p><a class="btn" href="${href(lang, '/')}">${N.back}</a></p></main>` }) };
}

const STATIC = ['/', '/oversikt', '/kraftverk', '/snitten', '/datakallor', '/om'];

export async function render(url, { origin, asset, snapshot, frequency, status, areas, firstDay }) {
  const ctx = { origin, asset, firstDay };
  if (url === '/robots.txt') return { code: 200, type: 'text/plain; charset=utf-8', body: `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n` };
  if (url === '/sitemap.xml') {
    const paths = [...STATIC, ...PLANTS.map((p) => `/kraftverk/${p.slug}`)];
    return { code: 200, type: 'application/xml; charset=utf-8', body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['sv', 'en'].flatMap((l) => paths.map((p) => `<url><loc>${origin}${href(l, p)}</loc></url>`)).join('\n')}\n</urlset>` };
  }
  if (url.length > 1 && url.endsWith('/')) return { redirect: `/${url.replace(/^\/+|\/+$/g, '')}` };
  const lang = url === '/en' || url.startsWith('/en/') ? 'en' : 'sv';
  const path = lang === 'en' ? url.slice(3) || '/' : url;
  const ok = (body) => ({ code: 200, body });

  if (path === '/snitten') return ok(prose(ctx, ARTICLE, path, lang));
  if (path === '/om') return ok(prose(ctx, ABOUT, path, lang));
  if (path === '/datakallor') return ok(statusPage(ctx, await status(), lang));
  const plant = path.startsWith('/kraftverk/') ? bySlug.get(path.slice(11)) : null;
  if (!plant && !['/', '/oversikt', '/kraftverk'].includes(path)) return notFound(ctx, lang);
  const snap = await snapshot();
  if (plant) return ok(plantPage(ctx, snap, plant, lang));
  if (path === '/kraftverk') return ok(plantsPage(ctx, snap, lang));
  if (path === '/oversikt') return ok(dashPage(ctx, snap, await frequency(), await areas(), lang));
  return ok(mapPage(ctx, snap, lang));
}
