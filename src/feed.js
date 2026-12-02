// Der Feed enthält nur zugelassene Quellen (osvLesen filtert nach Lizenz) und keine Daten über Dritte. Die Seite rechnet das Alter im Browser (feedAlter).
import { kevLesen, osvLesen } from './abgleich.js';

export const FORMAT_FEED = 'buez-luecken-feed/1';
export const GELB_AB_STUNDEN = 6;
// OSV-Pakete je Produkt, die der Feed abfragt (Packagist); weitere Produkte erst mit geprüfter Quelle
export const OSV_PAKETE = [
  { produkt: 'wordpress', ecosystem: 'Packagist', name: 'roots/wordpress' }, { produkt: 'wordpress', ecosystem: 'Packagist', name: 'johnpbloch/wordpress-core' },
  { produkt: 'drupal', ecosystem: 'Packagist', name: 'drupal/core' }, { produkt: 'typo3', ecosystem: 'Packagist', name: 'typo3/cms-core' }, { produkt: 'joomla', ecosystem: 'Packagist', name: 'joomla/joomla-cms' }];

/**
 * Feed bauen. roh = { kev: <KEV-JSON>, osv: [{ paket, vulns: [OSV-JSON] , fehler? }] }, jetzt = Date
 * → { format, erstellt, kev: { stand, version, cves: [[cve, {datum, ransomware, name}]] }, osv: [Advisory], abdeckung: { produkt: datum }, verworfen, quellen }
 * Ein Produkt gilt nur als abgedeckt, wenn ALLE seine Pakete fehlerfrei abgefragt wurden.
 */
export function feedBauen(roh, jetzt = new Date()) {
  const kev = kevLesen(roh.kev); const tag = jetzt.toISOString().slice(0, 10);
  const alleOsv = []; const fehlerJeProdukt = new Map();
  for (const x of roh.osv || []) { const p = OSV_PAKETE.find((k) => k.name === x.paket?.name && k.ecosystem === x.paket?.ecosystem); if (!p) continue;
    if (x.fehler || !Array.isArray(x.vulns)) { fehlerJeProdukt.set(p.produkt, true); continue; } alleOsv.push(...x.vulns); if (!fehlerJeProdukt.has(p.produkt)) fehlerJeProdukt.set(p.produkt, false); }
  // doppelte OSV-Einträge (gleiche ID aus zwei Paketen) nur einmal
  const eindeutig = [...new Map(alleOsv.map((o) => [o.id, o])).values()];
  const o = osvLesen(eindeutig);
  const abdeckung = Object.fromEntries([...fehlerJeProdukt].filter(([, f]) => !f).map(([p]) => [p, tag]));
  return { format: FORMAT_FEED, erstellt: jetzt.toISOString(), kev: { stand: kev.stand, version: kev.version, cves: [...kev.cves] }, osv: o.hinweise, abdeckung, verworfen: o.verworfen,
    quellen: ['CISA Known Exploited Vulnerabilities Catalog (CC0 1.0; keine Billigung durch CISA)', 'OSV.dev (Daten je Quelle; hier nur GitHub Advisory Database, CC-BY 4.0)'] };
}

/** Feed (JSON) → Datenbasis für abgleichen() */
export function feedLaden(feed) {
  if (feed?.format !== FORMAT_FEED) throw new Error('Feed: Format unbekannt');
  return { kev: { stand: feed.kev.stand, version: feed.kev.version, cves: new Map(feed.kev.cves) }, hinweise: feed.osv, abdeckung: feed.abdeckung, quellen: feed.quellen, erstellt: feed.erstellt };
}

/** Alter des Feeds (auch im Browser nutzbar) → { stunden, gelb, tot } ; ungültiger Zeitstempel = tot */
export function feedAlter(feed, jetzt = new Date()) {
  const t = Date.parse(feed?.erstellt || ''); if (!Number.isFinite(t)) return { stunden: null, gelb: true, tot: true };
  const stunden = (jetzt.getTime() - t) / 3600000; return { stunden: Math.round(stunden * 10) / 10, gelb: stunden >= GELB_AB_STUNDEN || stunden < -0.1, tot: stunden >= 24 };
}
