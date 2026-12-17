// Saves one reading and stops. Run by GitHub every 15 minutes.
import { record, saveAverages } from '../lib/history.js';

const row = await record();
const got = { links: row.links?.length ?? 0, cuts: row.cuts?.length ?? null, minutes: row.hz.length, reactors: Object.keys(row.nuclear).length };
console.log(new Date(row.t).toISOString(), JSON.stringify(got));
const days = await saveAverages().catch((e) => e.message);
if (days) console.log(`Average prices: ${days}`);
// Some sources can be down. Only an empty reading counts as a failure.
process.exit(row.links || row.cuts || row.hz.length ? 0 : 1);
