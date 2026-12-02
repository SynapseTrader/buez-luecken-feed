// Totmann: Alarm (Exit 1), wenn feed.json fehlt, ungültig oder älter als die Grenze ist (Standard 3 h).
//   node scripts/patchwache-totmann.mjs <feed.json | https-URL> [stunden]
import fs from 'node:fs';
import { feedAlter } from '../src/feed.js';
const quelle = process.argv[2]; const grenze = Number(process.argv[3] || 3); if (!quelle) { console.error('Quelle fehlt'); process.exit(2); }
let feed; try { feed = /^https:\/\//.test(quelle) ? await (await fetch(quelle, { signal: AbortSignal.timeout(20000) })).json() : JSON.parse(fs.readFileSync(quelle, 'utf8')); } catch (e) { console.error(`Feed nicht lesbar: ${e.message}`); process.exit(1); }
const a = feedAlter(feed); const alarm = a.stunden === null || a.stunden >= grenze || a.stunden < -0.1;
console.log(`Feed-Alter: ${a.stunden} h${alarm ? ` – ALARM (≥ ${grenze} h oder ungültig)` : ''}`); process.exit(alarm ? 1 : 0);
