// Links that open a place or a replayed moment. The details sit after #, which browsers never send to a server.
import { TEXT } from './i18n.js';

export const link = (params, base = location.origin + location.pathname) => `${base}#${new URLSearchParams(params)}`;

/** Reads { ort } or { dag, tid } from a link. A plant's own link, such as #forsmarks-karnkraftverk, gives neither. */
export function readLink(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  return { place: q.get('ort') || null, day: /^\d{4}-\d\d-\d\d$/.test(q.get('dag') ?? '') ? q.get('dag') : null, time: /^\d\d:\d\d$/.test(q.get('tid') ?? '') ? q.get('tid') : null };
}

/** Drops a link's details from the address bar once the visitor has moved on. */
export const clearLink = () => { if (location.hash) history.replaceState(null, '', location.pathname); };

/** Makes a button share what `params` returns: the share sheet on phones, the clipboard elsewhere. */
export function shareButton(button, lang, params) {
  const S = TEXT[lang].share;
  let timer = null;
  const say = (text) => { button.textContent = text; clearTimeout(timer); timer = setTimeout(() => { button.textContent = S.button; }, 2500); };
  button.addEventListener('click', async () => {
    const url = link(params());
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); say(S.copied); } catch { prompt(S.failed, url); }
  });
}
