// Opens a GitHub issue when a data source has been late or down for about three hours, and closes it
// when the source is back. Run by the history job; does nothing if it ran less than 50 minutes ago.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { sourceAlerts, stockholmDate } from '../lib/derive.js';
import { status } from '../lib/sources.js';
import { TAX } from '../public/js/price.js';

const file = path.join(process.env.DATA_DIR ?? 'data', 'history', 'alerts.json');
let state = { at: 0, bad: {} };
try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run */ }
if (Date.now() - state.at < 50 * 60_000) process.exit(0);

// Slow sources answer after the first look, so look again before calling anything down.
let rows = await status();
for (let i = 0; i < 4 && rows.some((r) => r.state !== 'ok'); i++) { await new Promise((r) => setTimeout(r, 15_000)); rows = await status(); }
const soon = stockholmDate(new Date(Date.now() + 14 * 86_400_000)).slice(0, 4);
rows.push({ key: 'tax', name: `Energy tax for ${soon}, in public/js/price.js`, url: 'https://www.skatteverket.se/foretag/skatterochavdrag/punktskatter/energiskatter/skattpael', state: TAX[soon] ? 'ok' : 'missing', asOf: null, error: null });

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' });
const open = new Map(JSON.parse(gh('issue', 'list', '--state', 'open', '--limit', '100', '--json', 'number,title,author'))
  .filter((i) => i.author.is_bot).map((i) => [i.title.match(/^Data source problem: (\w+)/)?.[1], i.number]).filter(([k]) => k));
const { bad, report, solved } = sourceAlerts(rows, state.bad, [...open.keys()]);
for (const r of report) {
  gh('issue', 'create', '--title', `Data source problem: ${r.key} (${r.name})`, '--body',
    `State: ${r.state}, for about ${bad[r.key]} hours.\nNewest data: ${r.asOf ? new Date(r.asOf).toISOString() : 'none'}\nError: ${r.error ?? 'none'}\nSource: ${r.url}\n\nThis issue closes by itself when the source is back.`);
}
for (const k of solved) gh('issue', 'close', String(open.get(k)), '--comment', 'The source is back.');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify({ at: Date.now(), bad }));
console.log(JSON.stringify({ bad, reported: report.map((r) => r.key), solved }));
process.exit(0);
