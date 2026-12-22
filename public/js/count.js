// Counts page views with Vercel Web Analytics, without cookies. Only the path is sent: what follows ? or #
// can hold a place or a search that someone has typed, and that stays in the browser.
if (!navigator.globalPrivacyControl) {
  window.va ??= (...args) => { (window.vaq ??= []).push(args); };
  window.va('beforeSend', (e) => ({ ...e, url: e.url.replace(/[?#].*$/s, '') }));
  const s = document.createElement('script');
  s.src = '/_vercel/insights/script.js';
  s.defer = true;
  document.head.append(s);
}
