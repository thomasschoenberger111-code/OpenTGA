"""Shared types and small helpers for the ingestion pipeline."""

from __future__ import annotations

import hashlib
import re
import unicodedata
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

PAGE_MARK = "<!-- page: {} -->"
PAGE_RE = re.compile(r"^<!-- page: (\d+) -->$")


@dataclass
class TableData:
    """A rectangular table as read from a file (first row = header)."""

    sheet: str
    header: List[str]
    rows: List[List[Any]]


@dataclass
class ParseResult:
    markdown: str = ""
    title: str = ""
    parser: str = ""
    pages: Optional[int] = None
    tables: List[TableData] = field(default_factory=list)       # -> SQLite (xlsx/csv)
    properties: Optional[Dict[str, Any]] = None                 # -> JSON (ifc/json)
    warnings: List[str] = field(default_factory=list)


@dataclass
class Passport:
    """Metadata record kept for every ingested file."""

    source_file: str          # path relative to data/quellen/raw (posix)
    file_type: str            # extension without dot: pdf, docx, xlsx, ifc ...
    category: str             # e.g. norm, richtlinie, katalog, modell
    section: str              # e.g. trinkwasser, heizung, brandschutz
    sha256_hash: str
    title: str = ""
    size_bytes: int = 0
    parser: str = ""
    pages: Optional[int] = None
    n_chunks: int = 0
    tables: List[str] = field(default_factory=list)
    outputs: List[str] = field(default_factory=list)
    ingested_at: str = ""
    warnings: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def sha256_file(path: Path, bufsize: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while True:
            b = fh.read(bufsize)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


_UML = str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "Ä": "Ae", "Ö": "Oe", "Ü": "Ue", "ß": "ss"})


def slug(text: str, maxlen: int = 40) -> str:
    """ASCII identifier: lowercase, [a-z0-9_]."""
    t = unicodedata.normalize("NFKD", str(text).translate(_UML))
    t = t.encode("ascii", "ignore").decode("ascii").lower()
    t = re.sub(r"[^a-z0-9]+", "_", t).strip("_")
    return t[:maxlen].strip("_")


def read_text_file(path: Path) -> str:
    data = path.read_bytes()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def md_cell(v: Any) -> str:
    if v is None:
        return ""
    if isinstance(v, float):
        s = f"{v:.6g}"
    else:
        s = str(v)
    return s.replace("|", "\\|").replace("\r", " ").replace("\n", " ").strip()


def md_table(rows: List[List[Any]], header: Optional[List[Any]] = None) -> str:
    """Rows (and optional header) -> GitHub Markdown table."""
    rows = [list(r) for r in rows if r is not None and any(c not in (None, "") for c in r)]
    if header is None:
        if not rows:
            return ""
        header, rows = rows[0], rows[1:]
    width = max([len(header)] + [len(r) for r in rows]) if (header or rows) else 0
    if width == 0:
        return ""

    def pad(r):
        return [md_cell(c) for c in r] + [""] * (width - len(r))

    out = ["| " + " | ".join(pad(header)) + " |", "|" + "---|" * width]
    out += ["| " + " | ".join(pad(r)) + " |" for r in rows]
    return "\n".join(out)


# Numbered headings as printed in DIN / VDI / MLAR documents:
#   "5.2.1 Bemessung der Leitungen", "§ 5 Brandschutz", "Anhang A (normativ) ..."
NUM_HEADING_RE = re.compile(
    r"^(?P<num>(?:\d{1,2}(?:\.\d{1,2}){0,4})|(?:§\s?\d{1,3}[a-z]?)|(?:Anhang|Annex|Anlage)\s+[A-Z0-9]{1,3})"
    r"\.?\s+(?P<title>[A-ZÄÖÜ(][^\n]{2,90})$"
)


def heading_level(line: str) -> Optional[int]:
    """Level of a numbered heading line, or None if it is ordinary text."""
    s = line.strip()
    if len(s) > 110 or s.endswith((".", ",", ";", ":")) and not s.endswith("..."):
        return None
    m = NUM_HEADING_RE.match(s)
    if not m:
        return None
    title = m.group("title")
    if len(title.split()) > 14 or sum(ch.isalpha() for ch in title) < 3:
        return None
    if re.search(r"\s{3,}|\|", title):          # table rows, columns of numbers
        return None
    num = m.group("num")
    if num[0].isdigit():
        return min(num.count(".") + 1, 6)
    return 1


def promote_numbered_headings(text: str) -> str:
    """Turn numbered heading lines of plain text into Markdown headings."""
    out = []
    for line in text.splitlines():
        lvl = heading_level(line) if not line.lstrip().startswith(("#", "|", "<!--")) else None
        out.append(("#" * lvl + " " + line.strip()) if lvl else line)
    return "\n".join(out)


def tidy_markdown(md: str) -> str:
    md = md.replace("\r\n", "\n").replace("\r", "\n").replace("\u00ad", "")
    md = re.sub(r"[ \t]+\n", "\n", md)
    md = re.sub(r"\n{3,}", "\n\n", md)
    return md.strip() + "\n"


_L = r"(?<![a-zäöüß])"      # word start/end where "_" and digits count as separators
_R = r"(?![a-zäöüß])"

CATEGORY_RULES = [
    ("richtlinie", _L + r"(mlar|mlüar|mlueaR|mbo|lbo|msysbör|msysboer|richtlinie|verordnung|geg|enev)" + _R),
    ("norm", _L + r"(din|vde|vdi|dvgw|trgi|trwi|önorm|oenorm|sia|en|iso)" + r"(?![a-zäöüß])[\s_-]?\d"
             + "|" + _L + r"(din|vde|vdi|dvgw|trgi|trwi)" + _R),
    ("katalog", r"(katalog|catalog|datenblatt|datasheet|preisliste|price|produkt)"),
]
SECTION_RULES = [
    ("brandschutz", r"(brand|mlar|" + _L + r"lar" + _R + r"|feuer|rauch|lüar|lueaR|msysb|rettung)"),
    ("trinkwasser", r"(trinkwasser|1988|1717|" + _L + r"806" + r"|pwc|pwh|legionell)"),
    ("abwasser", r"(abwasser|entwässer|entwaesser|12056|1986|kanal|fettabscheid|hebeanlage)"),
    ("heizung", r"(heiz|12831|12828|wärmepump|waermepump|kessel|hydraul|radiator)"),
    ("lueftung", r"(lüft|lueft|1946|16798|kwl|ventilat)"),
    ("elektro", r"(elektr|18015|" + _L + r"vde" + _R + r"|kabel|leitungsanlage)"),
    ("gas", _L + r"(gas|trgi|g\s?600)"),
]


def guess_category(name: str, ext: str) -> str:
    n = name.lower()
    if ext in ("ifc",):
        return "modell"
    for cat, rx in CATEGORY_RULES:
        if re.search(rx, n, flags=re.I):
            return cat
    return "allgemein"


def guess_section(name: str) -> str:
    n = name.lower()
    for sec, rx in SECTION_RULES:
        if re.search(rx, n, flags=re.I):
            return sec
    return "allgemein"
