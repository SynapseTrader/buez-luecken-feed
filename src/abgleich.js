// Ergebnis je Fund: «betroffen» | «nicht-betroffen» | «unklar», immer mit Quelle und Datum. Unklar ist NIE grün.
// Lizenzen (SICHERHEIT-KI-SCHUTZ-BEREICH.md §1): KEV CC0; OSV nur Quellen mit CC0, CC-BY oder MIT (Chainguard und Unbekanntes ausgeschlossen);
// Hersteller-Advisories ohne Lizenz (TYPO3, Joomla) nur als Fakten (Produkt, Bereich, CVE) mit Link aufs Original. WPScan und Patchstack nicht.
import { versionLesen, imBereich, vergleichen } from './version.js';
import { PRODUKTE } from './erkennen.js';

export const STAND_MAX_TAGE = 7; // ältere Datenstände ergeben «unklar»
// OSV: Lizenz je ID-Präfix (nur zugelassene; alles andere wird verworfen und gezählt)
export const OSV_LIZENZ = { 'GHSA-': 'CC-BY-4.0', 'DRUPAL-': 'MIT' }; // DRUPAL-Präfix beim ersten echten Abruf bestätigt (02.12.2026: 93 Einträge)
export const QUELLENANGABE = { 'CC-BY-4.0': 'GitHub Advisory Database (GitHub, Inc.), CC BY 4.0, via OSV.dev', MIT: 'Drupal Security Advisories (Drupal Association), MIT, via OSV.dev', Fakten: 'Hersteller-Advisory (nur Fakten, Original verlinkt)' };
const AUSGESCHLOSSEN = /^CGA-/; // Chainguard (CC-BY-NC-ND)
// OSV-Pakete → unsere Produktkennung
const PAKET = { 'Packagist:drupal/core': 'drupal', 'Packagist:drupal/drupal': 'drupal', 'Packagist:typo3/cms-core': 'typo3', 'Packagist:typo3/cms': 'typo3', 'Packagist:joomla/joomla-cms': 'joomla', 'Packagist:johnpbloch/wordpress-core': 'wordpress', 'Packagist:roots/wordpress': 'wordpress' };
const paketProdukt = (eco, name) => PAKET[`${eco}:${name}`] || (eco === 'Packagist' && /^wpackagist-plugin\/([a-z0-9_-]+)$/.exec(name) ? `wp-plugin:${/^wpackagist-plugin\/(.+)$/.exec(name)[1]}` : null)
  || (eco === 'Packagist' && /^drupal\/([a-z0-9_]+)$/.exec(name) ? `drupal-modul:${name.slice(7)}` : null);
const CVE = /^CVE-\d{4}-\d{4,}$/;

/** CISA KEV (JSON-Feed) → { stand, cves: Map(cve → { datum, ransomware }) }; wirft bei falschem Format */
export function kevLesen(json) {
  const j = typeof json === 'string' ? JSON.parse(json) : json; if (!j || !Array.isArray(j.vulnerabilities)) throw new Error('KEV: Format unbekannt');
  const cves = new Map(); for (const v of j.vulnerabilities) if (CVE.test(v?.cveID || '')) cves.set(v.cveID, { datum: v.dateAdded || null, ransomware: v.knownRansomwareCampaignUse === 'Known', name: String(v.vulnerabilityName || '').slice(0, 200) });
  return { stand: String(j.dateReleased || '').slice(0, 10) || null, version: j.catalogVersion || null, cves };
}

/** OSV-Einträge (Liste von OSV-JSON) → { hinweise: [Advisory], verworfen: { lizenz, ohneProdukt } } */
export function osvLesen(liste) {
  const out = []; const verworfen = { lizenz: 0, ohneProdukt: 0 };
  for (const o of liste || []) { const id = String(o?.id || ''); const praefix = Object.keys(OSV_LIZENZ).find((p) => id.startsWith(p));
    if (!praefix || AUSGESCHLOSSEN.test(id)) { verworfen.lizenz++; continue; }
    for (const a of o.affected || []) { const produkt = paketProdukt(a?.package?.ecosystem, a?.package?.name); if (!produkt) { verworfen.ohneProdukt++; continue; }
      const bereiche = (a.ranges || []).filter((r) => r.type === 'ECOSYSTEM' || r.type === 'SEMVER').map((r) => r.events);
      const nurGit = (a.ranges || []).length > 0 && !bereiche.length;
      out.push({ id, aliases: (o.aliases || []).filter((x) => CVE.test(x)), produkt, bereiche, versionen: Array.isArray(a.versions) ? a.versions : [], nurGit,
        quelle: 'OSV', lizenz: OSV_LIZENZ[praefix], url: `https://osv.dev/vulnerability/${encodeURIComponent(id)}`, datum: String(o.modified || o.published || '').slice(0, 10) || null }); } }
  return { hinweise: out, verworfen };
}

/** Hersteller-Advisory, von Hand oder per Feed normalisiert: { id, cve[], produkt, bereiche: [[events]], url, datum } – nur Fakten, Link aufs Original */
export function herstellerLesen(liste) {
  return (liste || []).filter((h) => h?.id && h?.produkt && Array.isArray(h.bereiche) && /^https:\/\//.test(h.url || '')).map((h) => ({ id: String(h.id), aliases: (h.cve || []).filter((x) => CVE.test(x)), produkt: h.produkt, bereiche: h.bereiche, versionen: [], nurGit: false, quelle: 'Hersteller', lizenz: 'Fakten', url: h.url, datum: h.datum || null }));
}

/**
 * Datenbasis: { kev, hinweise: [Advisory], abdeckung: { produkt: 'JJJJ-MM-TT' } } – nur genau genannte Produkte gelten als geprüft (R6: kein Platzhalter «wp-plugin:*»).
 * Ein Produkt ohne Eintrag ist nicht geprüft → unklar (keine Daten heisst nicht «keine Lücke»). KEV-Stand älter als 7 Tage → unklar (B2).
 */
export function abgleichen(fund, daten, { heute = new Date() } = {}) {
  const name = produktName(fund.produkt); const stand = Object.hasOwn(daten.abdeckung || {}, fund.produkt) ? daten.abdeckung[fund.produkt] : null;
  const basis = { produkt: fund.produkt, name, version: fund.version, quelle: fund.quelle, direkt: !!fund.direkt, widerspruch: fund.widerspruch || null, beleg: fund.beleg };
  const kev = (h) => h.aliases.map((c) => daten.kev?.cves?.get(c)).find(Boolean) || null;
  const mitKev = (h) => ({ id: h.id, cve: h.aliases, url: h.url, datum: h.datum, quelle: h.quelle, lizenz: h.lizenz, quellenangabe: QUELLENANGABE[h.lizenz] || null, kev: kev(h) ? { datum: kev(h).datum, ransomware: kev(h).ransomware } : null, behobenAb: behobenAb(h) });
  const liste = (daten.hinweise || []).filter((h) => h.produkt === fund.produkt);
  const ausgenutztBekannt = liste.filter((h) => kev(h)).map(mitKev);
  const unklar = (grund, extra = {}) => ({ ...basis, urteil: 'unklar', grund, ausgenutztBekannt, ...extra });
  const alterTage = (d) => (heute - new Date(`${d}T00:00:00Z`)) / 86400000; const frisch = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && alterTage(d) >= -1 && alterTage(d) <= STAND_MAX_TAGE;
  if (!stand) return unklar('keine geprüfte Datenquelle für dieses Produkt');
  if (!frisch(stand)) return unklar(`Datenstand ${stand} älter als ${STAND_MAX_TAGE} Tage`, { datenstand: stand });
  if (!frisch(daten.kev?.stand)) return unklar(`Stand der CISA-Liste ${daten.kev?.stand || 'unbekannt'} älter als ${STAND_MAX_TAGE} Tage`, { datenstand: stand });
  const treffer = []; let offen = false;
  if (fund.version && versionLesen(fund.version)) for (const h of liste) { if (h.nurGit) { offen = true; continue; }
    let r = h.versionen.includes(fund.version); for (const ev of h.bereiche) { const x = imBereich(fund.version, ev); if (x === true) r = true; else if (x === null) offen = true; }
    if (r) treffer.push(mitKev(h)); }
  if (treffer.length) return { ...basis, urteil: 'betroffen', datenstand: stand, kevStand: daten.kev.stand, treffer: treffer.sort((x, y) => Number(!!y.kev) - Number(!!x.kev)), ausgenutzt: treffer.some((t) => t.kev) };
  if (fund.widerspruch) return unklar(`widersprüchliche Versionen (${fund.widerspruch.join(' / ')})`, { datenstand: stand });
  if (!fund.version || !versionLesen(fund.version)) return unklar('Version nicht feststellbar', { datenstand: stand });
  if (offen) return unklar('mindestens ein Hinweis lässt sich für diese Version nicht entscheiden', { datenstand: stand });
  // «nicht betroffen» nur mit direkt gelesener, widerspruchsfreier Version; eine Version aus einem Dateipfad oder «Stable tag» kann veraltet oder ein Cache-Zähler sein
  if (!fund.direkt) return unklar('Version nur indirekt abgeleitet (Dateipfad oder Readme)', { datenstand: stand });
  return { ...basis, urteil: 'nicht-betroffen', datenstand: stand, kevStand: daten.kev.stand, geprueft: liste.length, ausgenutztBekannt };
}

/**
 * EINE Urteilsquelle wie urteil() im Kurz-Check. Kopfsatz, Status und Details lesen NUR daraus.
 * → { stufe: 'betroffen'|'nicht-betroffen'|'unklar', ampel, beruhigend: bool, grund }
 * «beruhigend» (= darf «keine bekannte Lücke» sagen) nur bei nicht-betroffen mit direkter, widerspruchsfreier Version, geprüfter Quelle und ohne KEV-Eintrag für das Produkt in der geprüften Version.
 */
export function urteil(e) {
  if (!e || !['betroffen', 'nicht-betroffen', 'unklar'].includes(e.urteil)) return { stufe: 'unklar', ampel: 'grau', beruhigend: false, grund: 'kein Ergebnis' };
  if (e.urteil === 'betroffen') return { stufe: 'betroffen', ampel: 'rot', beruhigend: false, grund: e.ausgenutzt ? 'aktiv ausgenutzt' : 'bekannte Lücke' };
  const gruen = e.urteil === 'nicht-betroffen' && e.direkt === true && !e.widerspruch && !!e.datenstand && !!e.version;
  if (!gruen) return { stufe: 'unklar', ampel: 'grau', beruhigend: false, grund: e.grund || 'nicht sicher beurteilbar' };
  return { stufe: 'nicht-betroffen', ampel: 'gruen', beruhigend: true, grund: 'keine bekannte Lücke nach Datenstand' };
}

/** Kleinste «fixed»-Grenze eines Hinweises (für «behoben ab») oder null */
function behobenAb(h) { const f = h.bereiche.flatMap((ev) => ev.map((e) => e?.fixed).filter((x) => typeof x === 'string' && versionLesen(x)));
  let min = null; for (const x of f) { try { if (!min || vergleichen(x, min) < 0) min = x; } catch { return null; } } return min; }
export function produktName(p) { const [art, n] = String(p).split(':'); return PRODUKTE[art] || (art === 'wp-plugin' ? `WordPress-Erweiterung «${n}»` : art === 'typo3-ext' ? `TYPO3-Erweiterung «${n}»` : art === 'drupal-modul' ? `Drupal-Modul «${n}»` : p); }
