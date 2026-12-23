# Offene Fragen

Für diese Werte wurde keine Quelle gefunden. Die Funktionen nehmen sie nur an, wenn der Aufrufer sie angibt oder wenn hier Wert **und** Quelle eingetragen und bestätigt sind (`tga/data/offen.json`: `wert`, `quelle`, `bestaetigt: true`).

| Kennung | Thema | Frage | Einheit | steht heute im Programm, ohne Quelle |
| --- | --- | --- | --- | --- |
| rho-cp-luft | Heizung / Lüftung | Wärmekapazität der Luft im Lüftungswärmeverlust (volumenbezogen) | Wh/(m³K) | 0,34 in web/src/heat.js und vent.js |
| cp-wasser | Heizung | Spezifische Wärmekapazität von Heizungswasser für den Massenstrom | Wh/(kg·K) | Stofftabelle in web/src/calc.js |
| n-min | Heizung | Mindestluftwechsel nach DIN/TS 12831-1, Abschnitt 4.11 | 1/h | 0,5 in web/src/heat.js |
| v-heizung | Heizung | Empfohlene Fließgeschwindigkeit und Druckgefälle in Heizungsrohren (Strang, Verteilung, Anbindung) | m/s, Pa/m | – |
| k-stahl | Heizung | Rauheit k neuer Stahlrohre | mm | 0,045 in web/src/calc.js |
| k-kupfer | Heizung / Sanitär | Rauheit k von Kupfer- und Edelstahlrohr | mm | 0,0015 in web/src/calc.js |
| k-wickelfalz | Lüftung | Rauheit k von Wickelfalzrohr | mm | 0,15 in web/src/vent.js |
| luft-stoffwerte | Lüftung | Dichte und kinematische Viskosität der Luft bei 20 °C | kg/m³, m²/s | 1,2 kg/m³ und 1,51e-5 m²/s in web/src/vent.js |
| wasser-dichte | Heizung / Sanitär | Dichte des Wassers bei Betriebstemperatur | kg/m³ | Formel in web/src/calc.js (waterAt) |
| zeta-rohr | Heizung / Sanitär | Zeta-Werte von Bogen, T-Stück, Ventil je Hersteller | – | – |
| zeta-kanal | Lüftung | Zeta-Werte von Bogen, T-Stück, Übergang (Lindab nennt nur Diagramme) | – | – |
| v-kanal | Lüftung | Empfohlene Luftgeschwindigkeiten in Haupt-, Verteil- und Anschlussleitungen | m/s | – |
| v-trinkwasser | Sanitär | Höchste Fließgeschwindigkeiten nach DIN 1988-300 für Stockwerks- und Steigleitungen | m/s | – |
| en1505 | Lüftung | Maßreihe und Blechdicken rechteckiger Luftleitungen nach DIN EN 1505 | mm | – |
| formstuecke-rohr | Heizung / Sanitär | Reduzierungen für Kupfer-Pressrohr und reduzierte T-Stücke für Stahl und Mepla (Bogen, T-Stück, Reduzierstück Stahl sind jetzt belegt) | mm | – |
| t-stueck-kanal | Lüftung | Außendurchmesser und Einstecktiefe der Formstücke zu DIN EN 1506 (Längen von T-Stück und Reduzierung sind jetzt belegt) | mm | – |
| abfluss-liegend | Sanitär | Abflussvermögen liegender Leitungen bei h/di 0,5 und 0,7 (Tabellen S. 11/12 in SBZ-SW-2008 waren nicht eindeutig lesbar) | l/s | – |
| en1264 | Heizung | Oberflächentemperaturen und Leistung der Fußbodenheizung nach DIN EN 1264 | °C, W/m² | – |
| geg-daemmung | Heizung / Sanitär | Dämmdicken nach GEG Anlage 8 | mm | – |
| theta-e | Heizung | Norm-Außentemperatur nach Postleitzahl (DIN/TS 12831-1, CD-ROM) | °C | – |
| u-werte | Heizung | U-Werte nach Baualtersklasse | W/(m²K) | – |
| ab-bad-wc-kueche | Lüftung | Abluft Bad, WC, Küche nach DIN 1946-6 Tabelle 16 (im Auszug nicht zuordenbar) | m³/h | – |
| bsk-klassen | Brandschutz | Zuordnung feuerhemmend / hochfeuerhemmend / feuerbeständig zu EI-Klassen nach DIN EN 13501 und DIN 4102 | – | – |
| durchbruch-zugabe | Kollision | Zugabe für Durchbrüche um Rohr und Kanal (Montagespalt) | mm | – |
| montage-abstand | Kollision | Mindestabstände zwischen Rohren und zu Wänden für die Montage | mm | – |
| anschlussart | Bauteile | Verbindungsart je Rohrreihe (Gewinde, Schweißen, Pressen, Löten, Stecken) steht in tga/src/modell.js, VERBINDUNG, aus der Bezeichnung der Reihe abgeleitet | – | – |
| nichtbrennbar | Kollision | Nachweis, dass Stahl, Kupfer, Edelstahl und verzinktes Blech als nichtbrennbar gelten (DIN 4102-4); so setzt es tga/kollision/kollision.js an | – | – |
| symbolgroesse-plan | Pläne | Größe der Zeichen auf Flucht- und Rettungsplan, Feuerwehrplan und Laufkarte | mm | – |
| planfarben | Pläne | Genaue Farbtöne für Grün, Blau, Grau und Rot auf den Plänen (nur die Farbnamen sind belegt) | – | – |
| zeichen-7010 | Symbole | Freie Vorlagen der Sicherheitszeichen DIN EN ISO 7010 und Bestätigung der Zeichennummern im Katalog | – | – |
| zeichen-14034 | Symbole | Freie Vorlagen und Nummern der Zeichen DIN 14034-6 für Feuerwehrpläne | – | – |
| zeichen-tga | Symbole | Vorlagen für Sanitärobjekte, Elektro (DIN EN 60617) und Lüftung (DIN EN ISO 4067-1); Übereinstimmung der gezeichneten Zeichen mit der Norm | – | – |
| muffe-press | Bauteile | Außendurchmesser der Pressmuffen (Viega Profipress, Geberit Mepla); in 3D aus Rohrdurchmesser und Wanddicke gezeichnet | mm | da + 2 · s in web/src/parts.js |
| hk-laengen | Heizung | Lieferbare Baulängen der Purmo-Plattenheizkörper zwischen kleinster und größter Länge | mm | Schritte von 100 mm in web/src/parts.js |

## Strittige Werte

- **vr-wm**: Mindestfließdruck: eine Stelle desselben Portals nennt 1,0 bar, die Tabelle 0,5 bar
- **vr-ds-20**: Fließdruck-Spalte im Auszug verschoben
- **vr-spuele**: SHK Profi rechnet im Beispiel 2 mit 0,10 l/s
- **gewinderohr-m-DN15**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **gewinderohr-m-DN20**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **gewinderohr-m-DN25**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **gewinderohr-m-DN32**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **gewinderohr-m-DN40**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **gewinderohr-m-DN50**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **gewinderohr-m-DN65**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **gewinderohr-m-DN80**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **gewinderohr-m-DN100**: Wanddicke: Hersteller nennen 2,65 / 3,25 / 3,65 / 4,05 mm, der Rohrkatalog in web/src/calc.js 2,6 / 3,2 / 3,6 / 4,0 mm
- **stahl-bogen90-DN65**: Bei DN 65 nennen Tabellen 94 oder 95 mm
- **ht-bogen45-75**: Zeile der Quelle nennt 16 / 12 mm; z1 = 18 mm aus HTEA 75/75 45°, z1 ist bei allen anderen DN gleich
- **ht-bogen45-110**: Zeile der Quelle nennt 17 / 24 mm wie bei 30°; das ist kleiner als geometrisch möglich. z1 = 25 mm aus HTEA 110/110 45°, z1 ist bei allen anderen DN gleich
- **ht-bogen67-125**: Quelle wiederholt die Zeile DN 110: Maße nicht übernommen
- **ht-abzweig45-160-160**: Quelle druckt z3 = „1944“, übernommen 194
- **ht-abzweig87-110-75**: L: eine Ausgabe nennt 113 mm, der Katalog 7/2019 149 mm; nur 149 passt zu z1 + z3 + Einstecklänge
- **tcpu-200-125**: l3 je Ausgabe 115 oder 120 mm
- **purmo-22-900**: Wasserinhalt an zwei Stellen 8,6 und 9,0 l/m

## Fragen zu Normen

- `DIN EN ISO 4067-1`: Unter dieser Nummer wurde keine deutsche Ausgabe gefunden. Welche Norm für TGA-Sinnbilder soll gelten?
- `VDI 2087`: Gilt sie noch, oder ist sie ersetzt?
- Niedersachsen: Welche Fassung der Leitungs- und Lüftungsanlagen-Richtlinie ist eingeführt? Gelesen wurden Baden-Württemberg 2025 und die Musterfassungen.
