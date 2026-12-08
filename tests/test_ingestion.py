"""Ingestion pipeline: routing, parsers, passports, de-duplication, SQLite tables, search."""

import json
import shutil

import pytest

from ingestion import KnowledgeBase, ingest_file, ingest_path, route
from ingestion.chunker import chunk_markdown
from ingestion.common import heading_level
from ingestion.loader import UnsupportedFile
from ingestion.parsers.bim import parse_ifc
from ingestion import tables_db
from coplaner.api.settings import Settings

IFC = r"""ISO-10303-21;
HEADER;
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('0YvctVUKr0kugbFTf53O9L',$,'Testprojekt',$,$,$,$,$,$);
#10=IFCBUILDINGSTOREY('2FCZDorxHDT8NI01kdXi8P',$,'Erdgeschoss',$,$,$,$,$,.ELEMENT.,0.);
#20=IFCPIPESEGMENT('1abcdefghijklmnopqrstu',$,'Rohr K\X2\00FC\X0\che 22x1',$,$,$,$,$,.RIGIDSEGMENT.);
#30=IFCPROPERTYSINGLEVALUE('NominalDiameter',$,IFCPOSITIVELENGTHMEASURE(0.022),$);
#31=IFCPROPERTYSINGLEVALUE('Material',$,IFCLABEL('Kupfer; EN 1057'),$);
#32=IFCPROPERTYSET('3abcdefghijklmnopqrstu',$,'Pset_PipeSegmentTypeCommon',$,(#30,#31));
#33=IFCRELDEFINESBYPROPERTIES('4abcdefghijklmnopqrstu',$,$,$,(#20),#32);
#40=IFCQUANTITYLENGTH('Length',$,$,3.25,$);
#41=IFCELEMENTQUANTITY('5abcdefghijklmnopqrstu',$,'Qto_PipeSegmentBaseQuantities',$,$,(#40));
#42=IFCRELDEFINESBYPROPERTIES('6abcdefghijklmnopqrstu',$,$,$,(#20),#41);
#60=IFCRELCONTAINEDINSPATIALSTRUCTURE('9abcdefghijklmnopqrstu',$,$,$,(#20),#10);
ENDSEC;
END-ISO-10303-21;
"""


@pytest.fixture
def env(tmp_path, monkeypatch):
    for k in ("COPLANER_VECTOR_BACKEND", "COPLANER_EMBED_MODEL"):
        monkeypatch.delenv(k, raising=False)
    s = Settings(data_dir=tmp_path / "data", vector_backend="sqlite")
    s.raw_dir.mkdir(parents=True)
    return s, KnowledgeBase(s)


def _write(settings, rel, content, mode="w"):
    p = settings.raw_dir / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    if mode == "w":
        p.write_text(content, encoding="utf-8")
    else:
        p.write_bytes(content)
    return p


def test_routing():
    assert route("a/b.PDF")[0] == "markdown"
    assert route("x.xlsx")[0] == "sqlite" and route("x.csv")[0] == "sqlite"
    assert route("m.ifc")[0] == "json" and route("p.json")[0] == "json"
    with pytest.raises(UnsupportedFile):
        route("old.doc")
    with pytest.raises(UnsupportedFile):
        route("x.pdf.meta.json")


def test_heading_detection():
    assert heading_level("5.2.1 Bemessung der Leitungen") == 3
    assert heading_level("§ 5 Brandschutz") == 1
    assert heading_level("Anhang A (normativ) Tabellen") == 1
    assert heading_level("3.4 Die Leitung ist zu bemessen.") is None
    assert heading_level("12 15 18 22") is None


def test_chunks_keep_chapter_and_page():
    md = ("<!-- page: 1 -->\n\n# 5 Bemessung\n\n## 5.2 Rohrweiten\n\n" + ("Text über Rohre. " * 150)
          + "\n\n<!-- page: 2 -->\n\n| a | b |\n|---|---|\n" + "| 1 | 2 |\n" * 200)
    ch = chunk_markdown(md)
    assert all(c.chapter == "5 Bemessung > 5.2 Rohrweiten" for c in ch)
    assert ch[0].page == 1 and ch[-1].page == 2
    assert all(len(c.text) <= 1600 for c in ch)
    tables = [c for c in ch if c.text.startswith("| a | b |")]
    assert len(tables) >= 2          # long table split, header repeated


def test_text_markdown_html_and_passport(env):
    s, kb = env
    _write(s, "norm/trinkwasser/hinweis.txt", "Hinweise\n\n5.2 Mindestfließdruck\nWaschtisch 1000 hPa.\n")
    _write(s, "allgemein/notiz.md", "# Notiz\n\n## Heizung\n\nVorlauf 35 °C.\n")
    _write(s, "web/lueftung/kwl.html", "<html><head><title>KWL</title><script>x=1</script></head><body>"
           "<nav>menu</nav><main><h1>Wohnraumlüftung</h1><h2>Filter</h2><p>Filterklasse ISO ePM1 für Zuluft.</p>"
           "<table><tr><th>Raum</th><th>Abluft</th></tr><tr><td>Bad</td><td>40</td></tr></table></main></body></html>")
    reps = ingest_path(None, s, kb)
    assert sorted(r["status"] for r in reps) == ["new", "new", "new"]
    p = kb.by_source("norm/trinkwasser/hinweis.txt")
    assert (p["category"], p["section"], p["file_type"]) == ("norm", "trinkwasser", "txt")
    assert len(p["sha256_hash"]) == 64 and p["n_chunks"] >= 1
    hit = kb.search("Mindestfließdruck Waschtisch", 3)["hits"][0]
    assert hit["source_file"] == "norm/trinkwasser/hinweis.txt" and hit["chapter"] == "5.2 Mindestfließdruck"
    assert "1000 hPa" in hit["quote"]
    html = kb.search("Filterklasse Zuluft", 1, filters={"section": "lueftung"})["hits"][0]
    assert html["chapter"] == "Wohnraumlüftung > Filter" and "menu" not in html["quote"]
    assert kb.search("Filterklasse", 3, filters={"section": "heizung"})["hits"] == []


def test_dedupe_update_and_copy(env, tmp_path):
    s, kb = env
    a = _write(s, "norm/a.txt", "1 Anwendungsbereich\nInhalt A.\n")
    assert ingest_file(a, s, kb)["status"] == "new"
    assert ingest_file(a, s, kb)["status"] == "unchanged"
    b = _write(s, "norm/kopie.txt", "1 Anwendungsbereich\nInhalt A.\n")
    r = ingest_file(b, s, kb)
    assert r["status"] == "duplicate" and r["passport"]["source_file"] == "norm/a.txt"
    a.write_text("1 Anwendungsbereich\nInhalt B neu.\n", encoding="utf-8")
    assert ingest_file(a, s, kb)["status"] == "updated"
    assert kb.stats()["documents"] == 1
    assert kb.search("Inhalt neu", 5)["hits"][0]["quote"].startswith("Inhalt B")
    outside = tmp_path / "MLAR_Auszug.txt"
    outside.write_text("3.5 Abschottungen\nRohrleitungen durch Wände abschotten.\n", encoding="utf-8")
    r = ingest_file(outside, s, kb)
    assert r["status"] == "new" and r["source_file"] == "richtlinie/MLAR_Auszug.txt"
    assert (s.raw_dir / "richtlinie" / "MLAR_Auszug.txt").is_file()
    assert kb.by_source(r["source_file"])["section"] == "brandschutz"


def test_csv_to_sqlite_exact_values(env):
    s, kb = env
    _write(s, "katalog/bauphysik/u_werte.csv",
           "Bauteil;U-Wert [W/m²K];Dicke [mm]\nAußenwand;0,24;365\nFenster;1,10;\nDecke;0,3;1.200\n")
    r = ingest_file(s.raw_dir / "katalog/bauphysik/u_werte.csv", s, kb)
    name = r["passport"]["tables"][0]
    info = tables_db.list_tables(s.tables_db)[0]
    assert [c["name"] for c in info["columns"]] == ["bauteil", "u_wert_w_m2k", "dicke_mm"]
    assert [c["type"] for c in info["columns"]] == ["TEXT", "REAL", "INTEGER"]
    q = tables_db.query_table(s.tables_db, name, where=[{"column": "u_wert_w_m2k", "op": "<", "value": 0.5}],
                              order_by="u_wert_w_m2k")
    assert q["rows"] == [{"bauteil": "Außenwand", "u_wert_w_m2k": 0.24, "dicke_mm": 365},
                         {"bauteil": "Decke", "u_wert_w_m2k": 0.3, "dicke_mm": 1200}]
    with pytest.raises(tables_db.TableQueryError):
        tables_db.query_table(s.tables_db, name, where=[{"column": "x; DROP TABLE _tables", "value": 1}])
    with pytest.raises(tables_db.TableNotFound):
        tables_db.query_table(s.tables_db, "_tables")
    hit = kb.search("U-Wert Fenster", 1)["hits"][0]
    assert hit["table"] == name
    # replacing the file replaces the table
    (s.raw_dir / "katalog/bauphysik/u_werte.csv").write_text("Bauteil;U\nDach;0,2\n", encoding="utf-8")
    ingest_file(s.raw_dir / "katalog/bauphysik/u_werte.csv", s, kb)
    assert len(tables_db.list_tables(s.tables_db)) == 1


def test_xlsx_header_detection(env):
    openpyxl = pytest.importorskip("openpyxl")
    s, kb = env
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Kupfer"
    ws.append(["Rohrtabelle Kupfer EN 1057"])
    ws.append([])
    ws.append(["Größe", "da [mm]", "s [mm]", "di [mm]"])
    for r in [("12x1", 12, 1, 10), ("15x1", 15, 1, 13), ("22x1", 22, 1, 20)]:
        ws.append(list(r))
    p = s.raw_dir / "katalog" / "rohre.xlsx"
    p.parent.mkdir(parents=True)
    wb.save(p)
    r = ingest_file(p, s, kb)
    name = r["passport"]["tables"][0]
    q = tables_db.query_table(s.tables_db, name, where=[{"column": "groesse", "value": "22x1"}])
    assert q["rows"][0]["di_mm"] == 20


def test_docx(env):
    docx = pytest.importorskip("docx")
    s, kb = env
    d = docx.Document()
    d.add_heading("3 Leitungsanlagen", 1)
    d.add_heading("3.5 Abschottungen", 2)
    d.add_paragraph("Rohrleitungen durch feuerwiderstandsfähige Wände sind abzuschotten.")
    t = d.add_table(rows=2, cols=2)
    t.rows[0].cells[0].text, t.rows[0].cells[1].text = "Rohr", "Abstand"
    t.rows[1].cells[0].text, t.rows[1].cells[1].text = "Kupfer 22x1", "50 mm"
    p = s.raw_dir / "richtlinie" / "brandschutz" / "mlar.docx"
    p.parent.mkdir(parents=True)
    d.save(p)
    ingest_file(p, s, kb)
    hit = kb.search("Abschottung feuerwiderstandsfähige", 1)["hits"][0]
    assert hit["chapter"] == "3 Leitungsanlagen > 3.5 Abschottungen" and hit["section"] == "brandschutz"
    md = (s.parsed_dir / "richtlinie/brandschutz/mlar.docx.md").read_text(encoding="utf-8")
    assert "| Kupfer 22x1 | 50 mm |" in md


def test_pdf_text_and_running_header(env):
    pytest.importorskip("reportlab")
    if not any(__import__("importlib").util.find_spec(m) for m in ("pdfplumber", "pypdf", "pymupdf", "fitz")):
        pytest.skip("no PDF library")
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    s, kb = env
    p = s.raw_dir / "norm" / "trinkwasser" / "DIN_1988-300_Auszug.pdf"
    p.parent.mkdir(parents=True)
    c = canvas.Canvas(str(p), pagesize=A4)
    for k, lines in enumerate([["1 Anwendungsbereich", "Bemessung von Trinkwasserinstallationen."],
                               ["5.2 Mindestfließdruck", "Waschtisch: 1000 hPa nach Tabelle 2."],
                               ["6 Rohrrauheit", "Kupfer: 0,0015 mm."],
                               ["7 Zirkulation", "Nicht unter 55 °C."]], 1):
        c.drawString(50, 810, "DIN 1988-300:2012-05 Testdatei")
        for j, l in enumerate(lines):
            c.drawString(60, 760 - 18 * j, l)
        c.drawString(280, 30, f"Seite {k}")
        c.showPage()
    c.save()
    r = ingest_file(p, s, kb)
    assert r["passport"]["pages"] == 4
    hit = kb.search("Mindestfließdruck Waschtisch", 1)["hits"][0]
    assert hit["page"] == 2 and hit["chapter"] == "5.2 Mindestfließdruck"
    md = (s.parsed_dir / "norm/trinkwasser/DIN_1988-300_Auszug.pdf.md").read_text(encoding="utf-8")
    assert "Testdatei" not in md and "Seite 3" not in md       # running header/footer removed
    # the norm number still finds the document via its title
    assert kb.search("DIN 1988-300", 1)["hits"][0]["source_file"].endswith("DIN_1988-300_Auszug.pdf")


def test_pdf_scan_ocr(env):
    pytest.importorskip("reportlab")
    pytest.importorskip("pytesseract")
    if shutil.which("tesseract") is None:
        pytest.skip("tesseract not installed")
    from PIL import Image, ImageDraw, ImageFont
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    s, kb = env
    img = Image.new("RGB", (1240, 1754), "white")
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 44)
    except OSError:
        pytest.skip("no TrueType font for the test image")
    ImageDraw.Draw(img).text((120, 200), "Dichtheitsprüfung mit Wasser", fill="black", font=font)
    png = s.data_dir / "scan.png"
    img.save(png)
    p = s.raw_dir / "norm" / "scan.pdf"
    p.parent.mkdir(parents=True)
    c = canvas.Canvas(str(p), pagesize=A4)
    c.drawImage(str(png), 0, 0, width=A4[0], height=A4[1])
    c.showPage()
    c.save()
    r = ingest_file(p, s, kb)
    assert "tesseract" in r["passport"]["parser"]
    assert kb.search("Dichtheitsprüfung", 1)["hits"]


def test_ifc_step_reader(tmp_path, env):
    s, kb = env
    p = _write(s, "modell/haus.ifc", IFC)
    res = parse_ifc(p)
    pipe = next(o for o in res.properties["objects"] if o["ifc_class"] == "IfcPipeSegment")
    assert pipe["name"] == "Rohr Küche 22x1" and pipe["storey"] == "Erdgeschoss"
    assert pipe["psets"]["Pset_PipeSegmentTypeCommon"] == {"NominalDiameter": 0.022, "Material": "Kupfer; EN 1057"}
    assert pipe["psets"]["Qto_PipeSegmentBaseQuantities"]["Length"] == 3.25
    r = ingest_file(p, s, kb)
    out = json.loads((s.parsed_dir / "modell/haus.ifc.json").read_text(encoding="utf-8"))
    assert out["counts"]["IfcPipeSegment"] == 1 and r["passport"]["category"] == "modell"


def test_json_project(env):
    from coplaner.io import demo_project
    s, kb = env
    p = _write(s, "projekte/demo.json", json.dumps(demo_project().to_dict()))
    r = ingest_file(p, s, kb)
    assert r["passport"]["parser"] == "coplaner-project"
    out = json.loads((s.parsed_dir / "projekte/demo.json.json").read_text(encoding="utf-8"))
    assert out["counts"] == {"node": 7, "segment": 6}


class _FakeVectors:
    """In-memory stand-in for Chroma/Qdrant: tests the hybrid merge, not embeddings."""
    name, model = "fake", "fake"

    def __init__(self):
        self.items = {}

    def add(self, items):
        self.items.update({i: (t, m) for i, t, m in items})

    def delete(self, sha):
        self.items = {k: v for k, v in self.items.items() if v[1]["sha256_hash"] != sha}

    def query(self, text, k, filters):
        words = set(text.lower().split())
        scored = [(i, len(words & set(t.lower().split())) / (1 + len(words))) for i, (t, m) in self.items.items()
                  if all(m.get(f) == v for f, v in filters.items())]
        return sorted(scored, key=lambda x: -x[1])[:k]

    def count(self):
        return len(self.items)

    def reset(self):
        self.items = {}


def test_hybrid_search_with_vector_backend(env):
    s, kb = env
    kb._vec, kb._vec_checked = _FakeVectors(), True
    _write(s, "norm/heizung/a.txt", "4.1 Pumpe\nDie Umwälzpumpe wird nach Förderhöhe gewählt.\n")
    _write(s, "norm/lueftung/b.txt", "2.1 Filter\nzuluft filter ePM1\n")
    ingest_path(None, s, kb)
    assert kb.vector.count() == 2
    res = kb.search("Umwälzpumpe Förderhöhe", 2, mode="hybrid")
    assert res["mode_used"] == "hybrid" and res["backend"] == "fake"
    assert res["hits"][0]["matched_by"] == ["fulltext", "vector"]
    res = kb.search("zuluft filter", 2, mode="vector", filters={"section": "lueftung"})
    assert [h["source_file"] for h in res["hits"]] == ["norm/lueftung/b.txt"]
    n, w = kb.reindex_vectors()
    assert n == 2 and not w
    kb.remove(kb.by_source("norm/lueftung/b.txt")["sha256_hash"])
    assert kb.vector.count() == 1


def test_vector_mode_falls_back_to_fulltext(env):
    s, kb = env
    _write(s, "x/y/a.txt", "Text über Brandschutzklappen.\n")
    ingest_path(None, s, kb)
    res = kb.search("Brandschutzklappen", 1, mode="vector")
    assert res["mode_used"] == "fulltext" and res["hits"] and res["warnings"]
