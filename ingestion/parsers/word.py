"""Word .docx -> Markdown (python-docx; paragraphs and tables in document order)."""

from __future__ import annotations

import re
from pathlib import Path

from ..common import ParseResult, md_table, promote_numbered_headings, tidy_markdown

_HEADING_STYLE = re.compile(r"^(heading|überschrift|ueberschrift|titel|title)\s*(\d)?", re.I)


def _style_level(style_name: str):
    m = _HEADING_STYLE.match(style_name or "")
    if not m:
        return None
    if m.group(1).lower() in ("titel", "title"):
        return 1
    return min(int(m.group(2) or 1), 6)


def parse(path: Path, settings=None) -> ParseResult:
    try:
        import docx  # type: ignore  (python-docx)
        from docx.table import Table  # type: ignore
        from docx.text.paragraph import Paragraph  # type: ignore
    except ImportError:
        return ParseResult(parser="none", title=path.stem,
                           warnings=["python-docx not installed: .docx skipped"])

    doc = docx.Document(str(path))
    parts = []
    any_style_heading = False
    for child in doc.element.body.iterchildren():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            p = Paragraph(child, doc)
            text = p.text.strip()
            if not text:
                continue
            style = p.style.name if p.style is not None else ""
            lvl = _style_level(style)
            if lvl:
                any_style_heading = True
                parts.append("#" * lvl + " " + text)
            elif style.lower().startswith(("list", "liste", "aufzählung")):
                parts.append("- " + text)
            else:
                parts.append(text)
        elif tag == "tbl":
            t = Table(child, doc)
            rows = []
            for r in t.rows:
                cells, last = [], None
                for c in r.cells:          # merged cells repeat the same object
                    if c._tc is last:
                        continue
                    last = c._tc
                    cells.append(c.text.strip())
                rows.append(cells)
            parts.append(md_table(rows))
    md = "\n\n".join(x for x in parts if x)
    if not any_style_heading:              # documents typed without heading styles
        md = promote_numbered_headings(md)
    title = (doc.core_properties.title or "").strip()
    if not title:
        m = re.search(r"^#{1,6}\s+(.+)$", md, flags=re.M)
        title = m.group(1).strip() if m else path.stem
    return ParseResult(markdown=tidy_markdown(md), title=title, parser="python-docx")
