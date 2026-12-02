// Prüft MPL-Kopf, beide Abschnitte und die Mindestzahl Regeln, sonst bleibt die alte Datei. Ziel als Argument (Standard: public_suffix_list.dat).
//   Feed-Workflow: schreibt auf den Zweig luecken-feed (kein Bot-Commit auf main – die Abnahme verlangt HEAD exakt = abgenommene SHA).
//   Übernahme ins Repo: node scripts/psl-aktualisieren.mjs  → danach normal testen und committen.
import fs from 'node:fs';
import { regelnLesen } from '../src/psl.js';
const ziel = process.argv[2] || 'public_suffix_list.dat';
const res = await fetch('https://publicsuffix.org/list/public_suffix_list.dat', { headers: { 'user-agent': 'buez-pruefer (Sicherheits- und Barrierefreiheits-Check; +https://buezworks.ch/pruefer)' }, signal: AbortSignal.timeout(60000) });
if (!res.ok) { console.error(`PSL ${res.status}`); process.exit(1); }
const text = await res.text();
if (!text.startsWith('// This Source Code Form is subject to the terms of the Mozilla Public') || !text.includes('===BEGIN ICANN DOMAINS===') || !text.includes('===BEGIN PRIVATE DOMAINS===')) { console.error('PSL: Kopf oder Abschnitte fehlen – alte Datei bleibt'); process.exit(1); }
regelnLesen(text); const alt = fs.existsSync(ziel) ? fs.readFileSync(ziel, 'utf8') : '';
if (alt === text) { console.log('PSL unverändert'); process.exit(0); }
fs.writeFileSync(ziel, text); console.log(`→ ${ziel}: ${text.split('\n').length} Zeilen`);
