//   node scripts/iana-aktualisieren.mjs [ziel]  (Standard: tlds-alpha-by-domain.txt; kein Bot-Commit auf main)
import fs from 'node:fs';
import { ianaLesen } from '../src/psl.js';
const ziel = process.argv[2] || 'tlds-alpha-by-domain.txt';
const res = await fetch('https://data.iana.org/TLD/tlds-alpha-by-domain.txt', { headers: { 'user-agent': 'buez-pruefer (Sicherheits- und Barrierefreiheits-Check; +https://buezworks.ch/pruefer)' }, signal: AbortSignal.timeout(60000) });
if (!res.ok) { console.error(`IANA ${res.status}`); process.exit(1); }
const text = await res.text(); ianaLesen(text);
if (fs.existsSync(ziel) && fs.readFileSync(ziel, 'utf8') === text) { console.log('IANA unverändert'); process.exit(0); }
fs.writeFileSync(ziel, text); console.log(`→ ${ziel}: ${text.split('\n')[0]}`);
