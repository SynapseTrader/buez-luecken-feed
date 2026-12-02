// passende Regeln suchen (auch Wildcard «*.x» und Ausnahme «!y.x»); eine Ausnahme gewinnt; sonst die Regel mit den meisten Labels; ohne Regel gilt «*».
// R22 F1: Regeln UND Eingaben werden in A-Labels (Punycode, IDNA/UTS #46 über url.domainToASCII) normalisiert – verglichen wird nur im A-Label-Raum.
// R22 F2: delegierte TLDs = einstufige Regeln im ICANN-Abschnitt; Spezial-/interne Namen (RFC 6761/6762/8375/9476/7686 u. a.) erkennt speziell().
import fs from 'node:fs';
import { domainToASCII, domainToUnicode } from 'node:url';
let REGELN = null;
/** Ein Name in A-Labels, klein, ohne Schlusspunkt – oder null (ungültig nach UTS #46) */
// R23 F1: auch ASCII-Eingaben werden geprüft – LDH (Buchstaben, Ziffern, Bindestrich; kein Bindestrich am Label-Anfang/-Ende; «--» an Stelle 3–4 nur
// als «xn--»), Längen (Label 1–63, Name ≤ 253), und jedes xn--Label im Rundlauf (dekodieren und neu kodieren nach UTS #46 muss dasselbe ergeben).
// Unterstrich-Labels (z. B. «_domainkey», «_dmarc») sind in DNS-Namen üblich und erlaubt, aber nur als ganzes Label mit führendem Unterstrich.
const labelGueltig = (l) => { if (l.length < 1 || l.length > 63) return false;
  if (/^_[a-z0-9_-]*$/.test(l)) return true;
  if (!/^[a-z0-9-]+$/.test(l) || l.startsWith('-') || l.endsWith('-')) return false;
  if (l.slice(2, 4) === '--') { if (!l.startsWith('xn--')) return false; const u = domainToUnicode(l); if (!u || u === l || domainToASCII(u) !== l) return false; }
  return true; };
export function aLabel(name) {
  const roh = String(name ?? '').trim().replace(/\.$/, '').toLowerCase(); if (!roh || roh.length > 253) return null;
  const n = /^[\x21-\x7e]+$/.test(roh) ? roh : (domainToASCII(roh) || '').toLowerCase().replace(/\.$/, '');
  return n && n.length <= 253 && n.split('.').every(labelGueltig) ? n : null;
}
const regelLabel = (x) => { const a = domainToASCII(x); return a ? a.toLowerCase() : x.toLowerCase(); };
export function regelnLesen(text) {
  const r = { normal: new Set(), wild: new Set(), ausnahme: new Set(), icannTld: new Set() }; let icann = false;
  for (const zeile of String(text).split('\n')) {
    if (zeile.includes('===BEGIN ICANN DOMAINS===')) icann = true; if (zeile.includes('===END ICANN DOMAINS===')) icann = false;
    const t = zeile.trim().split(/\s/)[0]; if (!t || t.startsWith('//')) continue; const x = t.toLowerCase();
    if (x.startsWith('!')) r.ausnahme.add(regelLabel(x.slice(1))); else if (x.startsWith('*.')) r.wild.add(regelLabel(x.slice(2)));
    else { const a = regelLabel(x); r.normal.add(a); if (icann && !a.includes('.')) r.icannTld.add(a); }
  }
  if (r.normal.size < 5000 || r.icannTld.size < 1000) throw new Error('PSL unvollständig'); return r;
}
const regeln = () => (REGELN ??= regelnLesen(fs.readFileSync(new URL('../public_suffix_list.dat', import.meta.url), 'utf8')));
/** Öffentliches Suffix eines Namens (A-Label-Raum) */
export function oeffentlichesSuffix(name, r = regeln()) {
  const n = aLabel(name); if (!n) return null; const l = n.split('.');
  for (let i = 0; i < l.length; i++) { const kandidat = l.slice(i).join('.'); if (r.ausnahme.has(kandidat)) return l.slice(i + 1).join('.'); }
  for (let i = 0; i < l.length; i++) { const kandidat = l.slice(i).join('.'); const rest = l.slice(i + 1).join('.');
    if (r.normal.has(kandidat)) return kandidat; if (i + 1 < l.length && r.wild.has(rest)) return kandidat; }
  return l[l.length - 1]; // Standardregel «*»
}
/** Registrierbare Domain (eTLD+1, A-Labels) oder null, wenn der Name selbst ein öffentliches Suffix ist */
export function registrierbar(name, r = regeln()) {
  const n = aLabel(name); if (!n) return null; const s = oeffentlichesSuffix(n, r); if (!s || n === s) return null;
  const vor = n.slice(0, -(s.length + 1)).split('.'); return `${vor[vor.length - 1]}.${s}`;
}
// R23 B1: Delegation aus der IANA-Root-Liste (vendor/iana, täglich über den Feed-Workflow aktualisiert); Stand aus der Kopfzeile
export const IANA_MAX_TAGE = 7;
let IANA = null;
export function ianaLesen(text) { const zeilen = String(text).split('\n'); const m = /^# Version (\d{10}), Last Updated (.+)$/.exec(zeilen[0] || ''); if (!m) throw new Error('IANA: Kopf fehlt');
  const tlds = new Set(zeilen.slice(1).map((z) => z.trim().toLowerCase()).filter((z) => z && !z.startsWith('#'))); if (tlds.size < 1000) throw new Error('IANA unvollständig');
  const stand = new Date(m[2].replace(/^\w+ /, '').replace(/ +/g, ' ')); return { version: m[1], stand: Number.isNaN(stand.getTime()) ? null : stand, tlds }; }
const iana = () => (IANA ??= ianaLesen(fs.readFileSync(new URL('../tlds-alpha-by-domain.txt', import.meta.url), 'utf8')));
export const ianaStand = () => { const i = iana(); return { version: i.version, stand: i.stand ? i.stand.toISOString().slice(0, 10) : null }; };
/** Ist die TLD in der Root delegiert? → true | false | null (null = IANA-Liste älter als 7 Tage oder ohne Stand → nicht eindeutig) */
export function tldDelegiert(name, { heute = new Date(), i = iana() } = {}) {
  const n = aLabel(name); if (!n) return false; if (!i.stand || (heute - i.stand) / 86400000 > IANA_MAX_TAGE) return null; return i.tlds.has(n.split('.').pop()); }
// Spezial- und interne Namen (RFC 2606, 6761, 6762, 8375, 9476, 7686, ICANN-Empfehlung .internal; übliche interne .corp/.home/.lan)
export const SPEZIAL = ['local', 'localhost', 'test', 'example', 'invalid', 'alt', 'onion', 'arpa', 'internal', 'corp', 'home', 'lan', 'intranet', 'private', 'localdomain'];
export function speziell(name) { const n = aLabel(name); if (!n) return true; const tld = n.split('.').pop(); return SPEZIAL.includes(tld) || /(^|\.)home\.arpa$/.test(n); }
