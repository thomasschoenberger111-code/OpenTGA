# Wissensquellen · Источники знаний

`raw/` – Originale, werden nie verändert: `raw/<kategorie>/<fachbereich>/<datei>`
(z. B. `raw/norm/trinkwasser/DIN_1988-300.pdf`, `raw/richtlinie/brandschutz/MLAR_2016.pdf`,
`raw/katalog/heizung/Vaillant_aroTHERM.pdf`). Eine Datei `<datei>.meta.json`
`{"category": "...", "section": "...", "title": "..."}` überschreibt die Zuordnung.

`parsed/` – erzeugt: Markdown und JSON je Datei. Neu erzeugen mit `python -m ingestion index --force`.

Normen (DIN, VDI …) sind lizenziert: `raw/` und `parsed/` sind in `.gitignore` und kommen nie ins Repository.

Индексация: `python -m ingestion index` (подробности – API_CONTRACT.md, раздел Run).
