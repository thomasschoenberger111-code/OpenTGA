# OpenTGA für Windows: Installer und Updates

## Aufbau
`desktop/` ist eine dünne Electron-Hülle um die Ein-Datei-App `OpenTGA.html`:
- **Installer** `OpenTGA-Setup-X.Y.Z.exe` (NSIS): pro Benutzer, ohne Administratorrechte, Desktop- und Startmenü-Verknüpfung, Installationsordner wählbar. Projekte liegen im Browser-Speicher der App (`%APPDATA%\OpenTGA`) und bleiben bei Updates und Neuinstallation erhalten.
- Die App wird unter einer festen Adresse `opentga://app/` geladen, deshalb ändert sich der Speicher weder bei Updates noch bei einem anderen Installationsordner.
- **Schnelles Update (ca. 1 MB):** beim Start (4 s nach dem Fenster) und über *Hilfe → Nach Programm-Updates suchen* wird das neueste Release mit Tag `app-…` gesucht. Die Datei wird geladen, per SHA-256 geprüft, als `OpenTGA.html` im Datenordner abgelegt; die vorige Version bleibt als `OpenTGA.prev.html`. Danach fragt die App, ob sie neu laden soll.
- **Installer-Update:** Tag `vX.Y.Z` baut einen neuen Installer; die App findet ihn, prüft SHA-512 aus `latest.yml` und startet ihn leise (`/S --updated --force-run`). Nötig nur, wenn sich die Hülle ändert (Fenster, Menü, Updater).
- **Sicherheitsnetz:** *Hilfe → Auf mitgelieferte Version zurücksetzen* verwirft geladene Updates. Eine beschädigte oder ältere Datei wird automatisch ignoriert; nach einem Absturz der Seite fragt die App, ob sie neu lädt.

## Privates Repository
Das Repository ist privat, deshalb braucht die App einmalig ein GitHub-Token mit **nur Lesezugriff** (fine-grained token → Repository `OpenTGA` → *Contents: Read-only*). Eingabe: *Hilfe → Update-Zugang einrichten…*. Das Token wird mit dem Windows-Schlüsselspeicher verschlüsselt (`safeStorage`) abgelegt. Alternativ: Umgebungsvariable `OPENTGA_UPDATE_TOKEN`. Ohne Token läuft die App normal, nur die Updates fehlen (dann den Installer aus den Releases laden).

## Veröffentlichen (macht normalerweise Claude)
```
python web/build.py                     # OpenTGA.html neu bauen
git tag app-20261213.1 && git push origin app-20261213.1     # schnelles Update
git tag v1.1.0         && git push origin v1.1.0             # neuer Installer
```
Der Workflow `release.yml` führt die Tests aus und legt das Release an (Fortschritt im Reiter *Actions*). Zähler `.N` pro Tag hochzählen. Ein Release kann auch im Browser angelegt werden (*Releases → Draft a new release*, Tag neu erstellen).

## Lokal ausprobieren
```
python web/build.py
cd desktop && npm install && npm start      # Fenster mit Entwicklerversion
npm run dist                                # Installer in desktop/dist (nur unter Windows)
```

## Grenzen
- Der Installer ist **nicht signiert** (Code-Signing-Zertifikat kostet Geld): Windows SmartScreen zeigt beim ersten Start „Weitere Informationen → Trotzdem ausführen“.
- Die Update-Prüfung braucht Internet; offline läuft die installierte Version unverändert.
- Es gibt noch keinen macOS/Linux-Build.
