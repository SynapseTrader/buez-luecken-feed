//
//   VERSION  := [KOMPAT] KERN [VOR] [ZUSATZ]
//   KOMPAT   := ZAHL ".x-"                      (Drupal-Erweiterungen alter Form: «8.x-1.5» → Kern 1.5 für Drupal 8)
//   KERN     := ZAHL ("." ZAHL){0,3}            (fehlende Stellen = 0: «6.4» = «6.4.0»)
//   VOR      := [-._]? MARKE [-._]? [ZAHL]       MARKE ∈ dev < alpha|a < beta|b < rc|pre (Vorabversionen liegen VOR der Freigabe)
//   ZUSATZ   := "+" [0-9A-Za-z.-]+              (Build-Angabe, ohne Einfluss auf die Reihenfolge, SemVer 2.0 §10)
//
// Alles andere ist NICHT lesbar → null → das Urteil wird «unklar» (nie grün). Zahlen höchstens 9 Stellen (keine Rundung bei Number).
// Hersteller: WordPress (6.4.2, 6.5-RC1, 6.5-beta2), TYPO3 (12.4.10), Drupal (10.2.3, 7.98, 8.x-1.5), Joomla (5.1.2, 4.4.0-rc1), SemVer 2.0 ohne Build-Einfluss.
const MARKEN = { dev: 0, alpha: 1, a: 1, beta: 2, b: 2, rc: 3, pre: 3 };
const FREIGABE = 4;
const MUSTER = /^(?:(\d{1,9})\.x-)?(\d{1,9}(?:\.\d{1,9}){0,3})(?:[-._]?(dev|alpha|beta|rc|pre|a|b)[-._]?(\d{1,9})?)?(?:\+[0-9A-Za-z.-]+)?$/i;

/** → { kompat, kern: [4 Zahlen], vor: { rang, nr }, text } oder null */
export function versionLesen(text) {
  if (typeof text !== 'string') return null; const t = text.trim().replace(/^v(?=\d)/i, '');
  const m = MUSTER.exec(t); if (!m) return null;
  const kern = m[2].split('.').map(Number); while (kern.length < 4) kern.push(0);
  const vor = m[3] ? { rang: MARKEN[m[3].toLowerCase()], nr: m[4] ? Number(m[4]) : 0 } : { rang: FREIGABE, nr: 0 };
  return { kompat: m[1] ? Number(m[1]) : null, kern, vor, text: t };
}

/** Vergleich → -1 | 0 | 1; wirft bei unlesbarer Version (Aufrufer prüft vorher mit versionLesen) oder verschiedenem Kompat-Präfix */
export function vergleichen(a, b) {
  const x = typeof a === 'string' ? versionLesen(a) : a; const y = typeof b === 'string' ? versionLesen(b) : b;
  if (!x || !y) throw new Error(`Version nicht lesbar: ${!x ? a : b}`);
  if (x.kompat !== null && y.kompat !== null && x.kompat !== y.kompat) throw new Error('Versionen für verschiedene Kern-Generationen');
  for (let i = 0; i < 4; i++) if (x.kern[i] !== y.kern[i]) return x.kern[i] < y.kern[i] ? -1 : 1;
  if (x.vor.rang !== y.vor.rang) return x.vor.rang < y.vor.rang ? -1 : 1;
  if (x.vor.nr !== y.vor.nr) return x.vor.nr < y.vor.nr ? -1 : 1;
  return 0;
}

/**
 * Liegt eine Version in einem OSV-Bereich? Auswertung genau nach der OSV-Spezifikation (v1.9, «Evaluation»):
 *   vulnerable = false; for evt in sorted(range.events): introduced ≤ v → true; fixed ≤ v → false; last_affected < v → false.
 * Sortiert wird nach Version («0» zuerst), bei gleicher Version bleibt die gelieferte Reihenfolge; «limit» ist nur für GIT und wird übergangen.
 * → true | false | null (null = nicht entscheidbar: unlesbare Grenze, unbekanntes Ereignis, Kompat-Konflikt → «unklar»)
 */
export function imBereich(version, ereignisse) {
  const v = typeof version === 'string' ? versionLesen(version) : version; if (!v || !Array.isArray(ereignisse) || !ereignisse.length) return null;
  const ev = [];
  for (const [i, e] of ereignisse.entries()) {
    const eintraege = Object.entries(e || {}); if (eintraege.length !== 1) return null; const [art, wert] = eintraege[0];
    if (!['introduced', 'fixed', 'last_affected', 'limit'].includes(art) || typeof wert !== 'string') return null; if (art === 'limit') continue;
    const p = art === 'introduced' && wert === '0' ? null : versionLesen(wert); if (wert !== '0' && !p) return null; if (art !== 'introduced' && wert === '0') return null;
    ev.push({ art, p, i });
  }
  try {
    ev.sort((x, y) => (x.p === null ? (y.p === null ? x.i - y.i : -1) : y.p === null ? 1 : vergleichen(x.p, y.p) || x.i - y.i));
    let betroffen = false;
    for (const e of ev) {
      if (e.art === 'introduced') { if (e.p === null || vergleichen(v, e.p) >= 0) betroffen = true; }
      else if (e.art === 'fixed') { if (vergleichen(v, e.p) >= 0) betroffen = false; }
      else if (vergleichen(v, e.p) > 0) betroffen = false;
    }
    return betroffen;
  } catch { return null; }
}
