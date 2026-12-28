// Server-rendered pages. Every page has its own H1 and real text before any script runs.
import fs from 'node:fs';
import { COLORS, FUELS, SITE, TEXT, ZONES, formatters, fuelKey, href, liveText, summary } from '../public/js/i18n.js';
import { ICON, LATE, agoText, cutFlow, kpis, levelHtml, priceLegend, stamp, tomorrowHtml } from '../public/js/parts.js';
import { kmBetween } from '../public/js/stretch.js';
import { townParts } from '../public/js/town.js';
import { TOWNS, slugOf } from '../public/js/towns.js';
import { against, priceColor } from '../public/js/price.js';
import { outagesFor } from './derive.js';
import { PLANTS } from './sources.js';
import { ABOUT, ARTICLE } from './prose.js';

// Two plants can share a name. Those also show who runs them, so they can be told apart.
const names = PLANTS.reduce((m, p) => m.set(p.name, (m.get(p.name) ?? 0) + 1), new Map());
const twin = (p) => names.get(p.name) > 1;
// The largest place with each name, from the same list the search field uses.
const PLACES = JSON.parse(fs.readFileSync(new URL('../public/places.json', import.meta.url), 'utf8'));
const towns = new Map(TOWNS.map((name) => {
  const [, , lat, lon, n, border, , north] = PLACES.filter((p) => p[0] === name).sort((a, b) => b[6].length - a[6].length)[0];
  return [slugOf(name), { name, slug: slugOf(name), lat, lon, zone: `SE${n}`, border: !!border, north: !!north }];
}));
const bySlug = new Map(PLANTS.map((p) => [p.slug, p]));

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const json = (id, v) => `<script type="application/json" id="${id}">${JSON.stringify(v).replace(/</g, '\\u003c')}</script>`;
// Facts for search engines. The browser does not run these, so script-src does not apply.
const ld = (v) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...v }).replace(/</g, '\\u003c')}</script>`;
const crumbs = (origin, lang, ...steps) => ld({ '@type': 'BreadcrumbList', itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: origin + href(lang, path) })) });
// Visits are counted on the public site only, not on test versions or a computer at home.
const COUNTED = process.env.VERCEL_ENV === 'production';
const NAV = [['map', '/'], ['dash', '/oversikt'], ['plants', '/kraftverk'], ['article', '/snitten'], ['about', '/om']];

function shell({ lang, path, title, desc, body, scripts = [], styles = [], cls = '', preload = [], origin, asset, code = 200, data = '', early = false, picture = null }) {
  const T = TEXT[lang], other = lang === 'sv' ? 'en' : 'sv';
  const found = code === 200;
  const full = `${title} | ${SITE}`;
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
<meta property="og:image" content="${origin}${picture ? `/bild/${picture}-${lang}.png` : `/share-${lang}.png`}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">` : '<meta name="robots" content="noindex">'}
${styles.map((s) => `<link rel="stylesheet" href="${asset(s)}">`).join('\n')}
<link rel="stylesheet" href="${asset('/site.css')}">
${early ? `<script src="${asset('/js/early.js')}"></script>` : ''}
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
${COUNTED ? `<script type="module" src="${asset('/js/count.js')}"></script>\n` : ''}${scripts.map((s) => `<script ${s.endsWith('maplibre.js') ? 'defer' : 'type="module"'} src="${asset(s)}"></script>`).join('\n')}
</body>
</html>`;
}

const combo = (id, lang, { label, hidden = false, value = '' }) => `<div class="combo"><label for="${id}"${hidden ? ' class="sr"' : ''}>${label}</label><span class="inp">${ICON.search}<input id="${id}" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-list" autocomplete="off" spellcheck="false" enterkeyhint="search"${hidden ? ` placeholder="${label}"` : ''}${value}></span><div class="pop" tabindex="-1" hidden><ul role="listbox" id="${id}-list" aria-label="${label}"></ul><p class="say" hidden></p></div><span role="status" class="sr"></span></div>`;
const ageTag = (key, html) => `<span class="age" data-age="${key}">${html}</span>`;

const footer = (lang) => `<footer class="foot"><p>${TEXT[lang].foot}</p><p><a href="${href(lang, '/elpris')}">${TEXT[lang].town.all}</a> <a href="${href(lang, '/datakallor')}">${TEXT[lang].nav.status}</a> <a href="${href(lang, '/om')}">${TEXT[lang].nav.about}</a></p></footer>`;

function outageList(list, lang) {
  const T = TEXT[lang], f = formatters(lang);
  if (!list) return `<p>${T.unavailable}</p>`;
  if (!list.length) return `<p>${T.noOutage}</p>`;
  return `<ul class="outs">${list.map((o) => `<li><b>${esc(o.unit)}</b> ${esc(T.outUntil(f.power(o.unavailable), `${f.day(o.until)} ${f.time(o.until)}`))}, ${o.planned ? T.planned : T.unplanned}</li>`).join('')}</ul>`;
}

function mapPage(ctx, snap, lang) {
  const T = TEXT[lang], f = formatters(lang), s = summary(snap, lang), R = T.replay;
  const mix = s.mix ?? FUELS.map((key) => ({ key, mw: 0, share: 0 }));
  const late = { now: Date.now() };
  const head = (id, title, key, t, limit) => `<div class="head"><h2${id ? ` id="${id}"` : ''}>${title}</h2>${key ? ageTag(key, stamp(t, lang, { ...late, limit })) : ''}<span class="when"></span></div>`;
  const body = `<main id="main" class="stage">
<section class="read">
  <h1 id="headline">${esc(s.headline[0])}<em style="color:${COLORS[s.top] ?? 'inherit'}">${esc(s.headline[1])}</em></h1>
  <section class="block" id="place" aria-label="${T.place.title}">
    <form id="place-form">${combo('place-in', lang, { label: T.place.label })}<button type="submit" class="btn main">${T.place.go}</button></form>
    <div id="place-out" aria-live="polite"></div>
  </section>
</section>
<section class="mapwrap" aria-label="${T.mapLabel}" aria-describedby="map-sum">
  <p id="map-sum" class="sr">${T.mapSummary}</p>
  <div id="map"></div>
  <div id="mapstate"><p role="status">${T.mapLoading}</p><p class="pair"><button type="button" class="btn">${T.retry}</button> <a class="btn" href="${href(lang, '/kraftverk')}">${T.mapList}</a></p><noscript>${T.noScript}</noscript></div>
  <div class="controls" id="controls">
    <button type="button" id="sheetbtn" aria-expanded="false" aria-controls="sheet"><span id="sheet-name">${T.sheet}</span>${ICON.chevron}</button>
    <div id="sheet">
      <div class="tools" id="tools">
        <div class="seg" role="group" aria-label="${T.layers}"><button type="button" id="wind" aria-pressed="false">${T.windLayer}</button><button type="button" id="cutsbtn" aria-pressed="false">${T.cutsLayer}</button><button type="button" id="replaybtn" aria-pressed="false">${R.open}</button></div>
        <button type="button" class="btn" id="reset">${T.reset}</button>
        <button type="button" class="btn" id="motion" aria-pressed="false" aria-label="${T.motion}" title="${T.motion}">${ICON.pause}</button>
        ${combo('find', lang, { label: T.find, hidden: true })}
      </div>
      <form id="replay" hidden aria-label="${R.open}">
        <button type="button" class="btn" id="re-play">${R.play}</button>
        <label class="day"><span class="sr">${R.day}</span><input type="date" id="re-day" min="${ctx.firstDay}"></label>
        <button type="button" class="btn" id="re-live">${R.live}</button>
        <button type="button" class="btn" id="re-share">${T.share.button}</button>
        <div class="scrub"><input type="range" id="re-time" aria-label="${R.time}" min="0" max="95" value="0"><output id="re-at" for="re-time"></output></div>
        <p class="note" id="re-note" role="status"></p>
      </form>
    </div>
  </div>
  <div class="dock"><aside id="card" aria-live="polite" hidden></aside><div id="legend" class="scale">${priceLegend(lang)}</div><ul class="fuels">${FUELS.map((k) => `<li><i class="key" style="background:${COLORS[k]}"></i>${T.fuelShort[k]}</li>`).join('')}</ul></div>
</section>
<section class="read">
  <section class="block">${head('price-h', T.price)}
    <label class="check"><input type="checkbox" id="pay"> ${T.pay}</label>
    <ul class="rows prices" id="prices">${Object.entries(ZONES).map(([z, city]) => `<li data-z="${z}"><i style="background:${priceColor(s.prices?.[z])}"></i><span>${city} <small>${z}</small></span><b>${s.prices?.[z] != null ? f.ore(s.prices[z]) : '–'}</b><em class="level">${snap.usual?.zones[z] !== undefined && s.prices?.[z] != null ? levelHtml(against(s.prices[z], snap.usual.zones[z]), lang) : ''}</em></li>`).join('')}</ul>
    <p class="note"><span id="price-note">${T.priceNote}</span> <span id="usual-note">${snap.usual ? T.usualNote(snap.usual.days) : ''}</span></p>
  </section>
  <section class="block">${head('', T.mix, 'production', s.at, 90)}
    <div class="bar" id="bar" aria-hidden="true">${mix.map((m) => `<i data-k="${m.key}" style="flex-grow:${m.share.toFixed(2)};background:${COLORS[m.key]}"></i>`).join('')}</div>
    <ul class="rows" id="mix">${mix.map((m) => `<li data-k="${m.key}"><i style="background:${COLORS[m.key]}"></i><span>${T.fuel[m.key]}</span><b>${s.mix ? f.power(m.mw) : '–'}</b><small>${s.mix ? f.pct(m.share) : ''}</small></li>`).join('')}</ul>
    <p class="co2"><span>${T.carbon}</span> <b id="carbon">${esc(s.carbon ?? T.unavailable)}</b></p>
    <p class="note"><span id="detail">${esc(s.detail)}</span> <span id="gap">${esc(s.gap ?? '')}</span></p>
  </section>
  <section class="block">${head('', T.cables, 'flows', snap.flows?.asOf, 15)}
    <ul class="rows" id="cables">${snap.flows ? Object.entries(snap.flows.countries).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([c, mw]) => `<li><span>${T.country[c]}</span><b>${mw ? f.power(mw) : '0 MW'}</b><small>${mw ? (mw > 0 ? T.exportWord : T.importWord) : ''}</small></li>`).join('') : `<li>${T.unavailable}</li>`}</ul>
  </section>
  <section class="block">${head('', T.frequency, 'freq', null)}
    <p class="hz"><b id="hz">–</b> Hz</p><div id="hz-line" class="plot"></div>
    <p class="note"><span id="hz-word"></span> ${T.frequencyNote}</p>
  </section>
  <section class="block">${head('', T.cuts, 'cuts', snap.cuts?.asOf, 45)}<p id="cuts">${esc(s.cuts ?? T.unavailable)}</p><p class="note" id="cuts-note">${esc(s.cutsNote ?? '')}</p></section>
  ${footer(lang)}
</section>
</main>`;
  return shell({ ...ctx, lang, path: '/', picture: snap.prices?.day, title: T.pageTitle, desc: T.desc, body, cls: 'is-map', early: true, styles: ['/vendor/maplibre.css'], scripts: ['/vendor/maplibre.js', '/js/home.js'], preload: ['/geo.json'],
    data: (lang === 'sv' ? ld({ '@type': 'WebSite', name: SITE, url: `${ctx.origin}/`, inLanguage: 'sv' }) : '') + json('snap', { ...snap, production: snap.production?.slice(-1) ?? null }) + json('plants', PLANTS.map((p) => ({ ...p, fuel: fuelKey(p.fuel), ...(twin(p) && { twin: true }), outages: snap.outages ? outagesFor(p, snap.outages) : null }))) });
}

function dashPage(ctx, snap, freq, areas, lang) {
  const T = TEXT[lang], D = T.dash, f = formatters(lang), s = summary(snap, lang), now = Date.now();
  const used = snap.production?.findLast((p) => p.use !== null);
  const chart = (id, title, sub, { when = '', note = '', extra = '' } = {}) => `<section class="chart" id="${id}"><div class="head"><h2>${title}</h2>${when}</div><p class="note">${sub}</p>${extra}<div class="plot"><p class="wait">${T.loading}</p></div>${note ? `<p class="note">${note}</p>` : ''}<details><summary>${D.table}</summary><div class="tbl" tabindex="0" role="region" aria-label="${title}"></div></details></section>`;
  const body = `<main id="main" class="page wide">
<h1>${D.title}</h1>
<p class="lead" id="lead">${esc([s.detail, s.gap].filter(Boolean).join(' '))}</p>
<section><h2 class="sr">${D.kpis}</h2><ol class="kpis" id="kpis">${kpis(snap, lang, now)}</ol><p class="note">${D.kpiNote}</p></section>
<noscript><p>${T.noScript}</p></noscript>
${chart('c-supply', D.supply, D.supplySub, { when: ageTag('production', stamp(snap.production?.at(-1)?.t, lang, { now, limit: 90 })) })}
${chart('c-price', D.priceT, D.priceSub, { extra: `<label class="check"><input type="checkbox" id="pay"> ${T.pay}</label>`, note: `<span id="price-note">${T.priceNote}</span>` })}
<section class="chart" id="c-tomorrow"><h2>${T.tomorrow.title}</h2><p class="note">${T.tomorrow.sub(f.day(now + 86_400_000))}</p><div id="tomorrow">${tomorrowHtml(snap, lang, { now })}</div><p><a class="btn" href="${href(lang, '/elpris')}">${T.town.all}</a></p></section>
${chart('c-areas', T.areasT, areas ? T.areasSub(f.day(Date.parse(`${areas.day}T12:00:00Z`))) : T.unavailable)}
<div class="two">${chart('c-net', D.netT, D.netSub, { when: ageTag('use', stamp(used?.t, lang, { now, limit: 90 })), note: D.netLag })}${chart('c-freq', D.freqT, D.freqSub, { when: ageTag('freq', stamp(freq?.at(-1)?.[0], lang, { now, limit: 5 })) })}</div>
${chart('c-carbon', D.carbonT, D.carbonSub)}
${chart('c-cables', D.cablesT, D.cablesSub, { when: ageTag('flows', stamp(snap.flows?.asOf, lang, { now, limit: 15 })) })}
${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/oversikt', picture: snap.prices?.day, title: D.title, desc: D.desc, body, scripts: ['/js/dash.js'], data: json('snap', snap) + json('freq', freq) + json('areas', areas) });
}

function plantsPage(ctx, snap, lang) {
  const T = TEXT[lang], P = T.plants, f = formatters(lang), out = (p) => (snap.outages ? outagesFor(p, snap.outages).reduce((n, o) => n + o.unavailable, 0) : null);
  const list = PLANTS.map((p) => ({ p, k: fuelKey(p.fuel), out: out(p) })).sort((a, b) => b.p.mw - a.p.mw);
  const col = (key, label, cls = '') => `<th scope="col" role="columnheader" class="${cls}"${key === 'mw' ? ' aria-sort="descending"' : ''}><button type="button" data-sort="${key}">${label}${ICON.chevron}</button></th>`;
  const body = `<main id="main" class="page wide">
<h1>${P.title}</h1><p class="lead">${P.count(PLANTS.length)} ${T.noLive}</p>
<form class="filters" id="filters" role="search">
  <label class="sr" for="q">${P.search}</label><span class="inp">${ICON.search}<input id="q" type="text" inputmode="search" enterkeyhint="search" placeholder="${P.search}" autocomplete="off" spellcheck="false"></span>
  <button type="button" class="btn phone" id="morebtn" aria-expanded="false" aria-controls="more">${P.filter(0)}</button>
  <div id="more">
    <div class="seg" role="group" aria-label="${P.type}">${FUELS.map((k) => `<button type="button" data-type="${k}" aria-pressed="false"><i class="key" style="background:${COLORS[k]}"></i>${T.fuelShort[k]}</button>`).join('')}</div>
    <label class="sr" for="zone">${T.area}</label><select id="zone"><option value="">${P.all}</option>${Object.entries(ZONES).map(([z, city]) => `<option value="${z}">${z} ${city}</option>`).join('')}</select>
    <label class="check"><input type="checkbox" id="onlyout"> ${P.only}</label>
  </div>
  <label class="phone sortby"><span class="sr">${P.sort}</span><select id="sort">${Object.entries(P.sorts).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
</form>
<noscript><style>.filters, .found { display: none !important; }</style></noscript>
<p class="found"><span id="shown" role="status">${P.shown(list.length, list.length)}</span> <button type="button" class="quiet" id="clear" hidden>${P.clear}</button></p>
<table class="plants" id="plants" role="table"><thead role="rowgroup"><tr role="row">${col('name', P.name)}${col('type', P.type)}${col('mw', T.capacity, 'n')}${col('zone', T.area)}${col('out', T.outNow)}</tr></thead><tbody role="rowgroup">
${list.map(({ p, k, out: o }) => `<tr role="row" data-name="${esc(p.name)}" data-type="${k}" data-mw="${p.mw}" data-zone="${p.zone}" data-out="${o ?? 0}"><th scope="row" role="rowheader"><a href="${href(lang, `/kraftverk/${p.slug}`)}">${esc(p.name)}</a>${twin(p) && p.operator ? `<small>${esc(p.operator)}</small>` : ''}</th><td role="cell" class="type"><i class="key" style="background:${COLORS[k]}"></i>${T.fuelShort[k]}</td><td role="cell" class="n mw">${f.num(p.mw)} MW</td><td role="cell" class="zone">${p.zone}</td><td role="cell" class="out">${o === null ? '–' : o ? `<b>${ICON.late}${f.num(o)} MW</b> <span class="phone">${T.outNow.toLowerCase()}</span>` : `<span>${P.full}</span>`}</td></tr>`).join('\n')}
</tbody></table>
<p class="none" id="none" hidden>${P.none}</p>
${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/kraftverk', title: P.title, desc: P.desc, body, scripts: ['/js/plants.js'] });
}

// A small drawing of the price areas, made once from our own map file.
const small = (() => {
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * (180 / Math.PI), top = merc(69.2), k = 300 / (top - merc(55.2));
  const at = (lon, lat) => [Math.round((lon - 10.6) * k * 2) / 2 + 4, Math.round((top - merc(lat)) * k * 2) / 2 + 4];
  const geo = JSON.parse(fs.readFileSync(new URL('../public/geo.json', import.meta.url), 'utf8'));
  const ring = (r) => { const pts = r.map(([x, y]) => at(x, y).join(' ')).filter((q, i, a) => q !== a[i - 1]); return pts.length > 4 ? `M${pts.join('L')}Z` : ''; };
  const zones = geo.zones.features.map((z) => [z.properties.id, (z.geometry.type === 'Polygon' ? [z.geometry.coordinates] : z.geometry.coordinates).flat().map(ring).join('')]);
  return { at, zones };
})();

function plantPage(ctx, snap, p, lang) {
  const T = TEXT[lang], f = formatters(lang), k = fuelKey(p.fuel);
  const live = liveText(snap.nuclear?.[p.slug], lang);
  const near = PLANTS.filter((q) => q !== p && q.zone === p.zone && fuelKey(q.fuel) === k).slice(0, 6);
  const outs = snap.outages && outagesFor(p, snap.outages), gone = outs ? Math.min(p.mw, outs.reduce((n, o) => n + o.unavailable, 0)) : 0;
  const [x, y] = small.at(p.lon, p.lat);
  const body = `<main id="main" class="page wide plant">
<p class="crumb"><a href="${href(lang, '/kraftverk')}">${T.plant.all}</a></p>
<h1>${esc(p.name)}</h1>
<div class="facts-side">
${live ? `<p class="lead">${live}</p>` : ''}
<section class="avail"><h2>${outs ? T.plant.available : T.capacity}</h2><p class="fig">${outs ? T.plant.of(f.num(p.mw - gone), f.num(p.mw)) : `${f.num(p.mw)} MW`}</p>
${outs ? `<div class="meter" aria-hidden="true"><i style="width:${((p.mw - gone) / p.mw) * 100}%"></i></div>` : ''}
${outageList(outs, lang)}${k === 'nuclear' ? '' : `<p class="note">${T.noLive}</p>`}</section>
<dl class="facts"><div><dt>${T.source}</dt><dd><i class="key" style="background:${COLORS[k]}"></i>${T.fuelShort[k]}</dd></div><div><dt>${T.area}</dt><dd>${p.zone} ${ZONES[p.zone]}</dd></div>${p.operator ? `<div><dt>${T.operator}</dt><dd>${esc(p.operator)}</dd></div>` : ''}</dl>
<p><a class="btn" href="${href(lang, '/')}#${p.slug}">${T.plant.onMap}</a></p>
${near.length ? `<section><h2>${T.plant.more(T.fuel[k], p.zone)}</h2><ul class="links">${near.map((q) => `<li><a href="${href(lang, `/kraftverk/${q.slug}`)}">${esc(q.name)}</a> <small>${f.num(q.mw)} MW</small></li>`).join('')}</ul></section>` : ''}
</div>
<svg class="where" viewBox="0 0 168 308" role="img" aria-label="${esc(T.plant.where(p.name, p.zone))}">${small.zones.map(([z, d]) => `<path d="${d}" fill="${z === p.zone ? '#3d5c62' : '#18303a'}" stroke="#0a1a1f"/>`).join('')}<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#edf3ee" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="5" fill="${COLORS[k]}" stroke="#0a1a1f" stroke-width="1.5"/></svg>
${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: `/kraftverk/${p.slug}`, title: T.plant.pageTitle(p.name, f.num(p.mw)), desc: T.plant.desc(p), body, data: crumbs(ctx.origin, lang, [T.plant.all, '/kraftverk'], [p.name, `/kraftverk/${p.slug}`]) });
}

const sameZone = (zone, but, lang) => `<ul class="links">${[...towns.values()].filter((t) => t.zone === zone && t !== but).sort((a, b) => a.name.localeCompare(b.name, 'sv')).map((t) => `<li><a href="${href(lang, `/elpris/${t.slug}`)}">${t.name}</a></li>`).join('')}</ul>`;

function townPage(ctx, snap, town, lang) {
  const T = TEXT[lang], W = T.town, f = formatters(lang), v = townParts(snap, town, lang), mine = { ...town, slug: undefined };
  const near = PLANTS.map((p) => ({ p, km: kmBetween(town, p) })).filter((x) => x.km <= 100).sort((a, b) => b.p.mw - a.p.mw).slice(0, 5);
  const body = `<main id="main" class="page wide town">
<p class="crumb"><a href="${href(lang, '/elpris')}">${W.all}</a></p>
<h1>${W.title(town.name)}</h1>
<p class="lead" id="lead">${v.lead}</p>
<section><label class="check"><input type="checkbox" id="pay"> ${T.pay}</label><dl class="trio" id="trio">${v.trio}</dl><p class="level" id="level">${v.level}</p><p class="note" id="tax">${v.tax}</p></section>
<section class="chart"><h2>${W.chart}</h2><div class="plot" id="plot"><p class="wait">${T.loading}</p></div><details><summary>${W.hours}, ${T.ore}</summary><div class="tbl" id="hours" tabindex="0" role="region" aria-label="${W.hours}">${v.hours}</div></details></section>
<div class="two"><section class="chart"><h2>${T.tomorrow.title}</h2><div id="ahead">${v.ahead}</div></section>
<section class="chart"><h2>${W.run}</h2><div id="run"><noscript><p>${T.noScript}</p></noscript></div></section></div>
<section class="chart"><h2>${W.near}</h2><p id="cuts">${v.cuts}</p>${town.border ? `<p class="note">${T.place.border}</p>` : ''}${town.north ? `<p class="note">${T.place.north}</p>` : ''}
${near.length ? `<h3>${W.plants}</h3><ul class="rows near">${near.map(({ p, km }) => `<li><i style="background:${COLORS[fuelKey(p.fuel)]}"></i><span><a href="${href(lang, `/kraftverk/${p.slug}`)}">${esc(p.name)}</a> <small>${T.fuelShort[fuelKey(p.fuel)]}, ${W.km(f.num(km))}</small></span><b>${f.num(p.mw)} MW</b></li>`).join('')}</ul>` : ''}
<p><a class="btn" href="${href(lang, '/')}#ort=${encodeURIComponent(town.name)}">${W.map}</a></p></section>
<section class="chart"><h2>${W.others(town.zone)}</h2>${sameZone(town.zone, town, lang)}</section>
${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: `/elpris/${town.slug}`, picture: snap.prices?.day, title: W.pageTitle(town.name), desc: W.desc(town.name, town.zone), body, scripts: ['/js/town.js'], data: crumbs(ctx.origin, lang, [W.all, '/elpris'], [town.name, `/elpris/${town.slug}`]) + json('town', mine) + json('snap', { generatedAt: snap.generatedAt, prices: snap.prices && { zones: { [town.zone]: snap.prices.zones[town.zone] }, tomorrow: snap.prices.tomorrow && { [town.zone]: snap.prices.tomorrow[town.zone] } }, usual: snap.usual, cuts: snap.cuts }) });
}

function townsPage(ctx, snap, lang) {
  const T = TEXT[lang], W = T.town, f = formatters(lang), s = summary(snap, lang);
  const body = `<main id="main" class="page wide"><h1>${W.index}</h1><p class="lead">${W.indexLead}</p>
${Object.entries(ZONES).map(([z, city]) => `<section class="chart"><div class="head"><h2><i class="key" style="background:${priceColor(s.prices?.[z])}"></i>${city} ${z}</h2><b>${s.prices?.[z] != null ? f.ore(s.prices[z]) : '–'}</b></div>${sameZone(z, null, lang)}</section>`).join('')}
<p class="note">${T.priceNote}</p>${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/elpris', picture: snap.prices?.day, title: W.indexTitle, desc: W.indexDesc, body });
}

function statusPage(ctx, all, lang) {
  const T = TEXT[lang], S = T.status, f = formatters(lang), now = Date.now();
  // Late here means the same as on the other pages, which is stricter than the limit for an alarm.
  const limit = (key) => LATE[key === 'frequency' ? 'freq' : key] ?? Infinity;
  const rows = all.map((r) => (r.state === 'ok' && r.asOf && now - r.asOf > limit(r.key) * 60_000 ? { ...r, state: 'late' } : r));
  const bad = rows.filter((r) => r.state !== 'ok').length;
  const mark = { ok: [ICON.ok, S.ok], late: [ICON.late, S.lateS], down: [ICON.down, S.down] };
  const age = (r) => (r.key === 'areas' ? f.day(r.asOf) : `${f.time(r.asOf)} · ${agoText(r.asOf, lang, now)}`);
  const body = `<main id="main" class="page"><h1>${bad ? S.some(bad, rows.length) : S.allOk}</h1>
<table class="sources" role="table"><thead role="rowgroup"><tr role="row">${[S.data, S.source, S.state, S.newest].map((h) => `<th scope="col" role="columnheader">${h}</th>`).join('')}</tr></thead><tbody role="rowgroup">
${rows.map((r) => `<tr role="row"><th scope="row" role="rowheader">${S.names[r.key]}</th><td role="cell" class="src"><a href="${r.url}" rel="noopener">${r.name}</a></td><td role="cell" class="st st-${r.state}">${mark[r.state][0]} ${mark[r.state][1]}</td><td role="cell" class="old">${r.asOf ? age(r) : '–'}</td></tr>`).join('')}
</tbody></table>${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/datakallor', title: S.title, desc: S.desc, body });
}

const anchor = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const withIds = (html) => html.replace(/<h2>([^<]+)<\/h2>/g, (_, t) => `<h2 id="del-${anchor(t)}">${t}</h2>`);

function aboutPage(ctx, lang) {
  const doc = ABOUT[lang], heads = [...doc.html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]);
  const body = `<main id="main" class="page wide side"><h1>${doc.title}</h1><nav class="toc" aria-label="${TEXT[lang].contents}"><h2>${TEXT[lang].contents}</h2><ul>${heads.map((h) => `<li><a href="#del-${anchor(h)}">${h}</a></li>`).join('')}</ul></nav><div class="prose">${withIds(doc.html)}</div>${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/om', title: doc.title, desc: doc.desc, body });
}

function articlePage(ctx, snap, lang) {
  const doc = ARTICLE[lang], T = TEXT[lang];
  const body = `<main id="main" class="page wide side"><h1>${doc.title}</h1><figure class="cutflow"><figcaption><h2>${T.flow.title}</h2>${ageTag('flows', stamp(snap.flows?.asOf, lang, { limit: 15 }))}</figcaption><ol id="cutflow">${cutFlow(snap, lang)}</ol><p class="note">${T.flow.note}</p></figure><div class="prose">${doc.html}</div>${footer(lang)}</main>`;
  return shell({ ...ctx, lang, path: '/snitten', title: doc.title, desc: doc.desc, body, scripts: ['/js/cuts.js'], data: json('snap', { generatedAt: snap.generatedAt, flows: snap.flows, prices: snap.prices }) });
}

function notFound(ctx, lang) {
  const N = TEXT[lang].notFound;
  return { code: 404, body: shell({ ...ctx, code: 404, lang, path: '/404', title: N.title, desc: N.body, body: `<main id="main" class="page"><h1>${N.title}</h1><p class="lead">${N.body}</p><p><a class="btn" href="${href(lang, '/')}">${N.back}</a></p></main>` }) };
}

const STATIC = ['/', '/oversikt', '/elpris', '/kraftverk', '/snitten', '/datakallor', '/om'];

export async function render(url, { origin, asset, snapshot, frequency, status, areas, firstDay }) {
  const ctx = { origin, asset, firstDay };
  if (url === '/robots.txt') return { code: 200, type: 'text/plain; charset=utf-8', body: `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n` };
  if (url === '/sitemap.xml') {
    const paths = [...STATIC, ...[...towns.keys()].map((t) => `/elpris/${t}`), ...PLANTS.map((p) => `/kraftverk/${p.slug}`)];
    return { code: 200, type: 'application/xml; charset=utf-8', body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['sv', 'en'].flatMap((l) => paths.map((p) => `<url><loc>${origin}${href(l, p)}</loc></url>`)).join('\n')}\n</urlset>` };
  }
  if (url.length > 1 && url.endsWith('/')) return { redirect: `/${encodeURI(url.replace(/^\/+|\/+$/g, ''))}` }; // browsers read a bare \ or tab here as a way to another site
  const lang = url === '/en' || url.startsWith('/en/') ? 'en' : 'sv';
  const path = lang === 'en' ? url.slice(3) || '/' : url;
  const ok = (body) => ({ code: 200, body });

  if (path === '/snitten') return ok(articlePage(ctx, await snapshot(), lang));
  if (path === '/om') return ok(aboutPage(ctx, lang));
  if (path === '/datakallor') return ok(statusPage(ctx, await status(), lang));
  const plant = path.startsWith('/kraftverk/') ? bySlug.get(path.slice(11)) : null;
  const town = path.startsWith('/elpris/') ? towns.get(path.slice(8)) : null;
  if (!plant && !town && !['/', '/oversikt', '/kraftverk', '/elpris'].includes(path)) return notFound(ctx, lang);
  const snap = await snapshot();
  if (town) return ok(townPage(ctx, snap, town, lang));
  if (path === '/elpris') return ok(townsPage(ctx, snap, lang));
  if (plant) return ok(plantPage(ctx, snap, plant, lang));
  if (path === '/kraftverk') return ok(plantsPage(ctx, snap, lang));
  if (path === '/oversikt') return ok(dashPage(ctx, snap, await frequency(), await areas(), lang));
  return ok(mapPage(ctx, snap, lang));
}
