# Wissen TGA

Erzeugt aus `tga/data/` mit `node tga/tools/wissen.js`. Nicht von Hand ändern.

- **Kein Wert ist geprüft.** In den Daten steht überall `geprueft: false`, bis der Planer ihn an der Quelle bestätigt.
- Die Normtexte lagen nicht vor. Die Zahlen stammen aus amtlichen Richtlinien, Herstellerunterlagen und Fachveröffentlichungen, die die Norm nennen.
- Lesart je Quelle: `text` = Originaltext gelesen, `auszug` = Textauszug der Seite, `wiedergabe` = von einem Lesewerkzeug wiedergegeben, Tabellen können verschoben sein. Diese zuerst prüfen.
- Was fehlt, steht in [OFFENE_FRAGEN.md](OFFENE_FRAGEN.md).

## Heizung

### Innentemperaturen

| Raum | Wert | Einheit | Norm | Quelle |
| --- | --- | --- | --- | --- |
| Wohn- und Schlafräume | 20 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Büro, Sitzung, Ausstellung, Schalterhalle | 20 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Flure und Treppenräume innerhalb der Nutzungseinheit | 20 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Hotelzimmer | 20 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Verkaufsräume | 20 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Unterrichtsräume | 20 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Bäder, Umkleiden, Untersuchungsräume | 24 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| WC-Räume | 20 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| beheizte Nebenräume außerhalb von Wohnungen | 15 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Gewerbe, schwere Tätigkeit stehend | 15 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Gewerbe, mittelschwere Tätigkeit stehend | 17 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Gewerbe, leichte Tätigkeit sitzend | 20 | °C | DIN/TS 12831-1 (Norm-Innentemperaturen) | [AUSSCHR-HZG](#ausschr-hzg), S. 19 |
| Kita, allgemeiner Richtwert | 20 | °C | DGUV Regel 102-602 | [DGUV-102-602](#dguv-102-602), S. 28 |
| Kita, Kleinkinder (21 bis 22 °C) | 21 | °C | DGUV Regel 102-602 | [DGUV-102-602](#dguv-102-602), S. 28 |
| Kita, Waschräume | 24 | °C | DGUV Regel 102-602 | [DGUV-102-602](#dguv-102-602), S. 28 |
| Kita, Schlafräume | 18 | °C | DGUV Regel 102-602 | [DGUV-102-602](#dguv-102-602), S. 28 |
| Kita, Wickelbereich, mindestens | 24 | °C | DGUV Regel 102-602 | [DGUV-102-602](#dguv-102-602), S. 63 |
| Kita, Küche, mindestens | 18 | °C | DGUV Regel 102-602 | [DGUV-102-602](#dguv-102-602), S. 53 |

### Wärmebrückenzuschlag und Luftdichtheit

| Bedingung | Wert | Einheit | Norm | Quelle |
| --- | --- | --- | --- | --- |
| Kategorie A | 0,05 | W/(m²K) | DIN/TS 12831-1 | [AUSSCHR-HZG](#ausschr-hzg), S. 12 |
| Kategorie B | 0,03 | W/(m²K) | DIN/TS 12831-1 | [AUSSCHR-HZG](#ausschr-hzg), S. 12 |
| vorwiegend Innendämmung, durchstoßende Massivbauteile | 0,15 | W/(m²K) | DIN/TS 12831-1 | [AUSSCHR-HZG](#ausschr-hzg), S. 12 |
| übrige Fälle | 0,1 | W/(m²K) | DIN/TS 12831-1 | [AUSSCHR-HZG](#ausschr-hzg), S. 12; [SBZ-HEIZLAST-2005](#sbz-heizlast-2005), Kasten Wärmebrückenzuschlag: 0,1 ohne bauseitige Berücksichtigung |
| Luftdichtheit hoch | 2 | m³/(h·m²) bei 50 Pa | DIN/TS 12831-1:2020-04, Tabelle 11 | [BEUTH-ERRATA](#beuth-errata), Beispiel Einfamilienhaus |
| Abschirmung normal | 0,05 | – | DIN/TS 12831-1:2020-04, Tabelle 13 | [BEUTH-ERRATA](#beuth-errata), Beispiel Einfamilienhaus |

Dieselbe Quelle nennt für die zurückgezogene DIN EN 12831 0,10 ohne und 0,15 mit Anschlüssen nach DIN 4108 Beiblatt 2. Das wirkt vertauscht und ist nicht übernommen.

### Heizkörper

| Größe | Wert | Einheit | Norm | Quelle |
| --- | --- | --- | --- | --- |
| Norm-Übertemperatur 75/65/20 | 49,83 | K | DIN EN 442 | [RECHNER-HK](#rechner-hk), nachgerechnet: 10 / ln(55/45) |
| Exponent n, Plattenheizkörper (Richtwert; maßgebend ist das Datenblatt) | 1,3 | – | DIN EN 442 | [RECHNER-HK](#rechner-hk), Voreinstellung |
| Oberflächentemperatur bei möglichem Kontakt, höchstens | 60 | °C | DGUV Regel 102-602 | [DGUV-102-602](#dguv-102-602), S. 29 |

Umrechnung: Q = Q_N · (ΔT_ln / 49,83)^n mit ΔT_ln = (T_V − T_R) / ln((T_V − T_i) / (T_R − T_i)).

## Sanitär

### Berechnungsdurchfluss und Mindestfließdruck

| Entnahmestelle | kalt l/s | warm l/s | p min bar | DN | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- |
| Mischbatterie Dusche | 0,15 | 0,15 | 1 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle; [SHK-BSP](#shk-bsp), Beispiel 1 |
| Mischbatterie Badewanne | 0,15 | 0,15 | 1 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle; [SHK-BSP](#shk-bsp), Beispiel 1 |
| Mischbatterie Waschtisch | 0,07 | 0,07 |  | 15 | DIN 1988-300, Tabelle 2 | [SHK-BSP](#shk-bsp), Beispiel 1; [PLAN-2021](#plan-2021), Strangschema Trinkwasser |
| Bidet | 0,07 | 0,07 |  | 15 | DIN 1988-300, Tabelle 2 | [SHK-BSP](#shk-bsp), Beispiel 1 |
| WC-Spülkasten, Füllventil | 0,13 | 0 | 0,5 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle; [SHK-BSP](#shk-bsp), Beispiel 1; [PLAN-2021](#plan-2021), Strangschema Trinkwasser |
| Haushaltsgeschirrspüler | 0,07 | 0 | 0,5 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle |
| Haushaltswaschmaschine | 0,15 | 0 | 0,5 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle **strittig:** Mindestfließdruck: eine Stelle desselben Portals nennt 1,0 bar, die Tabelle 0,5 bar |
| Druckspüler Urinal | 0,3 | 0 | 1 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle; [PLAN-2021](#plan-2021), Strangschema Trinkwasser |
| Auslaufventil ohne Luftsprudler | 0,3 | 0 | 0,5 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle; [PLAN-2021](#plan-2021), Strangschema Trinkwasser, Zapfstelle |
| Auslaufventil ohne Luftsprudler | 0,5 | 0 | 0,5 | 20 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle |
| Auslaufventil ohne Luftsprudler | 1 | 0 | 0,5 | 25 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle |
| Auslaufventil mit Luftsprudler | 0,15 | 0 | 1 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle |
| Druckspüler WC | 0,7 | 0 | 1,2 | 15 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle |
| Druckspüler WC | 1 | 0 | 1,2 | 20 | DIN 1988-300, Tabelle 2 | [HTD-FLIESS](#htd-fliess), Tabelle **strittig:** Fließdruck-Spalte im Auszug verschoben |
| Mischbatterie Küchenspüle | 0,07 | 0,07 |  | 15 | DIN 1988-300, Tabelle 2 | [PLAN-2021](#plan-2021), Spüle auf dem Strangschema mit 0,07 **strittig:** SHK Profi rechnet im Beispiel 2 mit 0,10 l/s |

### Spitzendurchfluss V_S = a · (ΣV_R)^b − c

| Nutzung | a | b | c | Norm | Quelle |
| --- | --- | --- | --- | --- | --- |
| Wohngebäude, betreutes Wohnen, Seniorenheim | 1,48 | 0,19 | 0,94 | DIN 1988-300, Tabelle 3 | [SHK-1988](#shk-1988), Tabelle 1 |
| Bettenhaus im Krankenhaus | 0,75 | 0,44 | 0,18 | DIN 1988-300, Tabelle 3 | [SHK-1988](#shk-1988), Tabelle 1 |
| Hotel | 0,7 | 0,48 | 0,13 | DIN 1988-300, Tabelle 3 | [SHK-1988](#shk-1988), Tabelle 1 |
| Schule, Verwaltungsgebäude | 0,91 | 0,31 | 0,38 | DIN 1988-300, Tabelle 3 | [SHK-1988](#shk-1988), Tabelle 1; [PLAN-2021](#plan-2021), 30 Teilstrecken nachgerechnet, alle auf 0,01 l/s gleich |
| Pflegeheim | 1,4 | 0,14 | 0,92 | DIN 1988-300, Tabelle 3 | [SHK-1988](#shk-1988), Tabelle 1 |

### Regeln und Hygiene

| Regel | Wert | Einheit | Norm | Quelle |
| --- | --- | --- | --- | --- |
| In einer Nutzungseinheit zählen je Teilstrecke höchstens die zwei größten Berechnungsdurchflüsse |  |  | DIN 1988-300 | [SHK-BSP](#shk-bsp), Beispiel 1, TS 3 bis 6 |
| Zwei Nutzungseinheiten: Summe ihrer Spitzendurchflüsse, höchstens der Wert der Formel; der kleinere gilt |  |  | DIN 1988-300 | [SHK-BSP](#shk-bsp), Beispiel 2, 4a/4b und 5a/5b |
| Hausanschlussleitung: höchste Fließgeschwindigkeit | 2 | m/s | DIN 1988-300 | [KSB-DEA](#ksb-dea), Berechnung Volumenstrom |
| Kaltwasser spätestens 30 s nach dem Öffnen, höchstens | 25 | °C | DIN 1988-200, 3.6 | [FHMS-HEWING](#fhms-hewing), Folie 3.6 |
| Warmwasser spätestens 30 s nach dem Öffnen, mindestens | 55 | °C | DIN 1988-200, 3.6 | [FHMS-HEWING](#fhms-hewing), Folie 3.6 |
| Großanlage: Austritt Trinkwassererwärmer, mindestens | 60 | °C | DVGW W 551 | [DGKH-HAUFE](#dgkh-haufe); [UBA-MUC](#uba-muc) |
| Großanlage: Zirkulationssystem, nicht unter | 55 | °C | DVGW W 551 | [UBA-MUC](#uba-muc) |
| Großanlage ab Speicherinhalt über | 400 | l | DVGW W 551 | [BAUNETZ-LEGIO](#baunetz-legio) |
| Großanlage ab Leitungsinhalt über | 3 | l | DVGW W 551 | [BAUNETZ-LEGIO](#baunetz-legio); [UBA-MUC](#uba-muc) |
| Entnahmestellen für Kinder, höchstens | 43 | °C | DGUV Regel 102-602 | [DGUV-102-602](#dguv-102-602), S. 40 |

### Anschlusswerte DU

| Gegenstand | DU l/s | Norm | Quelle |
| --- | --- | --- | --- |
| Waschtisch, Bidet | 0,5 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1; [EWE-SW](#ewe-sw) |
| Dusche ohne Stöpsel | 0,6 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1; [EWE-SW](#ewe-sw) |
| Dusche mit Stöpsel, Badewanne | 0,8 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1; [EWE-SW](#ewe-sw) |
| Einzelurinal mit Spülkasten | 0,8 | DIN EN 12056-2 / DIN 1986-100, System I | [EWE-SW](#ewe-sw) |
| Einzelurinal mit Druckspüler | 0,5 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| Urinal ohne Wasserspülung | 0,1 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| Küchenspüle | 0,8 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| Geschirrspüler | 0,8 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| Waschmaschine bis 6 kg | 0,8 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| Waschmaschine bis 12 kg | 1,5 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| WC mit 4,0/4,5-l-Spülkasten | 1,8 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| WC mit 6-l-Spülung | 2 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| WC mit 9-l-Spülung | 2,5 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| Bodenablauf DN 50 | 0,8 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| Bodenablauf DN 70 | 1,5 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |
| Bodenablauf DN 100 | 2 | DIN EN 12056-2 / DIN 1986-100, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 3, Tabelle 1 |

### Abflusskennzahl K, Q_ww = K · √ΣDU, mindestens der größte einzelne DU

| Nutzung | K | Norm | Quelle |
| --- | --- | --- | --- |
| unregelmäßige Benutzung: Wohnhaus, Pension, Büro | 0,5 | DIN EN 12056-2 | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 3; [EWE-SW](#ewe-sw), Wohnungsbau K = 0,5; [PLAN-2021](#plan-2021), Grundplan: ΣDU 73,1 ergibt 4,28 l/s |
| regelmäßige Benutzung: Krankenhaus, Schule, Restaurant, Hotel | 0,7 | DIN EN 12056-2 | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 3 |
| häufige Benutzung: öffentliche Einrichtungen | 1 | DIN EN 12056-2 | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 3 |

### Unbelüftete Sammelanschlussleitungen, höchste ΣDU

| DN | di mm | K 0,5 | K 0,7 | K 1,0 | L max m | Bedingung | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 50 | 44 | 1 | 1 | 0,8 | 4 |  | DIN 1986-100, unbelüftet | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 4 |
| 60 | 56 | 2 | 2 | 1 | 4 |  | DIN 1986-100, unbelüftet | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 4 |
| 70 | 68 | 9 | 4,6 | 2,2 | 4 | keine WCs | DIN 1986-100, unbelüftet | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 4 |
| 80 | 75 | 13 | 8 | 4 | 4 | höchstens zwei WCs | DIN 1986-100, unbelüftet | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 4 |
| 90 | 79 | 13 | 10 | 5 | 4 | höchstens zwei WCs | DIN 1986-100, unbelüftet | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 4 |
| 100 | 96 | 16 | 12 | 6,4 | 10 |  | DIN 1986-100, unbelüftet | [SBZ-SW-2008](#sbz-sw-2008), S. 5, Tabelle 4 |

| Regel | Norm | Quelle |
| --- | --- | --- |
| unbelüftete Einzelanschlussleitung: Länge höchstens 4 m, höchstens drei 90°-Bögen, Höhe höchstens 1 m | DIN 1986-100 | [SBZ-SW-2008](#sbz-sw-2008), S. 4 |

### Fallleitungen, Q_max in l/s

| DN | di mm | Hauptlüftung | mit Innenradius | mit Nebenlüftung | Nebenlüftung + Innenradius | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 60 | 56 | 0,5 | 0,7 | 0,7 | 0,9 | DIN EN 12056-2, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Tabelle 5 |
| 70 | 68 | 1,5 | 2 | 2 | 2,6 | DIN EN 12056-2, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Tabelle 5 |
| 80 | 75 | 2 | 2,6 | 2,6 | 3,4 | DIN EN 12056-2, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Tabelle 5 |
| 90 | 79 | 2,7 | 3,5 | 3,5 | 4,6 | DIN EN 12056-2, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Tabelle 5 |
| 100 | 96 | 4 | 5,2 | 5,6 | 7,3 | DIN EN 12056-2, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Tabelle 5 |
| 125 | 113 | 5,8 | 7,6 | 8,4 | 10 | DIN EN 12056-2, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Tabelle 5 |
| 150 | 146 | 9,5 | 12,4 | 14,1 | 18,3 | DIN EN 12056-2, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Tabelle 5 |
| 200 | 184 | 16 | 21 | 21 | 27,3 | DIN EN 12056-2, System I | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Tabelle 5 |

| Regel | DN | Norm | Quelle |
| --- | --- | --- | --- |
| Fallleitung mit bis zu vier Küchenabläufen, mindestens | 70 | DIN EN 12056-2 | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Fußnote |
| Fallleitung mit WCs 4 oder 6 l, mindestens | 80 | DIN EN 12056-2 | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Fußnote |
| Fallleitung mit WCs 7,5 oder 9 l, mindestens | 100 | DIN EN 12056-2 | [SBZ-SW-2008](#sbz-sw-2008), S. 8, Fußnote |

### Gefälle

| Regel | Wert | Einheit | v min m/s | v max m/s | h/di | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- | --- |
| liegende Leitung im Gebäude, Mindestgefälle | 0,5 | cm/m | 0,5 |  | 0,5 | DIN 1986-100 | [SBZ-SW-2008](#sbz-sw-2008), S. 10–11 |
| Grundleitung außerhalb des Gebäudes, Mindestgefälle 1:DN |  |  | 0,7 | 2,5 | 0,7 | DIN 1986-100 | [SBZ-SW-2008](#sbz-sw-2008), S. 10–11 |

## Lüftung

### Wohnungen

| Formel | Norm | Quelle |
| --- | --- | --- |
| q = −0,002·A² + 1,15·A + 11  [m³/h], A = Fläche der Nutzungseinheit in m² | DIN 1946-6 (Fassung 2019; Formel in IKZ 10/2022 ohne Ausgabejahr) | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |

| Stufe | Faktor | Norm | Quelle |
| --- | --- | --- | --- |
| Reduzierte Lüftung | 0,7 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| Nennlüftung | 1 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| Intensivlüftung | 1,3 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |

| Belegung | Wärmeschutz | f_WS (Feuchteschutz) | Norm | Quelle |
| --- | --- | --- | --- | --- |
| gering (ab 40 m² je Person) | hoch (mind. WSchV 95) | 0,2 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| gering (ab 40 m² je Person) | gering | 0,3 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| hoch (unter 40 m² je Person) | hoch (mind. WSchV 95) | 0,3 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| hoch (unter 40 m² je Person) | gering | 0,4 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |

| Infiltration | Wind | e_z | n50 | Norm | Quelle |
| --- | --- | --- | --- | --- | --- |
| eingeschossig | schwach | 0,04 |  | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| eingeschossig | stark | 0,08 |  | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| mehrgeschossig | schwach | 0,06 |  | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| mehrgeschossig | stark | 0,09 |  | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| Bestandsgebäude, Standardwert |  |  | 4,5 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |

| Raum | m³/h | Norm | Quelle |
| --- | --- | --- | --- |
| Kellerraum (Hobbyraum) | 20 | DIN 1946-6, Tabelle 16 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 41 |
| Kochnische | 40 | DIN 1946-6, Tabelle 16 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 41 |
| Sauna, Fitnessraum | 40 | DIN 1946-6, Tabelle 16 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 41 |
| fensterloses Bad, planmäßig | 40 | DIN 18017-3 | [HTD-18017](#htd-18017) |
| fensterloses Bad, bedarfsgeführt realisierbar | 60 | DIN 18017-3 | [HTD-18017](#htd-18017) |
| fensterloser Toilettenraum (Hälfte der Werte) | 20 | DIN 18017-3 | [HTD-18017](#htd-18017) |

| Zuluftraum | Anteil | ± | m³/h je Person mind. | Norm | Quelle |
| --- | --- | --- | --- | --- | --- |
| Wohnzimmer | 3 | 0,5 |  | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| Schlaf- und Kinderzimmer | 2 | 1 | 15 | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |
| Ess-, Arbeits-, Gästezimmer | 1,5 | 0,5 |  | DIN 1946-6 | [IKZ-LUEFT-2022](#ikz-lueft-2022), S. 42 |

### Nichtwohngebäude

| Kategorie | m³/h je Person | m³/(h·m²) sehr schadstoffarm | schadstoffarm | nicht schadstoffarm | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- |
| I | 36 | 1,8 | 3,6 | 7,2 | DIN EN 16798-1 | [FGK-174](#fgk-174), Tabelle 1; [WKO-16798](#wko-16798), 10/7/4 l/s je Person, 1,0/0,7/0,4 l/(s·m²) |
| II | 25 | 1,3 | 2,5 | 5 | DIN EN 16798-1 | [FGK-174](#fgk-174), Tabelle 1; [WKO-16798](#wko-16798), 10/7/4 l/s je Person, 1,0/0,7/0,4 l/(s·m²) |
| III | 14 | 0,7 | 1,4 | 2,9 | DIN EN 16798-1 | [FGK-174](#fgk-174), Tabelle 1; [WKO-16798](#wko-16798), 10/7/4 l/s je Person, 1,0/0,7/0,4 l/(s·m²) |

| Regel | Wert | Einheit | Norm | Quelle |
| --- | --- | --- | --- | --- |
| Außenluft je Person nicht unter | 4 | l/s | DIN EN 16798-1 | [WKO-16798](#wko-16798), Fußnote; [FGK-174](#fgk-174), Kategorie III |

## Brandschutz

Gelesen wurde die LAR Baden-Württemberg vom November 2025. Sie beruht auf der MLAR 2020. Für jedes Projekt gilt die Fassung des Landes, in Hannover die niedersächsische.

### Leitungen

| Abschnitt | Regel | Zahlen | Norm | Quelle |
| --- | --- | --- | --- | --- |
| 4.1.1 | Ausnahme: Gebäudeklassen 1 und 2 und kleine Nutzungseinheiten | a_max_m2 = 400; geschosse_max = 2 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.1.1, S. 5 |
| 4.1.3 | Mindestabstand zwischen Abschottungen, Schächten, Kanälen und zu anderen Öffnungen, wenn der Nachweis nichts nennt | abstand_mm = 50 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.1.3, S. 5 |
| 4.2 | einzelne Kabel oder Bündel durch feuerhemmende Wände ohne Abschottung | d_max_mm = 50; spalt_mineral_mm = 50; schmelz_min_C = 1000 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.2, S. 5 |
| 4.3.1 | Rohr aus nichtbrennbaren Baustoffen, Beschichtung bis 2 mm | da_max_mm = 160; beschichtung_max_mm = 2; abstand_faktor = 1 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.3.1, S. 6 |
| 4.3.1 | brennbares Rohr für nichtbrennbare Medien, Installationsrohr | da_max_mm = 32; abstand_faktor = 5 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.3.1, S. 6 |
| 4.3.1 | Mindestdicke von Wand oder Decke | dicke_mm = feuerbeständig: 80; hochfeuerhemmend: 70; feuerhemmend: 60 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.3.1, S. 6 |
| 4.3.2 | Restspalt bei eigenem Durchbruch | spalt_mineral_mm = 50; spalt_schaum_mm = 15; schmelz_min_C = 1000 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.3.2, S. 6 |
| 4.3.3 | gedämmtes Rohr: Dämmung im Durchgang nichtbrennbar, Abstand zwischen Dämmungen | abstand_mm = 50; schmelz_min_C = 1000; huelle_max_mm = 0,5 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.3.3, S. 6 |
| 4.3.3 | weiterführende brennbare Dämmung: beidseitig Stahlblech oder nichtbrennbare Dämmung | laenge_mm = 500 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.3.3, S. 6 |
| 4.3.4 | Rohr durch Decke im Wandschlitz oder in der Wandecke | da_max_mm = 110; putz_mm = 15; platte_mm = 25 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 4.3.4, S. 6–7 |
| 3.2.1 | offene Verlegung in Fluren, Gebäudeklassen 1 bis 3, Nutzungseinheit | a_max_m2 = 200 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 3.2.1, S. 3 |
| 5.3.1 | Funktionserhalt: Löschanlagen, Rauchabzug, Bettenaufzüge und Ähnliches | minuten = 90 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 5.3.1, S. 8 |
| 5.3.2 | Funktionserhalt: Sicherheitsbeleuchtung, Brandmeldung, Alarmierung | minuten = 30 | LAR / MLAR | [LAR-BW-2025](#lar-bw-2025), Abschnitt 5.3.2, S. 8 |

### Lüftung

| Abschnitt | Regel | Zahlen | Norm | Quelle |
| --- | --- | --- | --- | --- |
| 3.2.1 | Durchtritt durch raumabschließende Bauteile: Brandschutzklappe, mindestens feuerhemmend | klasse_min = feuerhemmend | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 3.2.1, S. 6–7 |
| 4.2 | thermische Auslösung, höchstens | wert = 72; einheit = °C; warmluft = 95 | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 4.2, S. 8 |
| 5.2.1.2 | Restöffnung mit Mineralfaser verschließen | spalt_mineral_mm = 50; schmelz_min_C = 1000 | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 5.2.1.2, S. 11 |
| 7.1 | Wohnungen und Nutzungseinheiten bis 200 m²: Absperrvorrichtung statt Brandschutzklappe | a_max_m2 = 200; hauptleitung_max_cm2 = 2000 | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 7.1, S. 14–15 |
| 7.2 | Bad- und WC-Lüftung nach DIN 18017-3: Absperrvorrichtung zulässig, nicht zur Trennung von Brandabschnitten innerhalb eines Geschosses | anschluss_max_cm2 = 350; hauptleitung_max_cm2 = 1000 | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 7.2, S. 15–16 |
| 7.2 | Schacht über 1000 cm²: Restquerschnitt mit Mörtel | dicke_mm = 100 | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 7.2, S. 16 |
| 8.1 | Abluftleitung gewerblicher Küchen ab Austritt aus der Küche | klasse = L 90 | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 8.1, S. 16 |
| 8.4 | Reinigungsöffnung an jeder Richtungsänderung, genügt mit | wert = 3600; einheit = cm² | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 8.4, S. 17 |
| 5.1.2 | Mündung zu brennbaren Außenwänden und Fenstern, mindestens | wert = 2,5; einheit = m | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 5.1.2, S. 9 |
| 5.2.1.3 | Leitung über 85 °C zu ungeschützten brennbaren Bauteilen, mindestens | wert = 40; einheit = cm | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 5.2.1.3, S. 11 |
| 5.2.1.1 | Dehnung von Stahlleitungen im Brandfall | wert = 10; einheit = mm/m | M-LüAR | [MLUEAR-2020](#mluear-2020), Abschnitt 5.2.1.1, S. 11 |

### Flucht- und Rettungsplan

| Feld | Regel | Norm | Quelle |
| --- | --- | --- | --- |
| massstab | vorzugsweise 1:100 | ASR A1.3 | [HAUFE-FLUCHT](#haufe-flucht) |
| massstab | kleinster Maßstab 1:250 | DIN ISO 23601 | [BAUNETZ-FLUCHT](#baunetz-flucht) |
| format | mindestens DIN A3, in einzelnen Räumen (Hotel, Klasse) auch A4 | ASR A1.3 | [HAUFE-FLUCHT](#haufe-flucht); [BAUNETZ-FLUCHT](#baunetz-flucht) |
| farbe | farbig | ASR A1.3 | [HAUFE-FLUCHT](#haufe-flucht) |
| lagerichtig | lagerichtig zum Standort des Betrachters | ASR A1.3 | [HAUFE-FLUCHT](#haufe-flucht) |
| standort | Standpunkt angeben | DIN ISO 23601 | [BAUNETZ-FLUCHT](#baunetz-flucht) |
| legende | Legende | DIN ISO 23601 | [BAUNETZ-FLUCHT](#baunetz-flucht) |
| fluchtwege | Fluchtwege vollflächig grün | DIN ISO 23601 | [BAUNETZ-FLUCHT](#baunetz-flucht) |
| sammelplatz | Lage der Sammelplätze | DIN ISO 23601 | [BAUNETZ-FLUCHT](#baunetz-flucht) |

### Feuerwehrplan

| Feld | Regel | Norm | Quelle |
| --- | --- | --- | --- |
| raster | Raster, das 10 m erkennen lässt; große Übersichtspläne 20 oder 30 m | DIN 14095 | [FW-HANNOVER](#fw-hannover), 2.4; [FW-WERL](#fw-werl), 6.6 |
| rasterachsen | Raster flächendeckend, oben und unten mit Buchstaben, seitlich mit Ziffern | Vorgabe Feuerwehr Hannover | [FW-HANNOVER](#fw-hannover), 2.4 |
| textteil | allgemeine Objektinformationen als Textteil | DIN 14095 | [FW-HANNOVER](#fw-hannover) |
| uebersichtsplan | Übersichtsplan mit Nachbarschaft und Straßen | DIN 14095 | [FW-HANNOVER](#fw-hannover) |
| geschossplan | Geschosspläne ohne Nachbarschaft, Raster 10 × 10 m | DIN 14095 | [FW-HANNOVER](#fw-hannover) |
| farbe-loeschwasser | Löschwasser: blau | DIN 14095, Tabelle 1 | [FW-HANNOVER](#fw-hannover); [LFBK-RLP-2025](#lfbk-rlp-2025) |
| farbe-befahrbar | befahrbare Flächen: grau | DIN 14095, Tabelle 1 | [FW-HANNOVER](#fw-hannover) |
| massstabsleiste | Maßstabsleiste, Übersicht 10, 20 oder 50 m, Geschosse 10 m | Vorgabe Feuerwehr Münster | [FW-MUENSTER](#fw-muenster), 1 |
| symbole | Symbole nach DIN 14034-6, ASR A1.3 und DIN EN ISO 7010 | DIN 14095 | [FW-MUENSTER](#fw-muenster), 1 |

### Feuerwehr-Laufkarte

| Feld | Regel | Norm | Quelle |
| --- | --- | --- | --- |
| raster | Raster 20 m im Lageplan, 10 m im Geschossplan, unten und links | Vorgabe Wetteraukreis | [WETTERAU-LK](#wetterau-lk) |
| laufrichtung | Vorder- und Rückseite in Laufrichtung ausrichten | DIN 14675 | [WETTERAU-LK](#wetterau-lk) |
| vorderseite-rueckseite | Vorder- und Rückseite | DIN 14675 | [WETTERAU-LK](#wetterau-lk) |
| symbole | nur Farben und Symbole nach DIN 14675, DIN 14034-6 und DIN 14095 | DIN 14675 | [BB-LK-2026](#bb-lk-2026), 2 |

## Rohre und Luftleitungen

| Bezeichnung | Typ | Material | da mm | s mm | di mm | kg/m | l/m | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DN15 | Rohr | Stahl | 21,3 | 2,65 | 16 | 1,22 | 0,2 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN20 | Rohr | Stahl | 26,9 | 2,65 | 21,6 | 1,58 | 0,37 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN25 | Rohr | Stahl | 33,7 | 3,25 | 27,2 | 2,44 | 0,58 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN32 | Rohr | Stahl | 42,4 | 3,25 | 35,9 | 3,14 | 1,01 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN40 | Rohr | Stahl | 48,3 | 3,25 | 41,8 | 3,61 | 1,37 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN50 | Rohr | Stahl | 60,3 | 3,65 | 53 | 5,1 | 2,21 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN65 | Rohr | Stahl | 76,1 | 3,65 | 68,8 | 6,52 | 3,72 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN80 | Rohr | Stahl | 88,9 | 4,05 | 80,8 | 8,47 | 5,13 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN100 | Rohr | Stahl | 114,3 | 4,5 | 105,3 | 12,19 | 8,71 | DIN EN 10255, mittlere Reihe | [SIKLA-ROHRE](#sikla-rohre), Gewinderohr; [LANDEFELD-410](#landefeld-410), S. 410 **strittig:** Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm |
| DN15 | Rohr | Stahl | 21,3 | 2 | 17,3 | 0,952 | 0,235 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN20 | Rohr | Stahl | 26,9 | 2 | 22,9 | 1,23 | 0,412 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN25 | Rohr | Stahl | 33,7 | 2,3 | 29,1 | 1,78 | 0,665 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN32 | Rohr | Stahl | 42,4 | 2,6 | 37,2 | 2,55 | 1,09 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN40 | Rohr | Stahl | 48,3 | 2,6 | 43,1 | 2,93 | 1,46 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN50 | Rohr | Stahl | 60,3 | 2,9 | 54,5 | 4,11 | 2,33 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN80 | Rohr | Stahl | 88,9 | 3,2 | 82,5 | 6,76 | 5,34 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN100 | Rohr | Stahl | 114,3 | 3,6 | 107,1 | 9,83 | 9 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN125 | Rohr | Stahl | 139,7 | 4 | 131,7 | 13,4 | 13,6 | DIN EN 10220 / DIN EN 10216 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN15 | Rohr | Stahl | 21,3 | 1,8 | 17,7 | 0,866 | 0,246 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN20 | Rohr | Stahl | 26,9 | 1,8 | 23,3 | 1,11 | 0,426 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN25 | Rohr | Stahl | 33,7 | 2 | 29,7 | 1,56 | 0,692 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN32 | Rohr | Stahl | 42,4 | 2,3 | 37,8 | 2,27 | 1,12 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN40 | Rohr | Stahl | 48,3 | 2,3 | 43,7 | 2,61 | 1,5 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN50 | Rohr | Stahl | 60,3 | 2,3 | 55,7 | 3,29 | 2,44 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN80 | Rohr | Stahl | 88,9 | 2,9 | 83,1 | 6,15 | 5,42 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN100 | Rohr | Stahl | 114,3 | 3,2 | 107,9 | 8,77 | 9,14 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| DN125 | Rohr | Stahl | 139,7 | 3,6 | 132,5 | 12,1 | 13,8 | DIN EN 10220 / DIN EN 10217 | [KSB-10220](#ksb-10220), Abb. 4 |
| 22x1 | Rohr | Kupfer | 22 | 1 | 20 | 0,587 | 0,314 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 28x1 | Rohr | Kupfer | 28 | 1 | 26 | 0,755 | 0,531 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 28x1,5 | Rohr | Kupfer | 28 | 1,5 | 25 | 1,111 | 0,491 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 35x1,2 | Rohr | Kupfer | 35 | 1,2 | 32,6 | 1,134 | 0,835 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 35x1,5 | Rohr | Kupfer | 35 | 1,5 | 32 | 1,405 | 0,804 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 42x1,2 | Rohr | Kupfer | 42 | 1,2 | 39,6 | 1,369 | 1,232 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 42x1,5 | Rohr | Kupfer | 42 | 1,5 | 39 | 1,699 | 1,195 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 54x1,5 | Rohr | Kupfer | 54 | 1,5 | 51 | 2,202 | 2,043 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 18x1 | Rohr | Kupfer | 18 | 1 | 16 | 0,475 | 0,201 | DIN EN 1057 | [WIELAND-CU](#wieland-cu), Rohr in Stangen und Ringen |
| 15x1 | Rohr | Edelstahl | 15 | 1 | 13 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| 18x1 | Rohr | Edelstahl | 18 | 1 | 16 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| 22x1,2 | Rohr | Edelstahl | 22 | 1,2 | 19,6 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| 28x1,2 | Rohr | Edelstahl | 28 | 1,2 | 25,6 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| 35x1,5 | Rohr | Edelstahl | 35 | 1,5 | 32 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| 42x1,5 | Rohr | Edelstahl | 42 | 1,5 | 39 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| 54x1,5 | Rohr | Edelstahl | 54 | 1,5 | 51 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| 64x2 | Rohr | Edelstahl | 64 | 2 | 60 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| 76,1x2 | Rohr | Edelstahl | 76,1 | 2 | 72,1 |  |  | Pressrohr, wie im Ausführungsplan 2021 | [PLAN-2021](#plan-2021), Strangschemata, Hinweis Werkstoff Edelstahl |
| DN 63 | Luftkanal rund | Stahl verzinkt | 63,9 | 0,45 | 63 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 80 | Luftkanal rund | Stahl verzinkt | 80,9 | 0,45 | 80 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 100 | Luftkanal rund | Stahl verzinkt | 100,9 | 0,45 | 100 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 125 | Luftkanal rund | Stahl verzinkt | 125,9 | 0,45 | 125 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 160 | Luftkanal rund | Stahl verzinkt | 161 | 0,5 | 160 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 200 | Luftkanal rund | Stahl verzinkt | 201 | 0,5 | 200 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 250 | Luftkanal rund | Stahl verzinkt | 251 | 0,5 | 250 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 315 | Luftkanal rund | Stahl verzinkt | 316,1 | 0,55 | 315 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 400 | Luftkanal rund | Stahl verzinkt | 401,1 | 0,55 | 400 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 500 | Luftkanal rund | Stahl verzinkt | 501,4 | 0,7 | 500 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 630 | Luftkanal rund | Stahl verzinkt | 631,4 | 0,7 | 630 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 800 | Luftkanal rund | Stahl verzinkt | 801,6 | 0,8 | 800 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 1000 | Luftkanal rund | Stahl verzinkt | 1001,8 | 0,9 | 1000 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| DN 1250 | Luftkanal rund | Stahl verzinkt | 1251,8 | 0,9 | 1250 |  |  | DIN EN 1506 | [LINDAB-SR](#lindab-sr), Maßtabelle; [VDE-1506](#vde-1506), S. 84 |
| 16x2,25 | Rohr | Verbundrohr | 16 | 2,25 | 11,5 |  |  | Herstellermaß | [MEPLA-TD](#mepla-td), Tabelle 18 |
| 20x2,5 | Rohr | Verbundrohr | 20 | 2,5 | 15 |  |  | Herstellermaß | [MEPLA-TD](#mepla-td), Tabelle 18 |
| 26x3 | Rohr | Verbundrohr | 26 | 3 | 20 |  |  | Herstellermaß | [MEPLA-TD](#mepla-td), Tabelle 18; [MEPLA-DBL](#mepla-dbl), Tabelle 68 |
| 32x3 | Rohr | Verbundrohr | 32 | 3 | 26 |  |  | Herstellermaß | [MEPLA-TD](#mepla-td), Tabelle 18; [MEPLA-DBL](#mepla-dbl), Tabelle 68 |
| 40x3,5 | Rohr | Verbundrohr | 40 | 3,5 | 33 |  |  | Herstellermaß | [MEPLA-TD](#mepla-td), Tabelle 18; [MEPLA-DBL](#mepla-dbl), Tabelle 68 |
| 50x4 | Rohr | Verbundrohr | 50 | 4 | 42 |  |  | Herstellermaß | [MEPLA-TD](#mepla-td), Tabelle 18; [MEPLA-DBL](#mepla-dbl), Tabelle 68 |
| 63x4,5 | Rohr | Verbundrohr | 63 | 4,5 | 54 |  |  | Herstellermaß | [MEPLA-TD](#mepla-td), Tabelle 18; [MEPLA-DBL](#mepla-dbl), Tabelle 68 |
| HT DN/OD 32 | Rohr | PP | 32 | 1,8 | 28,4 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEM |
| HT DN/OD 40 | Rohr | PP | 40 | 1,8 | 36,4 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEM |
| HT DN/OD 50 | Rohr | PP | 50 | 1,8 | 46,4 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEM |
| HT DN/OD 75 | Rohr | PP | 75 | 1,9 | 71,2 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEM |
| HT DN/OD 90 | Rohr | PP | 90 | 2,2 | 85,6 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEM |
| HT DN/OD 110 | Rohr | PP | 110 | 2,7 | 104,6 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEM |
| HT DN/OD 125 | Rohr | PP | 125 | 3,1 | 118,8 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEM |
| HT DN/OD 160 | Rohr | PP | 160 | 3,9 | 152,2 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEM |

## Formstücke

z = Achse bis Rohranschlag, l = Achse bis Ende des Formstücks. Bei T-Stück und Abzweig gilt 1 und 3 für den Durchgang, 2 für den Abgang.

| Bezeichnung | Winkel | r mm | z mm | l mm | Hinweis | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bogen 90° DN 80 | 90 | 100 |  | 105 |  | DIN EN 1506 | [LINDAB-BU](#lindab-bu), BU 90°; [LINDAB-MT](#lindab-mt), S. 9 |
| Bogen 90° DN 100 | 90 | 100 |  | 100 |  | DIN EN 1506 | [LINDAB-BU](#lindab-bu), BU 90°; [LINDAB-MT](#lindab-mt), S. 9 |
| Bogen 90° DN 125 | 90 | 125 |  | 125 |  | DIN EN 1506 | [LINDAB-BU](#lindab-bu), BU 90°; [LINDAB-MT](#lindab-mt), S. 9 |
| Bogen 90° DN 160 | 90 | 160 |  | 160 |  | DIN EN 1506 | [LINDAB-BU](#lindab-bu), BU 90°; [LINDAB-MT](#lindab-mt), S. 9 |
| Bogen 90° DN 200 | 90 | 200 |  | 200 |  | DIN EN 1506 | [LINDAB-BU](#lindab-bu), BU 90°; [LINDAB-MT](#lindab-mt), S. 9 |
| Profipress-Bogen 90° 15 | 90 |  | 16 | 38 |  | Herstellermaß | [VIEGA-2416](#viega-2416), Z-Maße |
| Profipress-Bogen 90° 18 | 90 |  | 18 | 40 |  | Herstellermaß | [VIEGA-2416](#viega-2416), Z-Maße |
| Profipress-Bogen 90° 22 | 90 |  | 26 | 49 |  | Herstellermaß | [VIEGA-2416](#viega-2416), Z-Maße |
| Profipress-Bogen 90° 28 | 90 |  | 31 | 55 |  | Herstellermaß | [VIEGA-2416](#viega-2416), Z-Maße |
| Profipress-Bogen 90° 35 | 90 |  | 33 | 59 |  | Herstellermaß | [VIEGA-2416](#viega-2416), Z-Maße |
| Profipress-Bogen 90° 42 | 90 |  | 33 | 69 |  | Herstellermaß | [VIEGA-2416](#viega-2416), Z-Maße |
| Profipress-Bogen 90° 54 | 90 |  | 55 | 95 |  | Herstellermaß | [VIEGA-2416](#viega-2416), Z-Maße |
| Rohrbogen 90° 3D DN 15 | 90 | 38 | 38 | 38 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108; [WH-280](#wh-280), Bauart 3D |
| Rohrbogen 90° 3D DN 20 | 90 | 38 | 38 | 38 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108; [WH-280](#wh-280), Bauart 3D |
| Rohrbogen 90° 3D DN 25 | 90 | 38 | 38 | 38 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Rohrbogen 90° 3D DN 32 | 90 | 48 | 48 | 48 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Rohrbogen 90° 3D DN 40 | 90 | 57 | 57 | 57 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Rohrbogen 90° 3D DN 50 | 90 | 76 | 76 | 76 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Rohrbogen 90° 3D DN 65 | 90 | 94 | 94 | 94 | Bei DN 65 nennen Tabellen 94 oder 95 mm | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 **strittig:** Bei DN 65 nennen Tabellen 94 oder 95 mm |
| Rohrbogen 90° 3D DN 80 | 90 | 114 | 114 | 114 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Rohrbogen 90° 3D DN 100 | 90 | 152 | 152 | 152 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Rohrbogen 90° 3D DN 125 | 90 | 190 | 190 | 190 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Rohrbogen 90° 3D DN 150 | 90 | 229 | 229 | 229 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Rohrbogen 90° 3D DN 200 | 90 | 305 | 305 | 305 |  | DIN EN 10253-2, Bauart 3D | [TK-ROHRZUB](#tk-rohrzub), S. 106–108 |
| Mepla Winkel 90° 16 | 90 |  | 18 | 44 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 90°, L; [MEPLA-TD](#mepla-td), L und Z |
| Mepla Winkel 90° 20 | 90 |  | 22 | 51 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 90°, L; [MEPLA-TD](#mepla-td), L und Z |
| Mepla Winkel 90° 26 | 90 |  | 22 | 55 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 90°, L; [MEPLA-TD](#mepla-td), L und Z |
| Mepla Winkel 90° 32 | 90 |  | 26 | 64 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 90°, L; [MEPLA-TD](#mepla-td), L und Z |
| Mepla Winkel 90° 40 | 90 |  | 32 | 76 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 90°, L; [MEPLA-TD](#mepla-td), L und Z |
| Mepla Winkel 90° 50 | 90 |  |  | 88 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 90°, L |
| Mepla Winkel 90° 63 | 90 |  |  | 120 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 90°, L |
| Mepla Winkel 45° 26 | 45 |  |  | 48 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 45°, L |
| Mepla Winkel 45° 32 | 45 |  |  | 55 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 45°, L |
| Mepla Winkel 45° 40 | 45 |  |  | 65 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 45°, L |
| Mepla Winkel 45° 50 | 45 |  |  | 74 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 45°, L |
| Mepla Winkel 45° 63 | 45 |  |  | 95 |  | Herstellermaß | [MEPLA-SORT](#mepla-sort), Winkel 45°, L |
| HTB Bogen 15° DN/OD 32 | 15 |  | 3, 8 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 15° DN/OD 40 | 15 |  | 5, 9 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 15° DN/OD 50 | 15 |  | 5, 9 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 15° DN/OD 75 | 15 |  | 7, 11 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 15° DN/OD 90 | 15 |  | 6, 12 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 15° DN/OD 110 | 15 |  | 9, 17 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 15° DN/OD 125 | 15 |  | 10, 17 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 15° DN/OD 160 | 15 |  | 13, 22 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 30° DN/OD 32 | 30 |  | 6, 10 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 30° DN/OD 40 | 30 |  | 7, 11 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 30° DN/OD 50 | 30 |  | 9, 13 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 30° DN/OD 75 | 30 |  | 12, 16 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 30° DN/OD 90 | 30 |  | 13, 18 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 30° DN/OD 110 | 30 |  | 17, 24 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 30° DN/OD 125 | 30 |  | 19, 25 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 30° DN/OD 160 | 30 |  | 24, 32 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 45° DN/OD 32 | 45 |  | 9, 12 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 45° DN/OD 40 | 45 |  | 10, 14 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 45° DN/OD 50 | 45 |  | 12, 16 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 45° DN/OD 75 | 45 |  | 18 |  | Zeile der Quelle nennt 16 / 12 mm; z1 = 18 mm aus HTEA 75/75 45°, z1 ist bei allen anderen DN gleich | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB **strittig:** Zeile der Quelle nennt 16 / 12 mm; z1 = 18 mm aus HTEA 75/75 45°, z1 ist bei allen anderen DN gleich |
| HTB Bogen 45° DN/OD 90 | 45 |  | 20, 25 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 45° DN/OD 110 | 45 |  | 25 |  | Zeile der Quelle nennt 17 / 24 mm wie bei 30°; das ist kleiner als geometrisch möglich. z1 = 25 mm aus HTEA 110/110 45°, z1 ist bei allen anderen DN gleich | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB **strittig:** Zeile der Quelle nennt 17 / 24 mm wie bei 30°; das ist kleiner als geometrisch möglich. z1 = 25 mm aus HTEA 110/110 45°, z1 ist bei allen anderen DN gleich |
| HTB Bogen 45° DN/OD 125 | 45 |  | 28, 34 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 45° DN/OD 160 | 45 |  | 36, 46 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 67° DN/OD 32 | 67 |  | 14, 17 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 67° DN/OD 40 | 67 |  | 16, 20 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 67° DN/OD 50 | 67 |  | 22, 23 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 67° DN/OD 75 | 67 |  | 28, 31 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 67° DN/OD 90 | 67 |  | 32, 36 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 67° DN/OD 110 | 67 |  | 40, 44 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 67° DN/OD 125 | 67 |  |  |  | Quelle wiederholt die Zeile DN 110: Maße nicht übernommen | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB **strittig:** Quelle wiederholt die Zeile DN 110: Maße nicht übernommen |
| HTB Bogen 87° DN/OD 32 | 87 |  | 19, 23 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 87° DN/OD 40 | 87 |  | 23, 26 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 87° DN/OD 50 | 87 |  | 28, 31 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 87° DN/OD 75 | 87 |  | 40, 43 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 87° DN/OD 90 | 87 |  | 46, 49 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 87° DN/OD 110 | 87 |  | 57, 61 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 87° DN/OD 125 | 87 |  | 65, 71 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| HTB Bogen 87° DN/OD 160 | 87 |  | 83, 96 |  |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTB |
| Segmentbogen 90° DN 250 | 90 | 250 |  | 250 | Quelle nennt r = d; Einbaumaß l = r aus der Geometrie abgeleitet | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 60, BFU 90° |
| Segmentbogen 90° DN 315 | 90 | 315 |  | 315 | Quelle nennt r = d; Einbaumaß l = r aus der Geometrie abgeleitet | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 60, BFU 90° |
| Segmentbogen 90° DN 400 | 90 | 400 |  | 400 | Quelle nennt r = d; Einbaumaß l = r aus der Geometrie abgeleitet | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 60, BFU 90° |
| Segmentbogen 90° DN 500 | 90 | 500 |  | 500 | Quelle nennt r = d; Einbaumaß l = r aus der Geometrie abgeleitet | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 60, BFU 90° |
| Segmentbogen 90° DN 630 | 90 | 630 |  | 630 | Quelle nennt r = d; Einbaumaß l = r aus der Geometrie abgeleitet | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 60, BFU 90° |
| Bogen 45° DN 80 | 45 | 100 |  | 41 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 57 |
| Bogen 45° DN 100 | 45 | 100 |  | 41 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 57 |
| Bogen 45° DN 125 | 45 | 125 |  | 52 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 57 |
| Bogen 45° DN 160 | 45 | 160 |  | 66 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 57 |
| Bogen 45° DN 200 | 45 | 200 |  | 83 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 57 |
| Bogen 45° DN 250 | 45 | 250 |  | 104 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 62 |
| Bogen 45° DN 315 | 45 | 315 |  | 130 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 62 |
| Bogen 45° DN 400 | 45 | 400 |  | 166 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 62 |
| Bogen 45° DN 500 | 45 | 500 |  | 207 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 62 |
| Bogen 45° DN 630 | 45 | 630 |  | 261 |  | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 62 |

| Bezeichnung | z1 / z2 / z3 | l1 / l2 / l3 oder l | Hinweis | Norm | Quelle |
| --- | --- | --- | --- | --- | --- |
| Profipress-T-Stück 12 x 12 x 12 | 18 / 9 / 18 | 36 / 27 / 36 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 15 x 12 x 15 | 16 / 12 / 16 | 39 / 30 / 39 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 15 x 15 x 15 | 19 / 11 / 19 | 41 / 33 / 41 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 15 x 18 x 15 | 20 / 13 / 20 | 42 / 35 / 42 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 15 x 22 x 15 | 23 / 15 / 23 | 45 / 38 / 45 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 18 x 12 x 18 | 17 / 13 / 17 | 39 / 31 / 39 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 18 x 15 x 15 | 18 / 13 / 23 | 41 / 35 / 45 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 18 x 15 x 18 | 18 / 13 / 18 | 41 / 35 / 41 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 18 x 18 x 15 | 20 / 13 / 25 | 42 / 35 / 47 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 18 x 18 x 18 | 20 / 13 / 20 | 42 / 35 / 42 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 18 x 22 x 18 | 23 / 13 / 23 | 45 / 36 / 45 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 12 x 22 | 16 / 15 / 16 | 39 / 33 / 39 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 15 x 15 | 17 / 15 / 25 | 41 / 37 / 47 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 15 x 18 | 17 / 15 / 22 | 41 / 37 / 44 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 15 x 22 | 18 / 15 / 18 | 41 / 37 / 41 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 18 x 15 | 19 / 15 / 28 | 42 / 37 / 50 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 18 x 18 | 19 / 15 / 25 | 42 / 37 / 47 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 18 x 22 | 19 / 15 / 19 | 42 / 37 / 42 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 22 x 15 | 21 / 15 / 29 | 45 / 38 / 51 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 22 x 18 | 21 / 15 / 29 | 45 / 38 / 51 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 22 x 22 | 19 / 15 / 19 | 42 / 38 / 42 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 22 x 28 x 22 | 25 / 15 / 25 | 48 / 39 / 48 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 28 x 15 x 22 | 17 / 19 / 23 | 41 / 41 / 46 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 28 x 15 x 28 | 17 / 19 / 17 | 41 / 41 / 41 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 28 x 18 x 22 | 18 / 19 / 24 | 42 / 41 / 47 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 28 x 18 x 28 | 18 / 19 / 18 | 42 / 41 / 42 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 28 x 22 x 22 | 21 / 19 / 27 | 45 / 42 / 50 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 28 x 22 x 28 | 20 / 19 / 20 | 45 / 42 / 45 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 28 x 28 x 22 | 23 / 19 / 30 | 48 / 43 / 53 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 28 x 28 x 28 | 24 / 19 / 24 | 48 / 43 / 48 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 15 x 35 | 17 / 22 / 17 | 44 / 44 / 44 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 18 x 35 | 18 / 22 / 18 | 44 / 44 / 44 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 22 x 28 | 19 / 22 / 29 | 46 / 45 / 53 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 22 x 35 | 19 / 22 / 19 | 46 / 45 / 46 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 28 x 28 | 22 / 22 / 32 | 49 / 46 / 56 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 28 x 35 | 22 / 22 / 22 | 49 / 46 / 49 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 35 x 22 | 26 / 22 / 40 | 52 / 48 / 63 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 35 x 28 | 26 / 22 / 35 | 52 / 48 / 59 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 35 x 35 x 35 | 26 / 22 / 26 | 52 / 48 / 52 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 42 x 22 x 42 | 17 / 29 / 17 | 53 / 52 / 53 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 42 x 28 x 42 | 19 / 29 / 19 | 55 / 53 / 55 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 42 x 35 x 42 | 22 / 29 / 22 | 58 / 55 / 58 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 42 x 42 x 42 | 29 / 29 / 29 | 65 / 65 / 65 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 54 x 22 x 54 | 19 / 35 / 19 | 60 / 58 / 60 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 54 x 28 x 54 | 22 / 35 / 22 | 63 / 59 / 63 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 54 x 35 x 54 | 26 / 35 / 26 | 67 / 61 / 67 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 54 x 42 x 54 | 29 / 35 / 29 | 69 / 71 / 69 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| Profipress-T-Stück 54 x 54 x 54 | 35 / 35 / 35 | 75 / 75 / 75 |  | Herstellermaß | [VIEGA-2418](#viega-2418), Z-Maße |
| T-Stück DN 15 | 25 / 25 / 25 | 25 / 25 / 25 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| T-Stück DN 20 | 29 / 29 / 29 | 29 / 29 / 29 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| T-Stück DN 25 | 38 / 38 / 38 | 38 / 38 / 38 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| T-Stück DN 32 | 48 / 48 / 48 | 48 / 48 / 48 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| T-Stück DN 40 | 57 / 57 / 57 | 57 / 57 / 57 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| T-Stück DN 50 | 64 / 64 / 64 | 64 / 64 / 64 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| T-Stück DN 65 | 76 / 76 / 76 | 76 / 76 / 76 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| T-Stück DN 80 | 86 / 86 / 86 | 86 / 86 / 86 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| T-Stück DN 100 | 105 / 105 / 105 | 105 / 105 / 105 |  | DIN EN 10253-2 | [TK-ROHRZUB](#tk-rohrzub), S. 111–113, Maße F und G |
| Mepla T-Stück 16 |  | 48 / 48 / 48 | Quelle nennt nur die Gesamtlänge L; Abgang mit L/2 abgeleitet (gleichschenklig) | Herstellermaß | [MEPLA-SORT](#mepla-sort), T-Stück egal, L |
| Mepla T-Stück 20 |  | 50.5 / 50.5 / 50.5 | Quelle nennt nur die Gesamtlänge L; Abgang mit L/2 abgeleitet (gleichschenklig) | Herstellermaß | [MEPLA-SORT](#mepla-sort), T-Stück egal, L |
| Mepla T-Stück 26 |  | 55 / 55 / 55 | Quelle nennt nur die Gesamtlänge L; Abgang mit L/2 abgeleitet (gleichschenklig) | Herstellermaß | [MEPLA-SORT](#mepla-sort), T-Stück egal, L |
| Mepla T-Stück 32 |  | 64 / 64 / 64 | Quelle nennt nur die Gesamtlänge L; Abgang mit L/2 abgeleitet (gleichschenklig) | Herstellermaß | [MEPLA-SORT](#mepla-sort), T-Stück egal, L |
| Mepla T-Stück 40 |  | 76 / 76 / 76 | Quelle nennt nur die Gesamtlänge L; Abgang mit L/2 abgeleitet (gleichschenklig) | Herstellermaß | [MEPLA-SORT](#mepla-sort), T-Stück egal, L |
| Mepla T-Stück 50 |  | 88 / 88 / 88 | Quelle nennt nur die Gesamtlänge L; Abgang mit L/2 abgeleitet (gleichschenklig) | Herstellermaß | [MEPLA-SORT](#mepla-sort), T-Stück egal, L |
| Mepla T-Stück 63 |  | 116 / 116 / 116 | Quelle nennt nur die Gesamtlänge L; Abgang mit L/2 abgeleitet (gleichschenklig) | Herstellermaß | [MEPLA-SORT](#mepla-sort), T-Stück egal, L |
| HTEA Abzweig 45° DN/OD 32/32 | 9 / 40 / 40 | 95 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 40/40 | 10 / 50 / 50 | 104 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 50/40 | 5 / 57 / 55 | 106 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 50/50 | 12 / 62 / 62 | 125 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 75/50 | 1 / 79 / 74 | 128 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 75/75 | 18 / 92 / 92 | 164 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 90/50 | 9 / 90 / 82 | 127 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 90/75 | 9 / 103 / 100 | 163 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 90/90 | 20 / 110 / 110 | 184 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 110/50 | 17 / 104 / 94 | 152 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 110/75 | 1 / 120 / 115 | 175 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 110/110 | 25 / 135 / 135 | 218 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 125/110 | 18 / 144 / 142 | 224 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 125/125 | 28 / 152 / 152 | 249 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 160/110 | 1 / 228 / 158 | 242 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 45° DN/OD 160/160 | 36 / 194 / 194 | 309 | Quelle druckt z3 = „1944“, übernommen 194 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA **strittig:** Quelle druckt z3 = „1944“, übernommen 194 |
| HTEA Abzweig 67° DN/OD 32/32 | 14 / 27 / 27 | 86 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 67° DN/OD 40/40 | 16 / 33 / 33 | 99 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 67° DN/OD 50/40 | 14 / 39 / 35 | 95 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 67° DN/OD 50/50 | 20 / 41 / 41 | 110 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 67° DN/OD 75/50 | 14 / 54 / 46 | 115 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 67° DN/OD 75/75 | 28 / 66 / 60 | 143 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 67° DN/OD 110/50 | 8 / 73 / 54 | 125 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 67° DN/OD 110/75 | 22 / 78 / 68 | 148 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 67° DN/OD 110/110 | 40 / 88 / 88 | 186 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 32/32 | 19 / 21 / 21 | 85 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 40/40 | 23 / 25 / 25 | 92 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 50/40 | 23 / 30 / 25 | 94 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 50/50 | 28 / 30 / 30 | 109 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 75/50 | 27 / 43 / 31 | 112 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 75/75 | 40 / 43 / 43 | 138 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 90/50 | 26 / 50 / 31 | 111 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 90/75 | 39 / 51 / 44 | 137 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 90/90 | 56 / 70 / 51 | 161 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 110/50 | 28 / 60 / 34 | 120 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 110/75 | 40 / 60 / 46 | 149 | L: eine Ausgabe nennt 113 mm, der Katalog 7/2019 149 mm; nur 149 passt zu z1 + z3 + Einstecklänge | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA; [OSTENDORF-2019](#ostendorf-2019), HTEA 87° **strittig:** L: eine Ausgabe nennt 113 mm, der Katalog 7/2019 149 mm; nur 149 passt zu z1 + z3 + Einstecklänge |
| HTEA Abzweig 87° DN/OD 110/110 | 57 / 64 / 64 | 183 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 125/110 | 58 / 70 / 64 | 191 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 125/125 | 65 / 71 / 71 | 205 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 160/110 | 66 / 87 / 64 | 219 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| HTEA Abzweig 87° DN/OD 160/160 | 83 / 91 / 91 | 253 |  | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTEA |
| T-Stück DN 80 / 80 |  | 70 / 52 / 70 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 100 / 80 |  | 48.5 / 60 / 48.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 100 / 100 |  | 65 / 65 / 65 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 125 / 80 |  | 48.5 / 72 / 48.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 125 / 100 |  | 65 / 78 / 65 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 125 / 125 |  | 82.5 / 83 / 82.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 160 / 80 |  | 70 / 92 / 70 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 160 / 100 |  | 65 / 95 / 65 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 160 / 125 |  | 83 / 100 / 83 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 160 / 160 |  | 104.5 / 105 / 104.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 200 / 80 |  | 70 / 112 / 70 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 200 / 100 |  | 87.5 / 115 / 87.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 200 / 125 |  | 107.5 / 115 / 107.5 | l3 je Ausgabe 115 oder 120 mm | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 **strittig:** l3 je Ausgabe 115 oder 120 mm |
| T-Stück DN 200 / 160 |  | 104.5 / 125 / 104.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 200 / 200 |  | 124.5 / 125 / 124.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 250 / 80 |  | 78 / 137 / 78 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 250 / 100 |  | 87.5 / 140 / 87.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 250 / 125 |  | 110 / 145 / 110 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 250 / 160 |  | 128 / 150 / 128 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 250 / 200 |  | 153 / 150 / 153 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 250 / 250 |  | 148 / 150 / 148 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 315 / 80 |  | 78 / 170 / 78 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 315 / 100 |  | 87.5 / 173 / 87.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 315 / 125 |  | 110 / 178 / 110 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 315 / 160 |  | 128 / 182 / 128 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 315 / 200 |  | 153 / 182 / 153 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 315 / 250 |  | 175 / 182 / 175 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 315 / 315 |  | 181.5 / 182 / 181.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 400 / 100 |  | 87.5 / 215 / 87.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 400 / 125 |  | 112.5 / 220 / 112.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 400 / 160 |  | 133 / 225 / 133 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 400 / 200 |  | 150 / 225 / 150 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 400 / 250 |  | 175 / 225 / 175 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 400 / 315 |  | 207.5 / 225 / 207.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 400 / 400 |  | 255 / 225 / 255 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 500 / 100 |  | 87.5 / 265 / 87.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 500 / 125 |  | 112.5 / 270 / 112.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 500 / 160 |  | 133 / 275 / 133 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 500 / 200 |  | 150 / 275 / 150 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 500 / 250 |  | 175 / 275 / 175 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 500 / 315 |  | 207.5 / 275 / 207.5 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 500 / 400 |  | 255 / 275 / 255 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |
| T-Stück DN 500 / 500 |  | 276 / 290 / 276 | l ist die Gesamtlänge, l3 der Abgang ab Achse (so aus der Zeichnung gelesen) | DIN EN 1506 | [LINDAB-TCPU](#lindab-tcpu), S. 86–88 |

| Bezeichnung | l mm | Norm | Quelle |
| --- | --- | --- | --- |
| Reduzierstück DN 20 / DN 15 | 38 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 25 / DN 15 | 51 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 25 / DN 20 | 51 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 32 / DN 15 | 51 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 32 / DN 20 | 51 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 32 / DN 25 | 51 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 40 / DN 15 | 64 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 40 / DN 20 | 64 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 40 / DN 25 | 64 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 40 / DN 32 | 64 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 50 / DN 20 | 76 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 50 / DN 25 | 76 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 50 / DN 32 | 76 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 50 / DN 40 | 76 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 65 / DN 25 | 89 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 65 / DN 32 | 89 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 65 / DN 40 | 89 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 65 / DN 50 | 89 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 80 / DN 32 | 89 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 80 / DN 40 | 89 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 80 / DN 50 | 89 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Reduzierstück DN 80 / DN 65 | 89 | DIN EN 10253-2, konzentrisch | [ZW-RED](#zw-red), Maßtabelle |
| Mepla Reduktion 20 / 16 | 71 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| Mepla Reduktion 26 / 16 | 75 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| Mepla Reduktion 26 / 20 | 78 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| Mepla Reduktion 32 / 20 | 85 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| Mepla Reduktion 32 / 26 | 85 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| Mepla Reduktion 40 / 20 | 90 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| Mepla Reduktion 40 / 26 | 92 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| Mepla Reduktion 40 / 32 | 97 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| Mepla Reduktion 50 / 32 | 103 | Herstellermaß | [MEPLA-SORT](#mepla-sort), Reduktion, L |
| HTR Übergang DN/OD 40/32 | 50,5 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 50/32 | 68 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 50/40 | 64 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 75/50 | 72 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 90/50 | 83 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 90/75 | 71 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 110/50 | 102 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 110/75 | 89 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 110/90 | 75 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 125/110 | 79 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 160/110 | 118 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| HTR Übergang DN/OD 160/125 | 101 | DIN EN 1451-1 | [OSTENDORF-HT](#ostendorf-ht), HTR |
| Reduzierung DN 100 / 80 | 26 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 125 / 80 | 36 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 125 / 100 | 27 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 160 / 80 | 55 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 160 / 100 | 46 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 160 / 125 | 35 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 200 / 100 | 46 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 200 / 125 | 55 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 200 / 160 | 39 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 250 / 125 | 70 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 250 / 160 | 60 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 250 / 200 | 42 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 315 / 160 | 91 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 315 / 200 | 74 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 315 / 250 | 50 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 400 / 200 | 118 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 400 / 250 | 94 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 400 / 315 | 54 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 500 / 250 | 128 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 500 / 315 | 95 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 500 / 400 | 68 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 630 / 315 | 160 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 630 / 400 | 118 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |
| Reduzierung DN 630 / 500 | 68 | DIN EN 1506 | [LINDAB-SAFE](#lindab-safe), S. 75, RCU |

## Heizkörper, Armaturen, Pumpe

| Heizkörper | Höhe | Tiefe | W/m bei 75/65/20 | n | kg/m | l/m | Hinweis | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Purmo Typ 11, Bauhöhe 300 | 300 | 60 | 529 | 1,2981 | 9,1 | 1,6 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 11, Bauhöhe 400 | 400 | 60 | 680 | 1,3026 | 12,3 | 2,2 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 11, Bauhöhe 500 | 500 | 60 | 823 | 1,307 | 15,5 | 2,7 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 11, Bauhöhe 600 | 600 | 60 | 961 | 1,3115 | 18,7 | 3,2 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 11, Bauhöhe 900 | 900 | 60 | 1347 | 1,317 | 28,3 | 4,5 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 21S, Bauhöhe 500 | 500 | 70 | 1113 | 1,3076 | 23,5 | 5,4 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 21S, Bauhöhe 600 | 600 | 70 | 1288 | 1,322 | 28,3 | 6,5 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 21S, Bauhöhe 900 | 900 | 70 | 1765 | 1,339 | 42,3 | 9 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 22, Bauhöhe 300 | 300 | 102 | 937 | 1,3094 | 16,3 | 3,4 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 22, Bauhöhe 400 | 400 | 102 | 1198 | 1,3182 | 22 | 4,5 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 22, Bauhöhe 500 | 500 | 102 | 1444 | 1,327 | 27,7 | 5,5 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 22, Bauhöhe 600 | 600 | 102 | 1676 | 1,3358 | 33,4 | 6,6 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 22, Bauhöhe 900 | 900 | 102 | 2301 | 1,3561 | 50,7 | 8,6 | Wasserinhalt an zwei Stellen 8,6 und 9,0 l/m | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 **strittig:** Wasserinhalt an zwei Stellen 8,6 und 9,0 l/m |
| Purmo Typ 33, Bauhöhe 300 | 300 | 152 | 1314 | 1,314 | 24,5 | 5,1 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 33, Bauhöhe 400 | 400 | 152 | 1664 | 1,3255 | 33,1 | 6,7 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 33, Bauhöhe 500 | 500 | 152 | 1994 | 1,3371 | 41,6 | 8,2 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 33, Bauhöhe 600 | 600 | 152 | 2309 | 1,3486 | 50,2 | 9,8 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |
| Purmo Typ 33, Bauhöhe 900 | 900 | 152 | 3171 | 1,36 | 75,8 | 13,3 | Leistung aus der Tabelle „Planheizkörper“ S. 56, Exponent und Maße S. 19 (Ventil Compact) | DIN EN 442 | [PURMO-2021](#purmo-2021), S. 56 und S. 19 |

| Teil | DN | l mm | Höhe mm | kvs m³/h | Norm | Quelle |
| --- | --- | --- | --- | --- | --- | --- |
| Kugelhahn Globo H DN 20 | 20 | 58,5 | 72 | 14 | Herstellermaß | [GLOBO-H](#globo-h), Mit Innengewinde |
| Kugelhahn Globo H DN 25 | 25 | 67,5 | 74,5 | 25 | Herstellermaß | [GLOBO-H](#globo-h), Mit Innengewinde |
| Kugelhahn Globo H DN 50 | 50 | 101,5 | 116,5 | 100 | Herstellermaß | [GLOBO-H](#globo-h), Mit Innengewinde |
| Kugelhahn Globo H mit Pressanschluss 15 | 15 | 99 | 69 | 6 | Herstellermaß | [GLOBO-HP](#globo-hp), mit Mapress Pressanschluss |
| Kugelhahn Globo H mit Pressanschluss 18 | 20 | 102 | 72 | 14 | Herstellermaß | [GLOBO-HP](#globo-hp), mit Mapress Pressanschluss |
| Kugelhahn Globo H mit Pressanschluss 22 | 20 | 104 | 72 | 14 | Herstellermaß | [GLOBO-HP](#globo-hp), mit Mapress Pressanschluss |
| Kugelhahn Globo H mit Pressanschluss 28 | 25 | 118 | 74,5 | 25 | Herstellermaß | [GLOBO-HP](#globo-hp), mit Mapress Pressanschluss |
| Kugelhahn Globo H mit Pressanschluss 35 | 32 | 133 | 78 | 42 | Herstellermaß | [GLOBO-HP](#globo-hp), mit Mapress Pressanschluss |
| Grundfos ALPHA2 25-40 180 | 25 | 180 | 103,5 |  | Herstellermaß | [GRUNDFOS-A2](#grundfos-a2), Abmessungen |

## Normen aus der Aufgabe: Stand

| Norm | Hinweis | Quelle |
| --- | --- | --- |
| DIN EN 12831-1 / DIN/TS 12831-1 | gültig 2017-09 und 2020-04; ein Entwurf fasst beide neu | [DIN Media](https://www.dinmedia.de/de/norm-entwurf/din-en-12831-1/390800689) |
| DIN 1986-100 | gültig 2016-12; Entwurf 2025-06 | [DIN](https://www.din.de/de/mitwirken/normenausschuesse/naw/entwuerfe/wdc-beuth:din21:391105465/toc-3614508/download) |
| DIN 1988-300 | gültig 2012-05; ein neuer Entwurf liegt vor | [DIN](https://www.din.de/de/mitwirken/normenausschuesse/naw/entwuerfe/wdc-beuth:din21:402532122/toc-3700753/download) |
| DIN 18017-3 | aktuelle Ausgabe 2022-05 | [DIN](https://www.din.de/de/mitwirken/normenausschuesse/nhrs/veroeffentlichungen/wdc-beuth:din21:351891559/toc-3337795/download) |
| DIN 14095 | aktuelle Ausgabe 2024-02 | [LFBK-RLP-2025](#lfbk-rlp-2025) |
| DIN ISO 23601 | aktuelle Ausgabe 2021-11 | [DGUV](https://dguv.de/fbhl/sachgebiete/bauliche-einrichtungen-handel/fluchtwege/publikationen/index.jsp) |
| DIN EN ISO 7010 | aktuelle Ausgabe 2020-07 | [DGUV](https://dguv.de/fbhl/sachgebiete/bauliche-einrichtungen-handel/fluchtwege/publikationen/index.jsp) |
| ASR A2.3 | Neufassung März 2022, geändert 2024; der Plan steht jetzt in ASR A1.3 | [Haufe](https://haufe.de/id/norm/asr-a23-fluchtwege-und-notausgaenge-HI1808807.html) |
| MLAR | Baden-Württemberg hat seine Fassung im November 2025 erneuert; Walraven nennt eine MLAR 2026 | [LAR-BW-2025](#lar-bw-2025), [Walraven](https://www.baulinks.de/bkd_file/walraven/Walraven_Brandschutz_Planungsratgeber_20261209.pdf) |

## Quellen

### LAR-BW-2025

Leitungsanlagen-Richtlinie Baden-Württemberg, Fassung November 2025 (Grundlage MLAR 2020). Architektenkammer BW / VwV TB. Art: amtlich. Lesart: wiedergabe. <https://www.akbw.de/fileadmin/download/Freie_Dokumente/Service/Baupraxis/VwV-TB-BW/_A2.3__LAR_2025-11.pdf>

### MLUEAR-2020

Muster-Lüftungsanlagen-Richtlinie M-LüAR, DIBt Amtliche Mitteilungen 2/30.04.2021. Bauministerkonferenz / Bayern. Art: amtlich. Lesart: wiedergabe. <https://www.verkehrsministerium.bayern.de/assets/stmi/buw/baurechtundtechnik/27_richtlinie-brandschutztechnische-anforderungen-lueftungsanlagen.pdf>

### SBZ-SW-2008

Bemessung von Schmutzwasserleitungen im System I nach DIN EN 12056-2 und DIN 1986-100 (J. Scheele, 2008). SBZ Monteur. Art: fachzeitschrift. Lesart: wiedergabe. <https://www.sbz-monteur.de/sites/default/files/wp-content/uploads/2008/09/Download-Bemessung-von-Schmutzwasserleitungen.pdf>

### EWE-SW

Berechnung Schmutzwasser nach EN 12056-2 i. V. m. DIN 1986-100, Anlage 1. EWE Wasser. Art: versorger. Lesart: auszug. <https://wasser.ewe.de/-/media/ewe/documents/04-dokumente-wasser/anlage-1-seite-1-ewe-wasser.pdf>

### SHK-1988

SHK Profi Technik: DIN 1988-300, Tabelle 1 Konstanten für den Spitzendurchfluss. SHK Profi. Art: fachzeitschrift. Lesart: auszug. <https://www.shk-profi.de/download/488499/SHK_Profi_Technik.pdf>

### SHK-BSP

SHK Profi Technik: Beispiele Durchfluss in Nutzungseinheiten. SHK Profi. Art: fachzeitschrift. Lesart: auszug. <https://www.shk-profi.de/download/495181/SHK_Profi_Technik_19813_136_1_2_3.pdf>

### HTD-FLIESS

Mindestfließdrücke und Berechnungsdurchflüsse (Auszug DIN 1988-300 Tabelle 2). HaustechnikDialog SHKwissen. Art: fachportal. Lesart: auszug. <https://www.haustechnikdialog.de/SHKwissen/2344/Durchflussmengenmessung>

### KSB-DEA

Auslegung Druckerhöhungsanlage, Formular nach DIN 1988-300. KSB. Art: hersteller. Lesart: wiedergabe. <https://ksb.com/resource/blob/2037802/0cbd7f14cad160918eddfd0f9c1f1323/dea_komplett_260727_aktiv.pdf>

### KSB-10220

Abb. 4 Gewichte, Maße und Wasserfüllung handelsüblicher Stahlrohre nach EN 10220. KSB. Art: hersteller. Lesart: auszug. <https://ksb.com/resource/blob/1231434/31092dfc74177a47e38e481aff6dc4ce/dow-druckhoehenverlust3-data.pdf>

### SIKLA-ROHRE

Rohre (Abmessungen und Gewichte), Seite 17.x. Sikla. Art: hersteller. Lesart: auszug. <https://www.sikla.de/fast/600/17%20Rohre%20(Abmessungen%20und%20Gewichte).pdf>

### LANDEFELD-410

Katalog Atlas 9, Seite 410: Gewinderohr und Kupferrohr. Landefeld. Art: haendler. Lesart: auszug. <https://landefeld.com/shop/media/atlas9_seiten/410.pdf>

### WIELAND-CU

Haustechnik Kälte Klima, Produktkatalog: cuprolife / sanco Rohre. Wieland. Art: hersteller. Lesart: auszug. <https://www.wieland.com/de/Media/Files/brochures/haustechnik-kaelte-klima-produktkatalog.pdf>

### LINDAB-SR

Wickelfalzrohr SR/SRD, DIN EN 1506, Dichtheitsklasse D nach DIN EN 12237. Lindab. Art: hersteller. Lesart: auszug. <https://auranord-technik.com/mediafiles/Lindab/sr.pdf>

### LINDAB-BU

Bogen BU, gepresst; Tabelle Ød1, l, Masse. Lindab. Art: hersteller. Lesart: auszug. <https://itsolution.lindab.com/LindabWebProductsDoc/PDF/Documentation/ADS/de/Technical/BU.pdf>

### LINDAB-MT

Montagetaschenbuch, Seite 9: Ødim, I, R. Lindab. Art: hersteller. Lesart: auszug. <https://itsolution.lindab.com/LindabWebProductsDoc/pdf/DE/Mounting/Montagetaschenbuch.pdf>

### VDE-1506

Leseprobe Lüftungsbuch, Abschnitt 7: Normgrößen DIN EN 1506. VDE Verlag. Art: fachbuch. Lesart: auszug. <https://www.vde-verlag.de/buecher/leseprobe/9783800763689_PROBE_01.pdf>

### AUSSCHR-HZG

Whitepaper Technik: Heizungsanlagen (April 2023). ausschreiben.de. Art: fachportal. Lesart: wiedergabe. <https://info.ausschreiben.de/media/2653/2023-04-whitepapertechnik_-heizungsanlagen.pdf>

### SBZ-HEIZLAST-2005

Heizlastberechnung nach DIN EN 12831 (SBZ 4/2005). SBZ. Art: fachzeitschrift. Lesart: auszug. <https://www.sbz-online.de/sites/default/files/ulmer/de-sbz/document/file_153068.pdf>

### BEUTH-ERRATA

Errata Praxis Heizlastberechnung. Beuth. Art: fachbuch. Lesart: auszug. <https://www.beuth.de/resource/blob/787818/6fe74cc28f02554f8bbd917634a1ce6c/errata-praxis-heizlastberechnung-data.pdf>

### RECHNER-HK

Heizkörperleistung nach DIN EN 442 (Beispiel 70/55/20). deutschland-rechner.de. Art: webseite. Lesart: auszug. <https://www.deutschland-rechner.de/heizkoerper-leistung-rechner>

### IKZ-LUEFT-2022

Lüftungskonzept schafft Klarheit (IKZ 10/2022, S. 40–42). IKZ / Helios. Art: fachzeitschrift. Lesart: wiedergabe. <https://www.ikz.de/fileadmin/user_upload/Lueftungskonzept_neu.pdf>

### HTD-18017

Lüftung von Wohnungen: DIN 18017-3. HaustechnikDialog SHKwissen. Art: fachportal. Lesart: auszug. <https://www.haustechnikdialog.de/SHKwissen/3135/Lueftung-von-Wohnungen?print=1>

### FGK-174

FGK Status-Report 22, Tabelle 1 nach DIN EN 16798-1. Fachverband Gebäude-Klima. Art: verband. Lesart: auszug. <https://downloads.fgk.de/174_SR_22.pdf>

### WKO-16798

Information für den Klimaanlagenbau, Werte nach EN 16798-1. WKO Salzburg. Art: verband. Lesart: auszug. <https://www.wko.at/sbg/gewerbe-handwerk/sanitaer-heizung-lueftung/information-fuer-den-kaelte---klima-und-waermepumpenbaue-9.pdf>

### DGUV-102-602

DGUV Regel 102-602 Branche Kindertageseinrichtung (Juli 2019). DGUV. Art: amtlich. Lesart: text. vom Auftraggeber geliefert

### DGKH-HAUFE

Legionellenprophylaxe: VDI 6023, DVGW W 551. Haufe. Art: fachportal. Lesart: auszug. <https://www.haufe.de/arbeitsschutz/gesundheit-umwelt/legionellenprophylaxe-am-arbeitsplatz_94_538880.html>

### BAUNETZ-LEGIO

Trinkwasserhygiene: Legionellen. BauNetz Wissen. Art: fachportal. Lesart: auszug. <https://www.baunetzwissen.de/gebaeudetechnik/fachwissen/trink--warmwasser/trinkwasserhygiene-legionellen-160210>

### UBA-MUC

UBA-Kollisionsregel zu DVGW W 551. Umweltbundesamt, Kopie Stadt München. Art: amtlich. Lesart: auszug. <https://lhm.muenchen.swm.de/dam/jcr:40bcfee6-2299-4d4b-97f3-8431166ea161/uba_kollisionsregel.pdf>

### FHMS-HEWING

Auswirkung der Normung auf Planung und Handwerk (Hewing, Sanitärsymposium 2013). FH Münster. Art: hochschule. Lesart: auszug. <https://www.fh-muenster.de/egu/downloads/seminar_symposium_workshop/2013/sanitaersymposium/05_Auswirkung_der_Normung_auf_Planung_und_Handwerk-Hewing.pdf>

### HAUFE-FLUCHT

Notfallpläne 1.2 Flucht- und Rettungsplan (ASR A1.3, ASR A2.3). Haufe. Art: fachportal. Lesart: auszug. <https://haufe.de/id/beitrag/notfallplaene-12-flucht-und-rettungsplan-HI6540739.html>

### BAUNETZ-FLUCHT

Flucht- und Rettungsplan nach DIN ISO 23601. BauNetz Wissen. Art: fachportal. Lesart: auszug. <https://www.baunetzwissen.de/brandschutz/fachwissen/organisatorischer-bs/flucht--und-rettungsplan-3188833>

### FW-HANNOVER

Merkblatt Feuerwehrpläne K07. Feuerwehr Hannover. Art: feuerwehr. Lesart: auszug. <https://www.hannover.de/content/download/440214/file/Muster-Feuerwehrplan-k07_merkblatt.pdf>

### FW-MUENSTER

Merkblatt Feuerwehrpläne. Feuerwehr Münster. Art: feuerwehr. Lesart: auszug. <https://www.stadt-muenster.de/fileadmin/user_upload/stadt-muenster/37_feuerwehr/pdf/VB/Merkblatt_Feuerwehrplaene_FeuerwehrMuenster.pdf>

### FW-WERL

Merkblatt Erstellung von Feuerwehrplänen nach DIN 14095 (2013). Feuerwehr Werl. Art: feuerwehr. Lesart: auszug. <https://www.werl.de/fileadmin/user_upload/Formulare/Merkblatt_Feuerwehrplaene_Stadt_Werl.pdf>

### LFBK-RLP-2025

Feuerwehrpläne 2025, Farben nach DIN 14095:2024-02. Landesfeuerwehrakademie RLP. Art: feuerwehr. Lesart: auszug. <https://lfbk.rlp.de/fileadmin/lfbk/Service/Dokumente/Feuerwehrplaene_2025.pdf>

### WETTERAU-LK

Merkblatt Feuerwehr-Laufkarten. Wetteraukreis. Art: feuerwehr. Lesart: auszug. <https://wetterau.de/fileadmin/2_Service/sicherheit_ordnung_auslaender/Merkblatt_Feuerwehrlaufkarten.pdf>

### BB-LK-2026

Merkblatt Feuerwehr-Laufkarten, Version 01.26. Land Brandenburg. Art: feuerwehr. Lesart: auszug. <https://mweke.brandenburg.de/media_fast/4/MerkblattFeuerwehrlaufkartenV01.26_08-2026.pdf>

### PLAN-2021

Ausführungspläne eines Schulgebäudes, 2021 (Strangschemata Trinkwasser und Heizung, Legende, Grundplan). vom Auftraggeber geliefert, nicht im Projekt gespeichert. Art: projektplan. Lesart: text.

### VIEGA-2416

Profipress-Bogen 90°, Modell 2416, Z-Maße. Viega. Art: hersteller. Lesart: auszug. <https://www.viega.de/de/produkte/Katalog/Rohrleitungstechnik/Profipress/Boegen/Profipress-Bogen-90-2416.html>

### VIEGA-2418

Profipress-T-Stück, Modell 2418, Z-Maße. Viega. Art: hersteller. Lesart: wiedergabe. <https://www.viega.de/de/produkte/Katalog/Rohrleitungstechnik/Profipress/T-Stuecke/Profipress-T-Stueck-2418.html>

### TK-ROHRZUB

Rohrzubehör: Rohrbogen, Formstücke nach EN 10253-2. thyssenkrupp Schulte. Art: haendler. Lesart: wiedergabe. <https://d2zo35mdb530wx.cloudfront.net/_binary/UCPthyssenkruppBAMaterialsSchulte/78dbd99d-e2ed-43d0-9b36-3c76231a878f/rohrzubehoer.pdf>

### WH-280

Rohrbogen nach EN 10253-2, Merkblatt 280. Wilhelm Hülsmann. Art: haendler. Lesart: auszug. <https://www.huelsmann-gmbh.de/storage/app/media/pdf/WH-MBL-280.pdf>

### ZW-RED

Reduzierstück Stahl DIN EN 10253-2, Maßtabelle. Zick + Wolff. Art: haendler. Lesart: wiedergabe. <https://www.zickwolff.de/wissen/reduzierstuecke-stahl/>

### MEPLA-SORT

Geberit Mepla Sortimentsübersicht. Geberit. Art: hersteller. Lesart: wiedergabe. <https://www.waerme24.de/dokumente/Geberit_Mepla_Sortiment.pdf>

### MEPLA-TD

Mepla, technische Daten der Rohre. Geberit. Art: hersteller. Lesart: auszug. <https://www.yumpu.com/de/document/view/6398668/mepla-geberit>

### MEPLA-DBL

Geberit Mepla Datenblatt: Rohrdaten. Geberit. Art: hersteller. Lesart: auszug. <https://www.meinhausshop.de/media/pdf/93_950_07--DBL-01-de.pdf>

### OSTENDORF-HT

Lieferprogramm HT-System (PP) Abflussrohre und Formstücke. Ostendorf. Art: hersteller. Lesart: wiedergabe. <https://res.cloudinary.com/baywa-ag-p/raw/upload/A3180061.pdf>

### LINDAB-TCPU

T-Stück TCPU, Maßtabelle. Lindab. Art: hersteller. Lesart: wiedergabe. <https://itsolution.lindab.com/lindabwebproductsdoc/pdf/documentation/ads/de/technical/tcpu.pdf>

### LINDAB-SAFE

Lindab Safe, Katalog: Bogen BU/BFU, Reduzierung RCU. Lindab. Art: hersteller. Lesart: wiedergabe. <https://itsolution.lindab.com/lindabwebproductsdoc/pdf/documentation/ads/de/technical/03-safe-ads.pdf>

### PURMO-2021

Kompaktheizkörper Technische Spezifikation 1-2021. Purmo. Art: hersteller. Lesart: wiedergabe. <https://www.purmo.com/docs/P_TEC_KHK_1-2021_DE_210212_web.pdf>

### GLOBO-H

Globo H Heizungs-Kugelhahn, Datenblatt. IMI Heimeier. Art: hersteller. Lesart: auszug. <https://badfabrik24.de/datasheets/IMI%20Heimeier/BF24_hedbwo-h_in_de_low.pdf>

### GLOBO-HP

Globo H mit Mapress Pressanschluss, Datenblatt. IMI Heimeier. Art: hersteller. Lesart: auszug. <https://www.schwarte-shop.de/media/files_public/c8018527e94d8cb05f59961faea49b60/heimeier-globo-h-datenblatt.pdf>

### GRUNDFOS-A2

ALPHA2/ALPHA3 Montage- und Betriebsanleitung, Abmessungen. Grundfos. Art: hersteller. Lesart: auszug. <https://api.grundfos.com/literature/Grundfosliterature-5564454.pdf>

### OSTENDORF-2019

HT system Plus, Katalog 7/2019. Ostendorf-Osma. Art: hersteller. Lesart: auszug. <https://ostendorf-osma.de/uploads/page/translation/de/catalog_pdf/85/DE_HT_KATALOG_OSMA_7_2019.pdf>
