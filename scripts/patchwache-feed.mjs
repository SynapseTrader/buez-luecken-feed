// Keine Schlüssel nötig, keine Daten über Dritte, nichts wird gesendet ausser den öffentlichen Abfragen an CISA und OSV.
import fs from 'node:fs';
import { feedBauen, OSV_PAKETE } from '../src/feed.js';

const KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const OSV_URL = 'https://api.osv.dev/v1/query';
const KOPF = { 'user-agent': 'buez-pruefer (Sicherheits- und Barrierefreiheits-Check; +https://buezworks.ch/pruefer)' };
const zeit = (ms) => AbortSignal.timeout(ms);

async function osvPaket(paket) {
  const vulns = []; let token;
  for (let seite = 0; seite < 20; seite++) {
    const res = await fetch(OSV_URL, { method: 'POST', headers: { ...KOPF, 'content-type': 'application/json' }, body: JSON.stringify({ package: { ecosystem: paket.ecosystem, name: paket.name }, ...(token ? { page_token: token } : {}) }), signal: zeit(30000) });
    if (!res.ok) throw new Error(`OSV ${res.status}`); const j = await res.json(); vulns.push(...(j.vulns || [])); token = j.next_page_token; if (!token) return vulns;
  }
  throw new Error('OSV: zu viele Seiten');
}

const ziel = process.argv[2] || 'feed.json';
const kevRes = await fetch(KEV_URL, { headers: KOPF, signal: zeit(60000) }); if (!kevRes.ok) { console.error(`KEV ${kevRes.status}`); process.exit(1); }
const kev = await kevRes.json();
const osv = []; for (const p of OSV_PAKETE) { try { osv.push({ paket: p, vulns: await osvPaket(p) }); } catch (e) { osv.push({ paket: p, fehler: String(e.message).slice(0, 100) }); } }
const feed = feedBauen({ kev, osv });
fs.writeFileSync(ziel, `${JSON.stringify(feed)}\n`);
console.log(`→ ${ziel}: KEV ${feed.kev.stand} (${feed.kev.cves.length}), OSV ${feed.osv.length} Hinweise, abgedeckt: ${Object.keys(feed.abdeckung).join(', ') || 'keins'}, verworfen ${JSON.stringify(feed.verworfen)}`);
if (!Object.keys(feed.abdeckung).length) process.exit(1); // nichts abgedeckt → Lauf rot (Totmann sieht es)
