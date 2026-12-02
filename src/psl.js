// passende Regeln suchen (auch Wildcard «*.x» und Ausnahme «!y.x»); eine Ausnahme gewinnt; sonst die Regel mit den meisten Labels; ohne Regel gilt «*».
// Öffentliches Suffix = Regel (bei Ausnahme ohne das linke Label); registrierbare Domain = Suffix + ein Label. ICANN- und Privat-Abschnitt zählen beide.
import fs from 'node:fs';
let REGELN = null;
export function regelnLesen(text) {
  const r = { normal: new Set(), wild: new Set(), ausnahme: new Set() };
  for (const zeile of String(text).split('\n')) { const t = zeile.trim().split(/\s/)[0]; if (!t || t.startsWith('//')) continue; const x = t.toLowerCase();
    if (x.startsWith('!')) r.ausnahme.add(x.slice(1)); else if (x.startsWith('*.')) r.wild.add(x.slice(2)); else r.normal.add(x); }
  if (r.normal.size < 5000) throw new Error('PSL unvollständig'); return r;
}
const regeln = () => (REGELN ??= regelnLesen(fs.readFileSync(new URL('../public_suffix_list.dat', import.meta.url), 'utf8')));
/** Öffentliches Suffix eines (Punycode-)Namens */
export function oeffentlichesSuffix(name, r = regeln()) {
  const l = String(name).toLowerCase().replace(/\.$/, '').split('.'); if (!l[0]) return null;
  for (let i = 0; i < l.length; i++) { const kandidat = l.slice(i).join('.'); if (r.ausnahme.has(kandidat)) return l.slice(i + 1).join('.'); }
  for (let i = 0; i < l.length; i++) { const kandidat = l.slice(i).join('.'); const rest = l.slice(i + 1).join('.');
    if (r.normal.has(kandidat)) return kandidat; if (i + 1 < l.length && r.wild.has(rest)) return kandidat; }
  return l[l.length - 1]; // Standardregel «*»
}
/** Registrierbare Domain (eTLD+1) oder null, wenn der Name selbst ein öffentliches Suffix ist */
export function registrierbar(name, r = regeln()) {
  const n = String(name).toLowerCase().replace(/\.$/, ''); const s = oeffentlichesSuffix(n, r); if (!s || n === s) return null;
  const vor = n.slice(0, -(s.length + 1)).split('.'); return `${vor[vor.length - 1]}.${s}`;
}
