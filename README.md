# OpenTGA

**Freie Software für die Planung und Berechnung der Haustechnik (TGA).**
Rohrnetz zeichnen, Dimensionen, Druckverluste, Pumpe und hydraulischen Abgleich sofort berechnen. Läuft im Browser, ohne Installation.

[Deutsch](#deutsch) · [Русский](#русский) · [English](#english)

---

## Deutsch

### Programm starten
1. [`OpenTGA.html`](OpenTGA.html) herunterladen (Button „Download raw file“).
2. Doppelklick: die Datei öffnet sich im Browser. Kein Internet und keine Installation nötig.

### Was es kann (Version 0.11)
- **Neu in 0.11:** **Anlage (Wasserverteilstation)** – Detailmodell der Montageplatte aus dem Gebäudemodell: Motor-Kugelhähne mit Leckageschutz-Steuergerät, Absperrhähne, Rückspülfilter, Manometer, Druckminderer, Wasserzähler, Rückflussverhinderer und zwei Verteilerbalken mit je einem Abgang pro Entnahmestelle (Kalt/Warm, versetzt, mit Reserveabgängen), maßstäbliche schattierte Ansicht mit Positionsnummern, **Stückliste** (Pos., Kennzeichen wie KW-MKH1, Benennung, Ausführung, Norm, DN, Menge, Rohr-, Fitting- und Schellenmengen), CSV/SVG/PNG-Export, Teil des Berichts. **Schemata in beide Richtungen** (Ansicht „Schema“): aus dem Modell entstehen Heizungsschema (Erzeuger, Pumpe, Sicherheitsventil, MAG, Puffer, Stränge je Geschoss, Heizkörper), Lüftungsschema (KWL mit WRG, Filter, Ventilatoren, Zu-/Abluftauslässe je Raum), Einlinienschema Elektro (Zähler, FI, LS je Stromkreis) und Trinkwasserschema (Hausanschluss, Zähler, Druckminderer, Rückflussverhinderer, Entnahmestellen) – dazu die Vorlage **RLT-Vollklimaanlage** mit nummerierten Bauteilen und Regelkreisen. Im Editor lassen sich 60 Symbole setzen, drehen und per Ziehen verbinden (Medienfarben: Vorlauf rot, Rücklauf blau gestrichelt …); **Prüfen** findet fehlende Schutzorgane, vermischte Medien und nicht angeschlossene Verbraucher; **Simulation** lässt Strömung und Pumpen laufen; **→ Modell** überträgt Heizkörper, Luftmengen und Entnahmestellen ins Gebäudemodell; Export als SVG/PNG.
- **Neu in 0.10:** **Raum aus DXF erfassen** (E) – in einen Raum des Architektenplans klicken, der geschlossene Bereich wird Raum mit Name und Nutzung aus dem Plantext (Türöffnungen bis 1,1 m werden überbrückt); **Schnitte** (A) – Schnittlinie A–A mit Blickrichtung und Tiefe, Schnittansicht über alle Geschosse mit geschnittenen Wand- und Deckenschichten; **Melderberechnung je Raum** nach DIN 14676-1 (≤ 60 m² je Melder, Flure 15 m / 7,5 m) oder für eine Brandmeldeanlage mit eigener Überwachungsfläche und D_H, mit Überwachungsbereichen im Plan; **Systemnavigator Elektro** (Verteiler → FI-Gruppen → Stromkreise mit Außenleiter L1/L2/L3, Ib, ΔU → Auslässe) und Beschriftung der Auslässe mit Stromkreis und Phase; **Spurlinien** beim Zeichnen (an entfernten Punkten ausrichten); **Leistungsverzeichnis als GAEB DA XML (X83)** mit Kurz- und Langtexten.
- **Ebenen je Gewerk:** Architektur, Heizung, Trinkwasser, Abwasser, Lüftung, Elektro, Brandschutz, Außenanlagen, Allgemein – jede mit Unterebenen (z. B. Heizleitungen, Heizkörper, Wärmeerzeuger) ein-/ausschaltbar; gilt für 2D, 3D und DXF (ausgeschaltete Layer im DXF „aus“) und wird mit dem Projekt gespeichert.
- **Lesbarer Plan:** Schrift wächst und schrumpft mit dem Zoom wie Planschrift (1:50), Texte überdecken sich nicht; **Raumstempel** (Nr., Name, NGF, Umfang, lichte Höhe, Bodenbelag, Temperatur, Heizlast); **Nordpfeil**; Wandtypen AW1/IW1 am Bauteil und Legende der Aufbauten mit Schraffur und U-Wert.
- **Treppe nach DIN 18065** (zweiläufig mit Podest oder gerade): Grenzmaße werden geprüft, Lauflinie und Schnittdarstellung im Plan, Deckenloch und Geländer, 3D.
- **Heizkörper an der Wand** (Typ 22, 40 mm Wandabstand), Anschluss **aus der Wand** über Hahnblock – keine Leitung läuft sichtbar über den Boden; in 3D werden Leitungen im Fußbodenaufbau des Obergeschosses mit dem Geschoss ausgeblendet.
- **Brandschutz:** Gebäudeklasse (MBO § 2), 1. Rettungsweg je Raum (Treppe → Ausgang) mit Länge, 2. Rettungsweg über Rettungsfenster (lichte Öffnung ≥ 0,90 × 1,20 m, Brüstung ≤ 1,20 m, MBO § 37), Rauchwarnmelder (Schlafräume, Kinderzimmer, Flure der Rettungswege; ≥ 0,5 m von Wand und Leuchte), Zugang Feuerwehr ≥ 1,25 m und Anleiterstellen (≤ 8 m Brüstungshöhe), Absperrungen Wasser/Strom, Sammelstelle.
- **Lageplan mit Grundstücksentwässerung:** Grundstück, Straße, öffentlicher SW- und RW-Kanal, Grundleitungen mit Gefälle und frostfreier Überdeckung, Kontrollschacht DN 1000 direkt hinter der Grundstücksgrenze (≤ 15 m zum Kanal), Anschlusskanal, Absturz, Höhen (Deckel, Sohle), Regenwasser mit Fallrohren und eigenem Schacht, Versorgungsleitungen zur Mehrsparten-Hauseinführung, Rückstauebene, Prüfung Fettabscheider.
- **Echte Produkte als Referenz:** Geberit Duofix (WC), Zehnder ComfoAir Q350 (KWL), Vaillant aroTHERM plus VWL 75/6 A (Außeneinheit), Vaillant uniSTOR plus VIH RW 200/2 B, Reflex N 25, Zählerschrank 1 Zählerplatz + Verteiler mit APZ – mit Maßen aus den Datenblättern.
- **Platzprüfung:** Objekte, Geräte, Heizkörper, Treppe, Türaufschläge und Bedienflächen (1,20 m vor Zählerschrank und Hauseinführung) dürfen sich nicht überlagern.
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
Lage und Tiefe von Kanal und Leitungen im Lageplan sind schematisch (Werte des Netzbetreibers eintragen); Brandschutz ist eine Planungshilfe für Wohngebäude der Gebäudeklassen 1–2, kein Brandschutznachweis. Die Haustechnik wird automatisch und vereinfacht trassiert; einzelne Leitungen sind noch nicht frei editierbar. Nur verzweigte Zweirohr-Heizungsnetze (keine Ringe). Die Simulation ist ein vereinfachtes Modell für Verständnis und Varianten, kein Nachweis. ζ-Werte, Heizlast und Rohrmaße sind Richtwerte: **vor dem Einsatz in echten Projekten prüfen.** DWG wird nicht direkt gelesen, bitte als DXF speichern. Plan: [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Русский

### Как запустить
1. Скачайте [`OpenTGA.html`](OpenTGA.html) (кнопка «Download raw file»).
2. Откройте двойным щелчком: программа запустится в браузере. Интернет и установка не нужны.

### Возможности (версия 0.11)
- **Новое в 0.11:** **узел (водораспределительная станция)** — детальная модель монтажной плиты по модели здания: краны с электроприводом и блок защиты от протечек, запорные краны, промывные фильтры, манометры, редуктор, счётчики, обратные клапаны и два коллектора с отводом на каждую точку водоразбора; вид в масштабе с номерами позиций, **спецификация** (поз., обозначение вроде KW-MKH1, наименование, исполнение, норма, DN, количество), экспорт CSV/SVG/PNG, включена в отчёт. **Схемы в обе стороны** (вид «Схема»): из модели строятся схема отопления, схема вентиляции (рекуператор, фильтры, вентиляторы, решётки по помещениям), однолинейная схема электрики (УЗО, автоматы по группам) и схема водоснабжения; плюс шаблон **приточно-вытяжной установки** с нумерацией элементов и контурами регулирования. В редакторе ~60 символов, соединение перетаскиванием, цвета сред; **«Проверить»** находит отсутствующую защиту, смешение сред и неподключённых потребителей; **«Симуляция»** показывает движение среды; **«→ Модель»** переносит радиаторы, расходы воздуха и точки водоразбора в модель; экспорт SVG/PNG.
- **Новое в 0.10:** **помещение из DXF** (E) — щелчок внутри помещения на плане архитектора создаёт помещение с именем и назначением из текста плана (дверные проёмы до 1,1 м перекрываются); **разрезы** (A) — линия A–A с направлением и глубиной, вид разреза по всем этажам с закрашенными слоями стен и перекрытий; **расчёт дымовых извещателей** по DIN 14676-1 (≤ 60 м² на извещатель, коридоры 15 м / 7,5 м) или для пожарной сигнализации со своими A_max и D_H, зоны контроля на плане; **навигатор систем «Электрика»** (щит → группы УЗО → цепи с фазой L1/L2/L3, Ib, ΔU → выводы) и подписи выводов с цепью и фазой; **следящие линии** при рисовании; **спецификация в GAEB DA XML (X83)** с краткими и полными текстами.
- **Слои по разделам (Gewerke):** архитектура, отопление, водопровод, канализация, вентиляция, электрика, пожарная безопасность, участок, общее — у каждого подслои (например трубы отопления, радиаторы, генератор), включаются и выключаются в 2D, 3D и DXF и сохраняются в проекте.
- **Читаемый чертёж:** текст масштабируется с зумом как надписи чертежа (1:50) и не накладывается друг на друга; **штампы помещений** (номер, название, площадь, периметр, высота в свету, покрытие пола, температура, теплопотери); **знак севера**; марки стен AW1/IW1 и легенда конструкций со штриховкой и U.
- **Лестница по DIN 18065** (двухмаршевая с площадкой или прямая): проверка размеров, линия хода и разрез на плане, проём в перекрытии с ограждением, 3D.
- **Радиаторы на стене** (тип 22, 40 мм от стены), подключение **из стены** через узел (Hahnblock) — по полу ничего не идёт; в 3D трубы в полу верхнего этажа скрываются вместе с этажом.
- **Пожарная безопасность:** класс здания (MBO § 2), 1-й путь эвакуации из каждой комнаты (лестница → выход) с длиной, 2-й путь через окно спасения (проём ≥ 0,90 × 1,20 м, подоконник ≤ 1,20 м, MBO § 37), дымовые извещатели (спальни, детские, коридоры путей эвакуации; ≥ 0,5 м от стен и светильников), проход пожарных ≥ 1,25 м и места установки лестниц (подоконник ≤ 8 м), перекрытие воды и главный выключатель, место сбора.
- **Генплан с наружной канализацией:** участок, улица, городские бытовой и ливневый коллекторы, подземные трубы с уклоном и глубиной ниже промерзания, ревизионный колодец DN 1000 сразу за границей участка (≤ 15 м до коллектора), присоединение, перепад, отметки (крышка, лоток), ливнёвка с водосточными трубами и своим колодцем, вводы сетей к многосетевому вводу, уровень подпора, проверка жироуловителя.
- **Реальные изделия как пример:** Geberit Duofix, Zehnder ComfoAir Q350, Vaillant aroTHERM plus VWL 75/6 A, Vaillant uniSTOR plus VIH RW 200/2 B, Reflex N 25, щит учёта с одним счётчиком — с размерами из паспортов.
- **Проверка места:** приборы, оборудование, радиаторы, лестница, открывание дверей и зоны обслуживания (1,20 м перед щитом и вводом) не должны перекрываться.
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
Положение и глубина сетей на генплане схематичны (подставьте данные оператора сети); пожарная часть — помощь при проектировании жилых домов классов 1–2, не расчёт пожарной безопасности. Инженерные системы трассируются автоматически и упрощённо; отдельные трубы пока нельзя редактировать вручную. Только тупиковые двухтрубные системы отопления (без колец). Симуляция — упрощённая модель для понимания и сравнения вариантов, не расчётное обоснование. Значения ζ, теплопотери и размеры труб ориентировочные: **проверяйте перед реальными проектами.** DWG напрямую не читается, сохраните как DXF.

---

## English

### Run it
Download [`OpenTGA.html`](OpenTGA.html) and open it in any browser. No installation, works offline.

### Features (version 0.11)
New in 0.11: a detailed **water distribution station** (mounting board with leak protection, filters, gauges, pressure reducer, meters, check valves and two manifolds; one branch per fixture) with a shaded to-scale view, numbered positions and a **parts list** with designations, standards, DN and quantities (CSV/SVG/PNG, also in the report). **Schematics in both directions** (Schema view): heating, ventilation, single-line electrical and drinking-water diagrams are generated from the building model, plus a full air-conditioning unit template with numbered parts and control loops. The editor has ~60 symbols, drag-to-connect with medium colours, a rule check, a flow simulation, SVG/PNG export, and “→ Model” writes radiators, air flows and fixtures back into the building.

New in 0.10: room capture from the DXF plan (E), section lines with a clipped orthographic section view (A), smoke detectors per room by area and distance (DIN 14676-1 or fire alarm values) with monitored areas, electrical system navigator with RCD groups and phase balance, tracking lines while drawing, bill of quantities as GAEB DA XML (X83).

Layers per trade with sub-layers (2D, 3D, DXF, saved with the project); readable plans with zoom-scaled, non-overlapping text, room stamps, north arrow, wall types and a build-up legend; stairs to DIN 18065 with slab opening and railing; radiators on the wall with the connection out of the wall; fire protection (building class, escape routes, rescue windows, smoke alarms, fire brigade access and ladder positions); site plan with public sewers, inspection chambers, levels, rainwater, supply lines, backflow level and the grease separator check; real reference products; space check of objects, door swings and operating areas.

Clash-free services: grid routing that knows walls, shafts, pre-walls and all trades, then a 3D clash check of all lines incl. insulation; installation zones as in practice (floor build-up, under the slab, suspended ceiling); fittings like an installer (duct bends with radius, 45° drainage branches, crossing offsets); fixings (rods, clamps, clips, sand bed, brackets, pre-wall frames); electrical installation per DIN 18015; detailed 3D fixtures and plant; MEP-only 3D view.

Building services generated from the building model: place sanitary fixtures and get drinking water (cold, hot, circulation) with the house connection and DIN 1988-300 peak flows, drainage with stack, ground drain at 2 % to the inspection chamber and sewer (EN 12056-2), mechanical ventilation with unit, ducts and terminals, and the heating plant with flow/return, generator, buffer, pump, expansion vessel and hot-water cylinder; trade layers, draggable plant, systems tab, BOM per system, DXF layers per system.
Draw heat source, pipes and radiators (tees on branches are automatic); import an architect’s DXF as a background; live pipe sizing, pressure losses, index circuit, pump duty and per-radiator balancing; bill of materials; building model (site, floors, rooms, windows, layered constructions with U-values per ISO 6946); room heat loads from geometry with automatic radiator sizing; ventilation with air flows between rooms; time-based thermal simulation with time slider and heat map in 2D/3D; project data and new-project wizard; issues on the plan with BCF 2.1 export; 3D view next to the plan with laying heights and risers; GEG insulation and pipe clearance/collision checks; project archive (ZIP); export to project JSON, DXF in the plan’s original coordinates, CSV and an HTML/PDF report. UI in German, Russian and English.

### Limits
Sewer positions and depths in the site plan are schematic (enter the operator's values); the fire protection part is a planning aid for residential buildings of classes 1–2, not a fire safety certificate. Services are routed automatically and simplified. Branched two-pipe heating networks only (no loops). ζ values, heat loads and pipe dimensions are typical values: **verify before using results on real projects.**

---

## Für Entwickler · Для разработчиков · For developers

```
OpenTGA.html          fertige App (wird aus web/src gebaut)
web/src/              App-Quellen: head.html, calc.js, i18n.js, app.js
web/build.py          baut OpenTGA.html
web/test/             Node-Tests des Rechenkerns der App
src/opentga/          Python-Kern: Modell, Hydraulik, Katalog, DXF/JSON; api/ = Schemas + Services
server.py             HTTP-API (FastAPI) – Vertrag: API_CONTRACT.md
ingestion/            Wissensbasis: Normen, Kataloge, Modelle → Markdown / SQLite / JSON + Suche
data/quellen/raw/     Originale (nicht im Git)
tests/                pytest, inkl. Vergleich App (JS) ↔ Python
docs/                 Architektur, Entscheidungen, Roadmap
```

```bash
python web/build.py                       # App bauen
node --test web/test/calc.test.js         # Tests der App
pip install -e . && python -m pytest      # Python-Kern + Paritätstest JS ↔ Python
python -m opentga calc projekt.opentga.json   # Projektdatei der App mit Python rechnen

pip install -r requirements.txt && cp .env.example .env   # OPENTGA_API_KEY eintragen
uvicorn server:app --host 127.0.0.1 --port 8000           # HTTP-API, Doku unter /docs
python -m ingestion index                                  # data/quellen/raw indexieren
python -m ingestion search "Mindestfließdruck Waschtisch"
```

Die HTTP-API und die Wissensbasis arbeiten nur lokal: keine kostenpflichtigen oder Cloud-Dienste (ADR-12).

Projektdateien der App und des Python-Kerns haben dasselbe Format. Ein Test stellt sicher, dass beide exakt dieselben Ergebnisse liefern.

Beiträge sind willkommen: Issue eröffnen oder Pull Request schicken. Jede neue Berechnung braucht einen Test gegen ein Rechenbeispiel aus der Norm oder eine unabhängige Rechnung.

## Lizenz · Лицензия · License

Noch nicht festgelegt: das Repository ist während der Entwicklung privat. Optionen siehe [`docs/DECISIONS.md`](docs/DECISIONS.md) (ADR-9).
