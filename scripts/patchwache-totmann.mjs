// Totmann: Alarm (Exit 1), wenn feed.json fehlt, ungültig oder älter als die Grenze ist (Standard 24 h),
// oder wenn die IANA-Liste älter als 3 bzw. die PSL älter als 14 Tage ist bzw. einen Zeitstempel in der Zukunft hat.
//   node scripts/patchwache-totmann.mjs <feed.json | https-URL> [stunden]
import fs from 'node:fs';
import { feedAlter } from '../src/feed.js';
const quelle = process.argv[2]; const grenze = Number(process.argv[3] || 24); if (!quelle) { console.error('Quelle fehlt'); process.exit(2); }
let feed; try { feed = /^https:\/\//.test(quelle) ? await (await fetch(quelle, { signal: AbortSignal.timeout(20000) })).json() : JSON.parse(fs.readFileSync(quelle, 'utf8')); } catch (e) { console.error(`Feed nicht lesbar: ${e.message}`); process.exit(1); }
const a = feedAlter(feed); const alarme = [];
if (a.stunden === null || a.stunden >= grenze || a.stunden < -0.1) alarme.push(`Feed ${a.stunden} h (≥ ${grenze} h oder ungültig)`);
const jetzt = Date.now(); const tage = (t) => (jetzt - t) / 86400000;
const dateiStand = (f, re, umwandeln) => { try { const m = re.exec(fs.readFileSync(f, 'utf8').slice(0, 2000)); return m ? umwandeln(m) : null; } catch { return null; } };
for (const [f, max, re, umw] of [['tlds-alpha-by-domain.txt', 3, /^# Version \d+, Last Updated \w+ (.+)$/m, (m) => new Date(m[1])], ['public_suffix_list.dat', 14, /^\/\/ VERSION: (\d{4}-\d{2}-\d{2})_(\d{2})-(\d{2})-(\d{2})_UTC$/m, (m) => new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`)]]) {
  if (/^https:\/\//.test(quelle)) break; const t = dateiStand(f, re, umw); if (!t || Number.isNaN(t.getTime())) { alarme.push(`${f}: kein Stand`); continue; }
  if (tage(t) > max) alarme.push(`${f}: älter als ${max} Tage (${t.toISOString().slice(0, 10)})`); if (t - jetzt > 3600000) alarme.push(`${f}: Stand in der Zukunft`); }
console.log(alarme.length ? `ALARM: ${alarme.join('; ')}` : `ok: Feed ${a.stunden} h, IANA/PSL aktuell`); process.exit(alarme.length ? 1 : 0);
