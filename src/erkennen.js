// Quellen: <meta name="generator">, Asset-Pfade derselben Website (wp-includes, wp-content/plugins/<slug>, core/misc/drupal.js?v=, typo3conf/ext/<key>,
// media/system), und Readme-Dateien NUR, wenn die Seite selbst darauf verlinkt (der Aufrufer holt sie dann – robots.txt beachtet).
// Jeder Fund trägt seine Quelle und wie direkt sie ist: «direkt» (Generator, Readme) oder «indirekt» (Asset-Pfad, ver= ist oft nur ein Cache-Zähler).
import { versionLesen } from './version.js';

export const PRODUKTE = { wordpress: 'WordPress', typo3: 'TYPO3', drupal: 'Drupal', joomla: 'Joomla' };
const entities = (s) => String(s).replace(/&amp;/gi, '&').replace(/&#0*38;/g, '&').replace(/&quot;/gi, '"').replace(/&#0*39;|&apos;/gi, "'");
const sauberSlug = (s) => (/^[a-z0-9][a-z0-9_-]{0,99}$/i.test(s) ? s.toLowerCase() : null);

/** Attribut eines Tags lesen (Reihenfolge egal, Anführungszeichen " ' oder keine) */
function attr(tag, name) { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag); return m ? entities(m[1] ?? m[2] ?? m[3] ?? '') : null; }

/** Generator-Meta → [{ produkt, version|null, hinweis? }] */
export function generatorLesen(inhalt) {
  const g = String(inhalt || '').trim(); let m;
  if ((m = /^WordPress(?:\s+(\S+))?/i.exec(g))) return { produkt: 'wordpress', version: m[1] && versionLesen(m[1]) ? m[1] : null };
  if ((m = /^TYPO3(?:\s+CMS)?(?:\s+(\d\S*))?/i.exec(g))) return { produkt: 'typo3', version: m[1] && versionLesen(m[1]) && m[1].split('.').length >= 3 ? m[1] : null, ...(m[1] && m[1].split('.').length < 3 ? { hinweis: `nur Hauptversion ${m[1]}` } : {}) };
  if ((m = /^Drupal(?:\s+(\d+(?:\.\d+)*))?/i.exec(g))) return { produkt: 'drupal', version: m[1] && m[1].split('.').length >= 3 ? m[1] : null, ...(m[1] && m[1].split('.').length < 3 ? { hinweis: `nur Hauptversion ${m[1]}` } : {}) };
  if ((m = /^Joomla!?(?:\s+(\d+\.\d+\.\d+\S*))?/i.exec(g))) return { produkt: 'joomla', version: m[1] && versionLesen(m[1]) ? m[1] : null };
  return null;
}

/**
 * Startseite auswerten (rein, ohne Netz). seite = { url, html } → { funde: [...], readmeLinks: [url], hinweise: [] }
 * fund = { produkt ('wordpress' | 'wp-plugin:<slug>' | 'drupal' | 'typo3' | 'typo3-ext:<key>' | 'joomla'), version|null, quelle, direkt, beleg }
 */
export function erkennen({ url, html }) {
  const basis = new URL(url); const text = String(html || '').slice(0, 2_000_000).replace(/<!--[\s\S]*?-->/g, '').replace(/<template\b[\s\S]*?<\/template>/gi, '').replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1</script>'); const funde = new Map(); const readmeLinks = new Set(); const hinweise = [];
  const merke = (f) => { const alt = funde.get(f.produkt);
    if (!alt) { funde.set(f.produkt, f); return; }
    if (alt.widerspruch) { if (f.version && !alt.widerspruch.includes(f.version)) alt.widerspruch.push(f.version); return; }
    if (f.version && alt.version && f.version !== alt.version) { funde.set(f.produkt, { ...(alt.direkt ? alt : f), version: null, direkt: false, widerspruch: [alt.version, f.version], beleg: `${alt.beleg} | ${f.beleg}` }); return; }
    if (f.direkt && !alt.direkt) { funde.set(f.produkt, { ...f, version: f.version || alt.version, direkt: !!f.version && (!alt.version || alt.version === f.version) }); return; }
    if (!alt.version && f.version) funde.set(f.produkt, { ...alt, version: f.version, direkt: alt.direkt && f.direkt, beleg: `${alt.beleg} | ${f.beleg}` }); };
  for (const tag of text.match(/<meta\b[^>]*>/gi) || []) { if ((attr(tag, 'name') || '').toLowerCase() !== 'generator') continue;
    const g = generatorLesen(attr(tag, 'content')); if (g) merke({ ...g, quelle: 'generator', direkt: true, beleg: `meta generator «${String(attr(tag, 'content')).slice(0, 80)}»` }); }
  // Asset-Pfade: nur dieselbe Website (relative Pfade oder gleicher Host) – fremde CDNs sagen nichts über diese Installation
  const assets = [];
  for (const tag of text.match(/<(?:script|link|img|a|source)\b[^>]*>/gi) || []) for (const n of ['src', 'href']) { const w = attr(tag, n); if (!w) continue;
    let u; try { u = new URL(w, basis); } catch { continue; } if (!/^https?:$/.test(u.protocol) || u.hostname !== basis.hostname) continue; assets.push({ u }); }
  const kernVer = () => funde.get('wordpress')?.version || null;
  // zuerst Kern (für den Vergleich mit Plugin-ver=), dann Erweiterungen
  for (const { u } of assets) { const p = u.pathname; const ver = u.searchParams.get('ver'); const v = u.searchParams.get('v');
    if (/\/wp-includes\//.test(p)) merke({ produkt: 'wordpress', version: ver && versionLesen(ver) ? ver : null, quelle: 'asset', direkt: false, beleg: `${p}${ver ? `?ver=${ver}` : ''}` });
    else if (/\/core\/misc\/drupal(\.init)?\.js$/.test(p) || /\/sites\/(default|all)\/(files|modules|themes)\//.test(p)) merke({ produkt: 'drupal', version: v && versionLesen(v) && v.split('.').length >= 3 ? v : null, quelle: 'asset', direkt: false, beleg: `${p}${v ? `?v=${v}` : ''}` });
    else if (/\/typo3(conf|temp)\//.test(p)) merke({ produkt: 'typo3', version: null, quelle: 'asset', direkt: false, beleg: p });
    else if (/\/media\/(system|vendor)\/(js|css)\//.test(p)) merke({ produkt: 'joomla', version: null, quelle: 'asset', direkt: false, beleg: p }); }
  for (const { u } of assets) { const p = u.pathname; const ver = u.searchParams.get('ver'); let m;
    if ((m = /\/wp-content\/plugins\/([^/]+)\//.exec(p))) { const slug = sauberSlug(m[1]); if (!slug) continue;
      // ver= gleich der Kern-Version ist der WordPress-Standard (das Plugin hat keine eigene gesetzt) → keine Plugin-Version
      const eigen = ver && versionLesen(ver) && ver !== kernVer() ? ver : null;
      merke({ produkt: `wp-plugin:${slug}`, version: eigen, quelle: 'asset', direkt: false, beleg: `${p}${ver ? `?ver=${ver}` : ''}`, ...(ver && !eigen ? { hinweis: 'ver= entspricht der WordPress-Version' } : {}) }); }
    else if ((m = /\/typo3conf\/ext\/([^/]+)\//.exec(p))) { const key = sauberSlug(m[1]); if (key) merke({ produkt: `typo3-ext:${key}`, version: null, quelle: 'asset', direkt: false, beleg: p }); }
    // Readme nur, wenn die Seite selbst darauf verlinkt (kein Raten)
    if (/(^|\/)readme\.(txt|html)$/i.test(p)) readmeLinks.add(u.href); }
  if (text.length >= 2_000_000) hinweise.push('Seite gekürzt ausgewertet');
  return { funde: [...funde.values()], readmeLinks: [...readmeLinks].slice(0, 2), hinweise };
}

/** Verlinkte Readme auswerten: WordPress-Kern (readme.html «Version x») oder Plugin (readme.txt «Stable tag: x») → Teil-Fund oder null */
export function readmeLesen(urlStr, text) {
  const u = new URL(urlStr); const t = String(text || '').slice(0, 200_000); let m;
  if ((m = /\/wp-content\/plugins\/([^/]+)\/readme\.txt$/i.exec(u.pathname))) { const slug = sauberSlug(m[1]); const s = /^\s*Stable tag:\s*(\S+)/mi.exec(t);
    return slug && s && versionLesen(s[1]) ? { produkt: `wp-plugin:${slug}`, version: s[1], quelle: 'readme', direkt: false, beleg: `${u.pathname} «Stable tag: ${s[1]}»` } : null; }
  if (/\/readme\.html$/i.test(u.pathname) && /WordPress/i.test(t)) { const v = /<br\s*\/?>\s*Version\s+(\d[\w.-]*)/i.exec(t) || /\bVersion\s+(\d+\.\d+(?:\.\d+)?)\b/.exec(t);
    return v && versionLesen(v[1]) ? { produkt: 'wordpress', version: v[1], quelle: 'readme', direkt: true, beleg: `${u.pathname} «Version ${v[1]}»` } : null; }
  return null;
}
