# OpenTGA

**Freie Software für die Planung und Berechnung der Haustechnik (TGA).**
Rohrnetz zeichnen, Dimensionen, Druckverluste, Pumpe und hydraulischen Abgleich sofort berechnen. Läuft im Browser, ohne Installation.

[Deutsch](#deutsch) · [Русский](#русский) · [English](#english)

---

## Deutsch

### Programm starten
1. [`OpenTGA.html`](OpenTGA.html) herunterladen (Button „Download raw file“).
2. Doppelklick: die Datei öffnet sich im Browser. Kein Internet und keine Installation nötig.

### Was es kann (Version 0.8)
- **Kollisionsfreie Haustechnik:** alle Leitungen werden auf einem Raster trassiert, das Wände (nur rechtwinklig durchquert), Schächte, Vorwände und alle anderen Gewerke kennt; danach 3D-Kollisionsprüfung aller Leitungen mit Dämmung (Mindestabstand 10 mm). Installationsebenen wie in der Praxis: Heizung und Trinkwasser im Fußbodenaufbau auf der Rohdecke (Kreuzungen übereinander, Aufbauhöhe wird geprüft), Grundleitungen unter der Bodenplatte im Sandbett, Lüftung in der abgehängten Decke der Nebenräume mit Ventilen über den Türen.
- **Formteile wie beim Monteur:** Lüftungsbögen mit Radius, Abwasser nur mit 45°-Bögen und 45°-Abzweigen, Fallrohrfuß, Pressfittings, Kreuzungsbögen, Geruchsverschlüsse, Reinigungsöffnungen.
- **Befestigung:** Gewindestangen mit Rohrschellen an der Decke, Wandschellen an Fall- und Steigleitungen, Rohrhalter auf der Rohdecke, Sandbettung, Heizkörperkonsolen, Vorwandelemente mit Montagerahmen, Schachtverkleidung – mit Stückliste.
- **Elektro (DIN 18015):** Zählerschrank mit Verteiler, Stromkreise mit LS und FI, Steckdosen/Schalter/Leuchten je Raum, Leitungen nur in den Installationszonen, Spannungsfall ≤ 3 %, Fundamenterder.
- Sanitärobjekte als echte 3D-Modelle (wandhängendes WC, Waschtisch mit Siphon, Dusche mit Glas, Wanne, Küchenzeile), Technikraum mit Wärmepumpe, Speichern, MAG, KWL; 3D-Modus „Nur TGA“ und Beschriftung in 3D.

- **Haustechnik komplett aus dem Gebäudemodell:** Sanitärobjekte setzen (WC, Waschtisch, Dusche, Wanne, Spüle, Geschirrspüler, Waschmaschine); daraus entstehen automatisch **Trinkwasser** PWC/PWH/Zirkulation mit Hausanschluss (Eingang von außen, Wasserzähler, Filter, Druckminderer), Spitzendurchfluss nach DIN 1988-300 und Druckprüfung je Objekt; **Abwasser** mit Anschlussleitungen, Fallleitung DN 100 mit Hauptlüftung über Dach, Grundleitung mit 2 % Gefälle, Austritt durch das Fundament, Revisionsschacht und Kanal (Ausgang), Q_ww nach DIN EN 12056-2; **Lüftung** mit KWL-Gerät, Außen-/Fortluft, Zu- und Abluftkanälen, Ventilen je Raum, Kanaldimensionen und Ventilatorpressung; **Heizung** mit Vor- und Rücklauf, Wärmepumpe mit Außeneinheit oder Gaskessel, Puffer, Pumpe, MAG (DIN EN 12828), Sicherheitsventil, TWW-Speicher.
- Gewerke als Ebenen ein-/ausblendbar, Technik per Ziehen verschieben, Leitungen in 2D und 3D, Stückliste mit Leitungen je System und Komponenten, Tab „Anlagen“ mit allen Kennwerten; DXF mit Layern je System.
- **Zeichnen:** Wärmeerzeuger, Leitungen, Heizkörper. Abzweige mit T-Stück entstehen automatisch. Raster, Ortho 90°, Länge per Tastatur, Rückgängig/Wiederholen.
- **Grundriss als Hintergrund:** DXF des Architekten importieren (Linien, Polylinien, Blöcke, Texte).
- **Berechnung bei jeder Änderung:** Rohrdimensionierung, Geschwindigkeit, Druckgefälle R, Einzelwiderstände, ungünstigster Kreis, Pumpe (Volumenstrom, Förderhöhe), Drosselung je Heizkörper (hydraulischer Abgleich).
- **Stückliste:** Rohrlängen je Dimension, Bögen, T-Stücke, Reduzierungen.
- **Raum-Heizlast** (vereinfacht) direkt am Heizkörper.
- **Projektdaten und Assistent** für neue Projekte (Temperaturen, Material, Norm-Außentemperatur).
- **Hinweise im Plan** mit Status, Export als **BCF 2.1** (BIMcollab, Solibri, Revit …).
- **Wände, Türen, Fenster, Gründung:** Wände entstehen aus den Räumen mit echter Dicke und Schichten aus dem Bauteil (schraffiert im Plan, geschichtet in 3D); Türen mit Aufschlag, Fensteröffnungen; Bodenplatte, Streifenfundament, Decken, Dach; Bewehrung in der Röntgenansicht; Sockeldetail als Zeichnung; Rohbau-Mengen (Beton, Betonstahl, Mauerwerk, Dämmung).
- **Gebäudemodell:** Standort (θe, Jahresmittel), Geschosse, Räume, Fenster, Bauteile aus Schichten mit λ → U-Wert nach DIN EN ISO 6946.
- **Heizlast je Raum aus der Geometrie** (Außenwände, Fenster, Wärmebrücken, Erdreich, Dach, Nachbarräume, Lüftung); Heizkörper werden automatisch dem Raum zugeordnet und ausgelegt.
- **Lüftung** mit Zu-/Abluft, Wärmerückgewinnung und Luftströmen zwischen Räumen und über die Treppe.
- **Simulation im Zeitverlauf:** Raumtemperaturen, Thermostatventile, Heizkurve, Wetter, Sonne, Nachtabsenkung; Zeitregler, Abspielen, Wärmebild in 2D und 3D, Diagramm.
- **3D-Ansicht** neben dem 2D-Plan: Rohre mit Dämmung im echten Maßstab, Heizkörper, Wärmeerzeuger, Wände aus dem Grundriss. **Verlegehöhen und Steigleitungen** beim Zeichnen.
- **Regeln an der Geometrie:** Dämmdicke nach GEG Anlage 8, Prüfung des Mindestabstands und von Kollisionen zwischen Rohren.
- **Export:** Projekt (.json), Plan als DXF in Originalkoordinaten, Tabellen als CSV (Excel), Bericht mit Schriftfeld (HTML/PDF), Projektarchiv (ZIP).
- Oberfläche Deutsch, Russisch, Englisch; Desktop und Handy; heller und dunkler Modus.

### Grenzen dieser Version
Noch nicht enthalten: Elektro, Brandschutz, Regenwasser (siehe Roadmap). Die Haustechnik wird automatisch und vereinfacht trassiert; einzelne Leitungen sind noch nicht frei editierbar. Nur verzweigte Zweirohr-Heizungsnetze (keine Ringe). Die Simulation ist ein vereinfachtes Modell für Verständnis und Varianten, kein Nachweis. ζ-Werte, Heizlast und Rohrmaße sind Richtwerte: **vor dem Einsatz in echten Projekten prüfen.** DWG wird nicht direkt gelesen, bitte als DXF speichern. Plan: [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Русский

### Как запустить
1. Скачайте [`OpenTGA.html`](OpenTGA.html) (кнопка «Download raw file»).
2. Откройте двойным щелчком: программа запустится в браузере. Интернет и установка не нужны.

### Возможности (версия 0.8)
- **Инженерные системы без коллизий:** все трассы прокладываются по сетке, которая знает стены (пересекаются только под прямым углом), шахты, инсталляции и все остальные системы; затем 3D-проверка коллизий всех труб с изоляцией (минимум 10 мм). Монтажные уровни как на практике: отопление и водопровод в конструкции пола на плите (пересечения друг над другом, высота пола проверяется), канализация 1-го этажа под плитой в песчаной подушке, вентиляция в подвесном потолке подсобных помещений с клапанами над дверями.
- **Фитинги как у монтажника:** отводы воздуховодов с радиусом, канализация только с отводами 45° и тройниками 45°, основание стояка, пресс-фитинги, обводные отводы на пересечениях, сифоны, ревизии.
- **Крепления:** шпильки с хомутами к потолку, хомуты к стене на стояках, держатели труб на плите, песчаная подушка, кронштейны радиаторов, рамы инсталляций, обшивка шахт — со спецификацией.
- **Электрика (DIN 18015):** щит учёта и распределения, группы с автоматами и УЗО, розетки/выключатели/светильники в каждой комнате, кабели только в монтажных зонах, падение напряжения ≤ 3 %, фундаментный заземлитель.
- Сантехприборы как настоящие 3D-модели (подвесной унитаз, умывальник с сифоном, душ со стеклом, ванна, кухонная мойка), котельная с тепловым насосом, бойлером, буфером, баком, вентустановкой; режим 3D «Только инженерия» и подписи в 3D.

- **Инженерные системы строятся из модели здания:** ставите сантехприборы (унитаз, умывальник, душ, ванна, мойка, посудомойка, стиральная машина), а программа сама прокладывает **водопровод** ХВ/ГВ/циркуляцию с вводом снаружи (счётчик, фильтр, редуктор), считает пиковый расход по DIN 1988-300 и давление у каждого прибора; **канализацию** с отводами, стояком DN 100 с вентиляцией через кровлю, лежаком под плитой с уклоном 2 %, выпуском через фундамент в колодец и городскую сеть (выход), расход по EN 12056-2; **вентиляцию** с установкой с рекуперацией, наружным воздухом и выбросом, приточными и вытяжными воздуховодами, клапанами в каждой комнате, подбором сечений и давления вентилятора; **отопление** с подачей и обраткой, тепловым насосом с наружным блоком или газовым котлом, буфером, насосом, расширительным баком (DIN EN 12828), предохранительным клапаном, бойлером ГВС.
- Системы включаются и выключаются как слои, оборудование перетаскивается мышью, всё видно в 2D и 3D; спецификация труб по системам и оборудования; вкладка «Системы» со всеми расчётными величинами; DXF со слоями по системам.
- **Черчение:** теплогенератор, трубы, радиаторы; тройники на ответвлениях создаются сами; сетка, режим 90°, ввод длины с клавиатуры, отмена и повтор.
- **План-подложка:** импорт DXF архитектора (линии, полилинии, блоки, тексты).
- **Расчёт при каждом изменении:** подбор диаметров, скорость, удельные потери R, местные сопротивления, диктующее кольцо, насос (расход и напор), дросселирование на каждом радиаторе (гидравлическая увязка).
- **Спецификация:** длины труб по размерам, отводы, тройники, переходы.
- **Теплопотери помещения** (упрощённо) прямо у радиатора.
- **Данные проекта и мастер** нового проекта (температуры, материал, расчётная наружная температура).
- **Замечания на плане** со статусом, экспорт в **BCF 2.1** (BIMcollab, Solibri, Revit …).
- **Стены, двери, окна, фундамент:** стены строятся по комнатам с реальной толщиной и слоями из конструкции (штриховка на плане, слои в 3D); двери с открыванием, оконные проёмы; плита, ленточный фундамент, перекрытия, крыша; арматура в режиме «рентген»; узел цоколя чертежом; объёмы коробки (бетон, арматура, кладка, утеплитель).
- **Модель здания:** место (θe, среднегодовая), этажи, комнаты, окна, конструкции из слоёв с λ → U по DIN EN ISO 6946.
- **Теплопотери комнат по геометрии** (наружные стены, окна, мостики холода, грунт, крыша, соседние комнаты, вентиляция); радиаторы сами привязываются к комнатам и подбираются.
- **Вентиляция:** приток и вытяжка, рекуперация, перетоки воздуха между комнатами и по лестнице.
- **Симуляция во времени:** температуры комнат, термостаты, отопительная кривая, погода, солнце, ночное понижение; ползунок времени, проигрывание, тепловая карта в 2D и 3D, график.
- **3D-вид** рядом с 2D-планом: трубы с изоляцией в реальном масштабе, радиаторы, теплогенератор, стены из плана. **Высоты прокладки и стояки** при черчении.
- **Нормы по геометрии:** толщина изоляции по GEG (прил. 8), проверка минимального расстояния и пересечений труб.
- **Экспорт:** проект (.json), план в DXF в исходных координатах, таблицы в CSV (Excel), отчёт со штампом (HTML/PDF), архив проекта (ZIP).
- Интерфейс на немецком, русском и английском; компьютер и телефон; светлая и тёмная тема.

### Ограничения
Пока нет: электрики, пожарной безопасности, ливнёвки (см. план). Инженерные системы трассируются автоматически и упрощённо; отдельные трубы пока нельзя редактировать вручную. Только тупиковые двухтрубные системы отопления (без колец). Симуляция — упрощённая модель для понимания и сравнения вариантов, не расчётное обоснование. Значения ζ, теплопотери и размеры труб ориентировочные: **проверяйте перед реальными проектами.** DWG напрямую не читается, сохраните как DXF.

---

## English

### Run it
Download [`OpenTGA.html`](OpenTGA.html) and open it in any browser. No installation, works offline.

### Features (version 0.8)
Clash-free services: grid routing that knows walls, shafts, pre-walls and all trades, then a 3D clash check of all lines incl. insulation; installation zones as in practice (floor build-up, under the slab, suspended ceiling); fittings like an installer (duct bends with radius, 45° drainage branches, crossing offsets); fixings (rods, clamps, clips, sand bed, brackets, pre-wall frames); electrical installation per DIN 18015; detailed 3D fixtures and plant; MEP-only 3D view.

Building services generated from the building model: place sanitary fixtures and get drinking water (cold, hot, circulation) with the house connection and DIN 1988-300 peak flows, drainage with stack, ground drain at 2 % to the inspection chamber and sewer (EN 12056-2), mechanical ventilation with unit, ducts and terminals, and the heating plant with flow/return, generator, buffer, pump, expansion vessel and hot-water cylinder; trade layers, draggable plant, systems tab, BOM per system, DXF layers per system.
Draw heat source, pipes and radiators (tees on branches are automatic); import an architect’s DXF as a background; live pipe sizing, pressure losses, index circuit, pump duty and per-radiator balancing; bill of materials; building model (site, floors, rooms, windows, layered constructions with U-values per ISO 6946); room heat loads from geometry with automatic radiator sizing; ventilation with air flows between rooms; time-based thermal simulation with time slider and heat map in 2D/3D; project data and new-project wizard; issues on the plan with BCF 2.1 export; 3D view next to the plan with laying heights and risers; GEG insulation and pipe clearance/collision checks; project archive (ZIP); export to project JSON, DXF in the plan’s original coordinates, CSV and an HTML/PDF report. UI in German, Russian and English.

### Limits
Not yet: electrical, fire protection, rainwater. Services are routed automatically and simplified. Branched two-pipe heating networks only (no loops). ζ values, heat loads and pipe dimensions are typical values: **verify before using results on real projects.**

---

## Für Entwickler · Для разработчиков · For developers

```
OpenTGA.html          fertige App (wird aus web/src gebaut)
web/src/              App-Quellen: head.html, calc.js, i18n.js, app.js
web/build.py          baut OpenTGA.html
web/test/             Node-Tests des Rechenkerns der App
src/opentga/          Python-Kern: Modell, Hydraulik, Katalog, DXF/JSON
tests/                pytest, inkl. Vergleich App (JS) ↔ Python
docs/                 Architektur, Entscheidungen, Roadmap
```

```bash
python web/build.py                       # App bauen
node --test web/test/calc.test.js         # Tests der App
pip install -e . && python -m pytest      # Python-Kern + Paritätstest JS ↔ Python
python -m opentga calc projekt.opentga.json   # Projektdatei der App mit Python rechnen
```

Projektdateien der App und des Python-Kerns haben dasselbe Format. Ein Test stellt sicher, dass beide exakt dieselben Ergebnisse liefern.

Beiträge sind willkommen: Issue eröffnen oder Pull Request schicken. Jede neue Berechnung braucht einen Test gegen ein Rechenbeispiel aus der Norm oder eine unabhängige Rechnung.

## Lizenz · Лицензия · License

Noch nicht festgelegt: das Repository ist während der Entwicklung privat. Optionen siehe [`docs/DECISIONS.md`](docs/DECISIONS.md) (ADR-9).
