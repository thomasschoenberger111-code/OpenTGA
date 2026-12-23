# OpenTGA – Logo-Paket (open-tga.de)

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

Schriftzug und Unterzeile wurden aus deiner Bilddatei als Pfade nachgebaut. Es ist keine Schriftdatei nötig.

## Favicon

Den Inhalt von `05_favicon` ins Hauptverzeichnis der Website kopieren und den Code aus `head-code.html` in den `<head>` einfügen. Im Favicon (16–48 px) sind die Würfellinien kräftiger und die drei Innenkanten weggelassen, damit das Zeichen im Browser-Tab erkennbar bleibt.
