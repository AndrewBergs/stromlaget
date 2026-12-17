// Vercel starts this when someone visits. vercel.json sends every address here.
import { waitUntil } from '@vercel/functions';
import { handler } from '../lib/app.js';
import { idle } from '../lib/history.js';

export default async function (req, res) {
  await handler(req, res);
  // Without this, sources still being refreshed would be cut off once the page has been sent.
  waitUntil(idle());
}
