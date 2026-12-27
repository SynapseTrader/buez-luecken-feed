# buez Lücken-Feed

Mehrmals täglich aktualisierter, öffentlicher Feed bekannter Sicherheitslücken für verbreitete Content-Management-Systeme (WordPress, Drupal, TYPO3, Joomla), erstellt von büez works für den Patch-Wache-Radar.

- `feed.json` (Format `buez-luecken-feed/1`) enthält einen Zeitstempel (`erstellt`). Ab 6 Stunden Alter zeigt die Website ein gelbes Band.
- Es sind nur öffentliche Daten. Hier liegen keine Geheimnisse und keine Angaben über einzelne Websites.

## Quellen und Lizenzen

- **CISA Known Exploited Vulnerabilities Catalog:** CC0 1.0. Ohne Billigung durch CISA oder DHS; es wird kein Logo verwendet.
- **GitHub Advisory Database:** © GitHub, Inc., CC BY 4.0, über OSV.dev.
- **Drupal Security Advisories:** Drupal Association, MIT, über OSV.dev.
- Andere OSV-Quellen werden verworfen, insbesondere solche mit Lizenz ohne kommerzielle Nutzung oder ohne Bearbeitungen.

- **Public Suffix List** (`public_suffix_list.dat`): Mozilla Public License 2.0, unverändert, Bezug nur von publicsuffix.org.

- **IANA-Liste der Top-Level-Domains** (`tlds-alpha-by-domain.txt`): öffentliche Daten der IANA, Bezug nur von data.iana.org.

## Wächter

- Feed und Totmann sind stündlich geplant. GitHub startet geplante Läufe seltener, gemessen im Dezember 2026 meist alle 6 Stunden, höchstens nach 18 Stunden.
- Ist der Feed 24 Stunden alt, die IANA-Liste älter als 3 Tage oder die PSL älter als 14 Tage, öffnet der Totmann ein Issue. Es ist immer höchstens eines offen, und es schliesst sich selbst. Ein zweiter, unabhängiger Wächter läuft ausserhalb von GitHub.

Der Code in diesem Repo (Skripte, Workflow) gehört büez works.
