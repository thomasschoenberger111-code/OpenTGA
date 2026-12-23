# Prüfung des vorhandenen Programms

Erzeugt mit `node tga/tools/bestand.js`. Verglichen werden Maße und Zahlen in `web/src/` mit den Daten in `tga/data/`. Am Programm ist nichts geändert.

**106 Werte verglichen: 54 gleich, 8 abweichend, 44 ohne Quelle.**

## Abweichend

| Wert | Stelle | Programm | Wissen | Datensatz |
| --- | --- | --- | --- | --- |
| Stahlrohr DN15, Wanddicke | web/src/calc.js, CATALOG | 2,6 | 2,65 | gewinderohr-m-DN15 |
| Stahlrohr DN20, Wanddicke | web/src/calc.js, CATALOG | 2,6 | 2,65 | gewinderohr-m-DN20 |
| Stahlrohr DN25, Wanddicke | web/src/calc.js, CATALOG | 3,2 | 3,25 | gewinderohr-m-DN25 |
| Stahlrohr DN32, Wanddicke | web/src/calc.js, CATALOG | 3,2 | 3,25 | gewinderohr-m-DN32 |
| Stahlrohr DN40, Wanddicke | web/src/calc.js, CATALOG | 3,2 | 3,25 | gewinderohr-m-DN40 |
| Stahlrohr DN50, Wanddicke | web/src/calc.js, CATALOG | 3,6 | 3,65 | gewinderohr-m-DN50 |
| Stahlrohr DN65, Wanddicke | web/src/calc.js, CATALOG | 3,6 | 3,65 | gewinderohr-m-DN65 |
| Stahlrohr DN80, Wanddicke | web/src/calc.js, CATALOG | 4 | 4,05 | gewinderohr-m-DN80 |

## Ohne Quelle

Diese Zahlen rechnet das Programm, in `tga/data/` gibt es dafür keinen Beleg. Das heißt nicht, dass sie falsch sind.

| Wert | Stelle | Programm | offene Frage |
| --- | --- | --- | --- |
| Kupferrohr 12x1, da | web/src/calc.js, CATALOG | 12 | keine Quelle in tga/data |
| Kupferrohr 12x1, Wanddicke | web/src/calc.js, CATALOG | 1 | keine Quelle in tga/data |
| Kupferrohr 15x1, da | web/src/calc.js, CATALOG | 15 | keine Quelle in tga/data |
| Kupferrohr 15x1, Wanddicke | web/src/calc.js, CATALOG | 1 | keine Quelle in tga/data |
| Kupferrohr 54x2, da | web/src/calc.js, CATALOG | 54 | keine Quelle in tga/data |
| Kupferrohr 54x2, Wanddicke | web/src/calc.js, CATALOG | 2 | keine Quelle in tga/data |
| Kupferrohr 64x2, da | web/src/calc.js, CATALOG | 64 | keine Quelle in tga/data |
| Kupferrohr 64x2, Wanddicke | web/src/calc.js, CATALOG | 2 | keine Quelle in tga/data |
| Kupferrohr 76.1x2, da | web/src/calc.js, CATALOG | 76,1 | keine Quelle in tga/data |
| Kupferrohr 76.1x2, Wanddicke | web/src/calc.js, CATALOG | 2 | keine Quelle in tga/data |
| Kupferrohr 88.9x2, da | web/src/calc.js, CATALOG | 88,9 | keine Quelle in tga/data |
| Kupferrohr 88.9x2, Wanddicke | web/src/calc.js, CATALOG | 2 | keine Quelle in tga/data |
| Mehrschichtverbundrohr 16x2 | web/src/calc.js, CATALOG | 16 | keine Quelle in tga/data |
| Mehrschichtverbundrohr 20x2 | web/src/calc.js, CATALOG | 20 | keine Quelle in tga/data |
| Mehrschichtverbundrohr 26x3 | web/src/calc.js, CATALOG | 26 | keine Quelle in tga/data |
| Mehrschichtverbundrohr 32x3 | web/src/calc.js, CATALOG | 32 | keine Quelle in tga/data |
| Mehrschichtverbundrohr 40x3.5 | web/src/calc.js, CATALOG | 40 | keine Quelle in tga/data |
| Mehrschichtverbundrohr 50x4 | web/src/calc.js, CATALOG | 50 | keine Quelle in tga/data |
| Mehrschichtverbundrohr 63x4.5 | web/src/calc.js, CATALOG | 63 | keine Quelle in tga/data |
| Rauheit copper | web/src/calc.js, CATALOG | 0,002 | k-kupfer |
| Rauheit steel | web/src/calc.js, CATALOG | 0,045 | k-stahl |
| Rauheit mlcp | web/src/calc.js, CATALOG | 0,007 | k-kupfer |
| Geschwindigkeit Heizung, höchstens | web/src/calc.js, DEFAULT_CRITERIA | 0,7 | v-heizung |
| Druckgefälle Heizung, höchstens | web/src/calc.js, DEFAULT_CRITERIA | 150 | v-heizung |
| Zeta elbow_90 | web/src/calc.js, DEFAULT_CRITERIA | 1 | zeta-rohr |
| Zeta elbow_45 | web/src/calc.js, DEFAULT_CRITERIA | 0,4 | zeta-rohr |
| Zeta tee_through | web/src/calc.js, DEFAULT_CRITERIA | 0,4 | zeta-rohr |
| Zeta tee_branch | web/src/calc.js, DEFAULT_CRITERIA | 1,3 | zeta-rohr |
| Abfluss liegend DN 40, Abflussvermögen | web/src/systems.js, DRAIN_DN | 0,5 | abfluss-liegend |
| Abfluss liegend DN 50, Abflussvermögen | web/src/systems.js, DRAIN_DN | 0,9 | abfluss-liegend |
| Abfluss liegend DN 70, Abflussvermögen | web/src/systems.js, DRAIN_DN | 1,9 | abfluss-liegend |
| Abfluss liegend DN 90, Abflussvermögen | web/src/systems.js, DRAIN_DN | 3,3 | abfluss-liegend |
| Abfluss liegend DN 100, Abflussvermögen | web/src/systems.js, DRAIN_DN | 4,4 | abfluss-liegend |
| Abfluss liegend DN 125, Abflussvermögen | web/src/systems.js, DRAIN_DN | 7,9 | abfluss-liegend |
| Abfluss liegend DN 150, Abflussvermögen | web/src/systems.js, DRAIN_DN | 12,8 | abfluss-liegend |
| Rauheit Wickelfalzrohr | web/src/vent.js, AIR | 0,15 | k-wickelfalz |
| Dichte Luft | web/src/vent.js, AIR | 1,2 | luft-stoffwerte |
| Viskosität Luft · 10⁵ | web/src/vent.js, AIR | 1,51 | luft-stoffwerte |
| Wärmekapazität Luft | web/src/vent.js, AIR; web/src/heat.js | 0,34 | rho-cp-luft |
| Abluft Küche | web/src/vent.js, EXT_DWELL | 40 | ab-bad-wc-kueche |
| Abluft Bad | web/src/vent.js, EXT_DWELL | 40 | ab-bad-wc-kueche |
| Abluft WC | web/src/vent.js, EXT_DWELL | 20 | ab-bad-wc-kueche |
| Geschwindigkeit Wohnung bis 100 m³/h, höchstens | web/src/vent.js, ventVmax | 2,5 | v-kanal |
| Geschwindigkeit Wohnung über 100 m³/h, höchstens | web/src/vent.js, ventVmax | 3 | v-kanal |

## Gezeichnetes Netz im Beispielhaus

Das Programm legt 998 Leitungsstücke. Ihre Geometrie entsteht aus einem Durchmesser an der Linie, nicht aus einem Bauteil mit Quelle; Bögen und T-Stücke haben kein eigenes Bauteil. 622 Stücke haben einen Außendurchmesser, den kein Rohr und kein Kanal in `tga/data/details.json` hat:

| System im Programm | da mm | Stücke | m |
| --- | --- | --- | --- |
| el | 9 | 340 | 442,1 |
| el | 13 | 12 | 12,8 |
| pe | 10 | 7 | 45,3 |
| pwc | 16 | 37 | 21,2 |
| pwc | 20 | 11 | 2,5 |
| pwc | 26 | 12 | 8,5 |
| pwc | 32 | 8 | 14,6 |
| pwh | 16 | 46 | 16,4 |
| pwh | 20 | 25 | 7,1 |
| pwh | 26 | 3 | 4,4 |
| pwhc | 16 | 47 | 12,1 |
| rw | 110 | 8 | 26,1 |
| ww | 40 | 4 | 2,3 |
| ww | 50 | 27 | 14,1 |
| ww | 110 | 35 | 18,9 |
