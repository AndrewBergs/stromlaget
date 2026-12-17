// A page can be a saved copy (see sw.js). Say so, and replace the figures once the server answers.
import { TEXT, formatters } from './i18n.js';

const OLD = 5 * 60_000;

/** Registers the service worker and, when the page is an old copy, asks for new figures until they come. */
export function keepFresh({ lang, asOf, onFresh }) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then(async () => {
      const cache = await caches.open('saved-1');
      if (!(await cache.match(location.pathname))) await cache.add(location.pathname);
    }).catch(() => { /* the site works without it */ });
  }
  if (Date.now() - asOf < OLD) return;
  const f = formatters(lang), note = document.createElement('p');
  note.className = 'stale';
  note.setAttribute('role', 'status');
  document.querySelector('header.top').after(note);
  note.textContent = TEXT[lang].stale(`${f.day(asOf)} ${f.time(asOf)}`);
  const ask = async () => {
    try {
      const r = await fetch('/api/snapshot');
      if (!r.ok || r.headers.get('x-site') !== 'stromlaget') throw new Error('not awake');
      const fresh = await r.json();
      // With a wrong clock on this device the page can look old without being it.
      if (fresh.generatedAt - asOf >= OLD) await onFresh(fresh);
      note.remove();
    } catch { setTimeout(ask, 5000); }
  };
  ask();
}
