// A text field with a list of matches, following the ARIA combobox pattern: arrow keys move through
// the list, Enter chooses, Escape closes. Focus never leaves the field.
import { TEXT } from './i18n.js';

/**
 * `search(text)` returns (or promises) up to ten { label, sub, value }. `choose(value)` runs when one is
 * picked. `empty` is shown when nothing matches.
 */
export function comboBox(input, { lang, search, choose, empty, openOnFocus = false }) {
  const T = TEXT[lang], box = input.closest('.combo'), pop = box.querySelector('.pop'), list = pop.querySelector('[role=listbox]'), say = pop.querySelector('.say'), status = box.querySelector('[role=status]');
  let hits = [], active = -1, turn = 0;
  const open = (on) => { pop.hidden = !on; input.setAttribute('aria-expanded', on); if (!on) { active = -1; input.removeAttribute('aria-activedescendant'); } };
  const message = (text, retry) => {
    say.replaceChildren(text); say.hidden = false;
    if (retry) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = T.retry; b.addEventListener('click', () => { input.focus(); run(); }); say.append(b); }
    hits = []; list.replaceChildren(); open(true);
  };
  const mark = (i) => {
    active = i;
    [...list.children].forEach((li, n) => li.setAttribute('aria-selected', n === i));
    if (i < 0) return input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-activedescendant', list.children[i].id);
    list.children[i].scrollIntoView({ block: 'nearest' });
  };
  const pick = (i) => { const h = hits[i]; input.value = h.label; status.textContent = ''; open(false); choose(h.value); };
  async function run() {
    const mine = ++turn, text = input.value.trim();
    if (!text && !openOnFocus) { status.textContent = ''; return open(false); }
    const slow = setTimeout(() => { if (mine === turn) message(T.loading); }, 250);
    let found = null;
    try { found = await search(text); } catch { /* shown below */ }
    clearTimeout(slow);
    if (mine !== turn) return;
    if (!found) { status.textContent = T.combo.error; return message(T.combo.error, true); }
    status.textContent = found.length ? T.combo.count(found.length) : empty;
    if (!found.length) return message(empty);
    hits = found; say.hidden = true;
    list.replaceChildren(...found.map((h, i) => {
      const li = document.createElement('li'), name = document.createElement('span'), sub = document.createElement('small');
      li.id = `${input.id}-${i}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      name.textContent = h.label; sub.textContent = h.sub ?? '';
      li.append(name, sub);
      li.addEventListener('click', () => pick(i));
      return li;
    }));
    open(true); mark(-1);
  }
  // Pressing in the list must not take focus from the field, which would close the list first.
  pop.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) e.preventDefault(); });
  input.addEventListener('input', run);
  input.addEventListener('focus', () => { if (openOnFocus) run(); });
  input.addEventListener('click', () => { if (openOnFocus && pop.hidden) run(); });
  box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget)) { turn++; open(false); } });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); e.preventDefault(); return open(false); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (pop.hidden) return run();
      if (hits.length) mark((active + (e.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + hits.length) % hits.length);
    } else if (e.key === 'Enter' && !pop.hidden && hits.length && (active >= 0 || openOnFocus)) { e.preventDefault(); pick(Math.max(0, active)); }
  });
  return { close: () => { turn++; open(false); }, clear: () => { input.value = ''; status.textContent = ''; open(false); } };
}
