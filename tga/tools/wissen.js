// writes WISSEN.md, OFFENE_FRAGEN.md from the data: node tga/tools/wissen.js  (one truth for text and program)
'use strict';
const fs = require('fs'), path = require('path'), { D } = require('../src/daten.js');
const z = v => (v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? Object.entries(v).map(([k, q]) => `${k}: ${z(q)}`).join('; ') : String(v)), q = r => r.source.map(s => `[${s.q}](#${s.q.toLowerCase()})${s.stelle ? ', ' + s.stelle : ''}`).join('; ') + (r.strittig ? ` **strittig:** ${r.strittig}` : '');
const tab = (kopf, R, f) => `| ${kopf.join(' | ')} | Norm | Quelle |\n|${kopf.map(() => ' --- |').join('')} --- | --- |\n` + R.map(r => `| ${f(r).map(z).join(' | ')} | ${r.norm} | ${q(r)} |`).join('\n') + '\n';
const H = D.heizung, S = D.sanitaer, L = D.lueftung, B = D.brandschutz;
const regel = r => [r.abschnitt, r.regel, Object.entries(r).filter(([k]) => !['id', 'abschnitt', 'regel', 'norm', 'source', 'geprueft', 'strittig'].includes(k)).map(([k, v]) => `${k} = ${z(v)}`).join('; ')];
function wissen() {
  return `# Wissen TGA

Erzeugt aus \`tga/data/\` mit \`node tga/tools/wissen.js\`. Nicht von Hand ändern.

- **Kein Wert ist geprüft.** In den Daten steht überall \`geprueft: false\`, bis der Planer ihn an der Quelle bestätigt.
- Die Normtexte lagen nicht vor. Die Zahlen stammen aus amtlichen Richtlinien, Herstellerunterlagen und Fachveröffentlichungen, die die Norm nennen.
- Lesart je Quelle: \`text\` = Originaltext gelesen, \`auszug\` = Textauszug der Seite, \`wiedergabe\` = von einem Lesewerkzeug wiedergegeben, Tabellen können verschoben sein. Diese zuerst prüfen.
- Was fehlt, steht in [OFFENE_FRAGEN.md](OFFENE_FRAGEN.md).

## Heizung

### Innentemperaturen

${tab(['Raum', 'Wert', 'Einheit'], H.innentemperatur, r => [r.raum, r.wert, r.einheit])}
### Wärmebrückenzuschlag und Luftdichtheit

${tab(['Bedingung', 'Wert', 'Einheit'], [...H.waermebruecken, ...H.luftdichtheit], r => [r.bedingung, r.wert, r.einheit])}
Dieselbe Quelle nennt für die zurückgezogene DIN EN 12831 0,10 ohne und 0,15 mit Anschlüssen nach DIN 4108 Beiblatt 2. Das wirkt vertauscht und ist nicht übernommen.

### Heizkörper

${tab(['Größe', 'Wert', 'Einheit'], [...H.heizkoerper, ...H.oberflaeche], r => [r.groesse, r.wert, r.einheit])}
Umrechnung: Q = Q_N · (ΔT_ln / 49,83)^n mit ΔT_ln = (T_V − T_R) / ln((T_V − T_i) / (T_R − T_i)).

## Sanitär

### Berechnungsdurchfluss und Mindestfließdruck

${tab(['Entnahmestelle', 'kalt l/s', 'warm l/s', 'p min bar', 'DN'], S.entnahme, r => [r.entnahme, r.vr_kalt, r.vr_warm, r.p_min_bar, r.dn])}
### Spitzendurchfluss V_S = a · (ΣV_R)^b − c

${tab(['Nutzung', 'a', 'b', 'c'], S.spitze, r => [r.nutzung, r.a, r.b, r.c])}
### Regeln und Hygiene

${tab(['Regel', 'Wert', 'Einheit'], [...S.regeln, ...S.hygiene], r => [r.regel, r.wert, r.einheit])}
### Anschlusswerte DU

${tab(['Gegenstand', 'DU l/s'], S.du, r => [r.gegenstand, r.du])}
### Abflusskennzahl K, Q_ww = K · √ΣDU, mindestens der größte einzelne DU

${tab(['Nutzung', 'K'], S.k, r => [r.nutzung, r.k])}
### Unbelüftete Sammelanschlussleitungen, höchste ΣDU

${tab(['DN', 'di mm', 'K 0,5', 'K 0,7', 'K 1,0', 'L max m', 'Bedingung'], S.sammelanschluss, r => [r.dn, r.di_mm, r.du_k05, r.du_k07, r.du_k10, r.l_max_m, r.bedingung])}
${tab(['Regel'], S.einzelanschluss, r => [r.regel])}
### Fallleitungen, Q_max in l/s

${tab(['DN', 'di mm', 'Hauptlüftung', 'mit Innenradius', 'mit Nebenlüftung', 'Nebenlüftung + Innenradius'], S.fallleitung, r => [r.dn, r.di_mm, r.haupt, r.haupt_innen, r.neben, r.neben_innen])}
${tab(['Regel', 'DN'], S.fallleitung_min, r => [r.regel, r.dn])}
### Gefälle

${tab(['Regel', 'Wert', 'Einheit', 'v min m/s', 'v max m/s', 'h/di'], S.gefaelle, r => [r.regel, r.wert, r.einheit, r.v_min, r.v_max, r.h_di])}
## Lüftung

### Wohnungen

${tab(['Formel'], L.nennlueftung, r => [r.formel])}
${tab(['Stufe', 'Faktor'], L.stufen, r => [r.stufe, r.f])}
${tab(['Belegung', 'Wärmeschutz', 'f_WS (Feuchteschutz)'], L.feuchteschutz, r => [r.belegung, r.waermeschutz, r.f])}
${tab(['Infiltration', 'Wind', 'e_z', 'n50'], L.infiltration, r => [r.geschosse || r.bedingung, r.wind, r.e_z, r.n50])}
${tab(['Raum', 'm³/h'], [...L.abluft_wohnung, ...L.innenliegend], r => [r.raum, r.wert])}
${tab(['Zuluftraum', 'Anteil', '±', 'm³/h je Person mind.'], L.zuluft_anteil, r => [r.raum, r.f, r.toleranz, r.q_person_min])}
### Nichtwohngebäude

${tab(['Kategorie', 'm³/h je Person', 'm³/(h·m²) sehr schadstoffarm', 'schadstoffarm', 'nicht schadstoffarm'], L.nichtwohnen, r => [r.kategorie, r.q_person, r.q_flaeche_sehr_arm, r.q_flaeche_arm, r.q_flaeche_nicht_arm])}
${tab(['Regel', 'Wert', 'Einheit'], L.mindest, r => [r.regel, r.wert, r.einheit])}
## Brandschutz

Gelesen wurde die LAR Baden-Württemberg vom November 2025. Sie beruht auf der MLAR 2020. Für jedes Projekt gilt die Fassung des Landes, in Hannover die niedersächsische.

### Leitungen

${tab(['Abschnitt', 'Regel', 'Zahlen'], B.leitungen, regel)}
### Lüftung

${tab(['Abschnitt', 'Regel', 'Zahlen'], B.lueftung, regel)}
### Flucht- und Rettungsplan

${tab(['Feld', 'Regel'], B.plaene.flucht, r => [r.feld, r.regel])}
### Feuerwehrplan

${tab(['Feld', 'Regel'], B.plaene.feuerwehr, r => [r.feld, r.regel])}
### Feuerwehr-Laufkarte

${tab(['Feld', 'Regel'], B.plaene.laufkarte, r => [r.feld, r.regel])}
## Rohre und Luftleitungen

${tab(['Bezeichnung', 'Typ', 'Material', 'da mm', 's mm', 'di mm', 'kg/m', 'l/m'], D.details.filter(r => /^(Rohr|Luftkanal)/.test(r.typ)), r => [r.bezeichnung, r.typ, r.material, r.da, r.s, r.di, r.gewicht_kg_m, r.inhalt_l_m])}
## Formstücke

z = Achse bis Rohranschlag, l = Achse bis Ende des Formstücks. Bei T-Stück und Abzweig gilt 1 und 3 für den Durchgang, 2 für den Abgang.

${tab(['Bezeichnung', 'Winkel', 'r mm', 'z mm', 'l mm', 'Hinweis'], D.details.filter(r => r.typ === 'Bogen'), r => [r.bezeichnung, r.winkel, r.r, r.z ?? [r.z1, r.z2].filter(v => v != null), r.l, r.strittig || r.hinweis])}
${tab(['Bezeichnung', 'z1 / z2 / z3', 'l1 / l2 / l3 oder l', 'Hinweis'], D.details.filter(r => /^(T-Stück|Abzweig)/.test(r.typ)), r => [r.bezeichnung, [r.z1, r.z2, r.z3].filter(v => v != null).join(' / '), r.l1 != null ? [r.l1, r.l2, r.l3].join(' / ') : r.l, r.strittig || r.hinweis])}
${tab(['Bezeichnung', 'l mm'], D.details.filter(r => r.typ === 'Reduzierung'), r => [r.bezeichnung, r.l])}
## Heizkörper, Armaturen, Pumpe

${tab(['Heizkörper', 'Höhe', 'Tiefe', 'W/m bei 75/65/20', 'n', 'kg/m', 'l/m', 'Hinweis'], D.details.filter(r => r.typ === 'Heizkörper'), r => [r.bezeichnung, r.hoehe, r.tiefe, r.q_n_w_m, r.n, r.gewicht_kg_m, r.inhalt_l_m, r.strittig || r.hinweis])}
${tab(['Teil', 'DN', 'l mm', 'Höhe mm', 'kvs m³/h'], D.details.filter(r => /^(Kugelhahn|Pumpe)/.test(r.typ)), r => [r.bezeichnung, r.dn, r.l, r.h ?? r.h2, r.kvs])}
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

${Object.entries(D.quellen).map(([k, v]) => `### ${k}\n\n${v.titel}. ${v.herausgeber}. Art: ${v.art}. Lesart: ${v.gelesen}.${v.url ? ` <${v.url}>` : ` ${v.datei || ''}`}\n`).join('\n')}`.replace(/[ \t]+$/gm, '').trimEnd() + '\n';
}
function fragen() {
  return `# Offene Fragen

Für diese Werte wurde keine Quelle gefunden. Die Funktionen nehmen sie nur an, wenn der Aufrufer sie angibt oder wenn hier Wert **und** Quelle eingetragen und bestätigt sind (\`tga/data/offen.json\`: \`wert\`, \`quelle\`, \`bestaetigt: true\`).

| Kennung | Thema | Frage | Einheit | steht heute im Programm, ohne Quelle |
| --- | --- | --- | --- | --- |
${D.offen.map(o => `| ${o.id} | ${o.thema} | ${o.frage} | ${o.einheit} | ${o.im_programm || '–'} |`).join('\n')}

## Strittige Werte

${[...D.sanitaer.entnahme, ...D.details].filter(r => r.strittig).map(r => `- **${r.id}**: ${r.strittig}`).join('\n')}

## Fragen zu Normen

- \`DIN EN ISO 4067-1\`: Unter dieser Nummer wurde keine deutsche Ausgabe gefunden. Welche Norm für TGA-Sinnbilder soll gelten?
- \`VDI 2087\`: Gilt sie noch, oder ist sie ersetzt?
- Niedersachsen: Welche Fassung der Leitungs- und Lüftungsanlagen-Richtlinie ist eingeführt? Gelesen wurden Baden-Württemberg 2025 und die Musterfassungen.
`;
}
const ziel = f => path.join(__dirname, '..', f);
if (require.main === module) { fs.writeFileSync(ziel('WISSEN.md'), wissen()); fs.writeFileSync(ziel('OFFENE_FRAGEN.md'), fragen()); console.log('WISSEN.md, OFFENE_FRAGEN.md'); }
module.exports = { wissen, fragen };
