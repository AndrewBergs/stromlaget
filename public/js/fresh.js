// Keeps the figures new, and says so when they are not: a saved copy (see sw.js) or a lost connection.
import { TEXT, formatters } from './i18n.js';

const OLD = 5 * 60_000;

/**
 * Registers the service worker, then asks for new figures every minute while the page is visible.
 * `asOf` returns when the figures on screen are from. `busy` can hold back an update for a moment.
 */
export function keepFresh({ lang, asOf, onFresh, busy = () => false }) {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then(async () => {
      const cache = await caches.open('saved-2');
      if (!(await cache.match(location.pathname))) await cache.add(location.pathname);
    }).catch(() => { /* the site works without it */ });
  }
  const T = TEXT[lang], f = formatters(lang), when = () => `${f.day(asOf())} ${f.time(asOf())}`;
  const note = document.createElement('div'), text = document.createElement('p'), again = document.createElement('button');
  note.className = 'stale'; note.hidden = true;
  text.setAttribute('role', 'status');
  again.type = 'button'; again.className = 'btn'; again.textContent = T.retry;
  note.append(text, again);
  document.querySelector('header.top').after(note);
  const say = (t, retry) => { text.textContent = t; again.hidden = !retry; note.hidden = !t; };

  let failed = 0, timer = null;
  async function ask(forced) {
    clearTimeout(timer);
    if (forced || (!document.hidden && !busy())) {
      try {
        const r = await fetch('/api/snapshot');
        if (!r.ok || r.headers.get('x-site') !== 'stromlaget') throw new Error('no answer');
        await onFresh(await r.json());
        failed = 0; say('');
      } catch {
        failed++;
        // One missed minute is nothing. After that, say how old the figures are.
        if (failed > 1 || forced) say(T.offline(when()), true);
      }
    }
    timer = setTimeout(ask, failed ? 15_000 : 60_000);
  }
  again.addEventListener('click', () => { say(T.loading); ask(true); });
  if (Date.now() - asOf() > OLD) { say(T.stale(when())); ask(true); } else timer = setTimeout(ask, 60_000);
}
