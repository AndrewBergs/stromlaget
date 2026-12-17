// Keeps the diagram on the bottlenecks page up to date.
import { keepFresh } from './fresh.js';
import { cutFlow, readings, refreshAges } from './parts.js';

const lang = document.documentElement.lang;
let snap = JSON.parse(document.getElementById('snap').textContent);
const draw = () => { document.getElementById('cutflow').innerHTML = cutFlow(snap, lang); refreshAges(readings(snap), lang); };
setInterval(() => refreshAges(readings(snap), lang), 30_000);
keepFresh({ lang, asOf: () => snap.generatedAt, onFresh(s) { snap = s; draw(); } });
