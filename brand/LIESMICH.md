# Coplaner – Logo-Paket (co-planer.de)

Die Logos wurden aus deinen Bilddateien (Screenshots) als Vektoren nachgebaut. Sie sehen wie die Vorlage aus, sind aber nicht pixelgenau identisch. Wenn du die originale Vektordatei hast, hat diese Vorrang.

Der Text ist in Pfade umgewandelt. **Für Websites nimmst du am besten die SVG-Dateien.** Die PNGs haben einen transparenten Hintergrund (Ausnahme: `quadrat`, App-Icons und Favicons).

## Welche Datei wofür?

| Ordner | Inhalt | Einsatz |
|---|---|---|
| `01_logo` | Hauptlogo: Zeichen + Schriftzug, dazu quadratisch auf dunklem Grund | Kopfzeile, E-Mail-Signatur, Dokumente, Social Media |
| `02_logo-mit-rahmen` | Hauptlogo mit gerahmtem Zeichen | Stempel, Aufkleber, Fußzeilen |
| `03_zeichen` | Nur das Zeichen, ohne und mit Rahmen | Wenn wenig Platz ist |
| `04_app-icon` | Zeichen auf quadratischer Fläche | Profilbilder, App-Icon |
| `05_favicon` | Favicon, Apple-Touch-Icon, Manifest, Einbau-Code | Symbol im Browser-Tab |
| `06_variante-CoPlaner` | Schriftzug mit großem P („CoPlaner“) | Nur falls du diese Schreibweise verwenden willst |

## Farbvarianten

- `_dunkel`: wie deine Vorlage, für dunkle Hintergründe
- `_hell_farbig`: für helle Hintergründe, Cyan bleibt
- `_hell`: für helle Hintergründe, alles in Graphit
- `_schwarz` / `_weiss`: einfarbig

## Farben (aus der Vorlage gemessen)

| Name | HEX |
|---|---|
| Graphit | `#202326` |
| Cyan | `#06AFCE` |
| Grau (Unterzeile auf dunkel) | `#7F8790` |
| Grau (Unterzeile auf hell) | `#5F6770` |

Hinweis: Das ST-Logo-Paket verwendet leicht andere Töne (`#121417`, `#1FB8CC`).

## Schrift

Für den Schriftzug wurde **Roboto Condensed** (Bold und Regular) an die Maße deiner Bilddatei angepasst und in Pfade umgewandelt.

## Favicon

Den Inhalt von `05_favicon` ins Hauptverzeichnis der Website kopieren und den Code aus `head-code.html` in den `<head>` einfügen. Im Favicon fehlt das kleine Dreieck. Bei 16 px sind Stecker und P trotzdem kaum zu erkennen, weil das Zeichen breit und detailreich ist.
