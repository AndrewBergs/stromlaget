// Runs before the page is drawn: keeps room for a remembered place, so nothing moves when it appears.
try {
  if (localStorage.getItem('ort') || location.hash.startsWith('#ort=')) document.documentElement.classList.add('has-place');
  if (localStorage.getItem('skatt') === '1') document.documentElement.classList.add('has-tax');
} catch { /* storage is off */ }
