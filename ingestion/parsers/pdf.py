"""PDF -> Markdown with page markers.

Engine order (COPLANER_PDF_ENGINE):
  auto       pymupdf4llm / pymupdf  ->  pdfplumber  ->  pypdf
  docling    docling (layout model, own OCR; heavy)  ->  auto chain
  pymupdf | pdfplumber | pypdf   start with that engine

Pages without a text layer (scans) are rendered and read with Tesseract OCR
(pytesseract), language from COPLANER_OCR_LANG (default deu+eng).
Repeated page headers/footers are removed, numbered headings
("5.2.1 Bemessung …", "§ 5 …", "Anhang A …") become Markdown headings.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

from ..common import PAGE_MARK, ParseResult, md_table, promote_numbered_headings, tidy_markdown

MIN_TEXT_CHARS = 25        # fewer visible characters -> treat page as scanned
OCR_DPI = 300


# ------------------------------------------------------------------ engines
def _overlaps(b, t) -> bool:
    return not (b[2] <= t[0] or b[0] >= t[2] or b[3] <= t[1] or b[1] >= t[3])


def _engine_pymupdf4llm(path: Path) -> List[str]:
    import pymupdf4llm  # type: ignore

    pages = pymupdf4llm.to_markdown(str(path), page_chunks=True, show_progress=False)
    return [p.get("text", "") for p in pages]


def _open_pymupdf(path: Path):
    try:
        import pymupdf  # type: ignore
    except ImportError:
        import fitz as pymupdf  # type: ignore
    return pymupdf.open(str(path))


def _engine_pymupdf(path: Path) -> List[str]:
    doc = _open_pymupdf(path)
    out = []
    for page in doc:
        items: List[Tuple[float, str]] = []
        tboxes = []
        try:
            for tab in page.find_tables().tables:
                tboxes.append(tuple(tab.bbox))
                items.append((tab.bbox[1], md_table(tab.extract())))
        except Exception:
            pass
        for b in page.get_text("blocks", sort=True):
            if b[6] != 0:      # image block
                continue
            if any(_overlaps(b[:4], t) for t in tboxes):
                continue
            items.append((b[1], b[4].strip()))
        items.sort(key=lambda it: it[0])
        out.append("\n\n".join(t for _, t in items if t))
    doc.close()
    return out


def _engine_pdfplumber(path: Path) -> List[str]:
    import pdfplumber  # type: ignore

    out = []
    with pdfplumber.open(str(path)) as pdf:
        for page in pdf.pages:
            try:
                tables = sorted(page.find_tables(), key=lambda t: t.bbox[1])
            except Exception:
                tables = []
            parts, y = [], page.bbox[1]
            for t in tables:
                x0, top, x1, bottom = t.bbox
                if top > y + 1:
                    parts.append(page.crop((page.bbox[0], y, page.bbox[2], top)).extract_text() or "")
                parts.append(md_table(t.extract()))
                y = max(y, bottom)
            if y < page.bbox[3] - 1:
                region = page if not tables else page.crop((page.bbox[0], y, page.bbox[2], page.bbox[3]))
                parts.append(region.extract_text() or "")
            out.append("\n\n".join(p.strip() for p in parts if p and p.strip()))
    return out


def _engine_pypdf(path: Path) -> List[str]:
    from pypdf import PdfReader  # type: ignore

    return [(p.extract_text() or "") for p in PdfReader(str(path)).pages]


ENGINES: Dict[str, Callable[[Path], List[str]]] = {
    "pymupdf4llm": _engine_pymupdf4llm,
    "pymupdf": _engine_pymupdf,
    "pdfplumber": _engine_pdfplumber,
    "pypdf": _engine_pypdf,
}
CHAINS = {
    "auto": ["pymupdf4llm", "pymupdf", "pdfplumber", "pypdf"],
    "pymupdf": ["pymupdf4llm", "pymupdf", "pdfplumber", "pypdf"],
    "pdfplumber": ["pdfplumber", "pypdf"],
    "pypdf": ["pypdf"],
}


def _docling(path: Path) -> Tuple[str, int]:
    from docling.document_converter import DocumentConverter  # type: ignore

    res = DocumentConverter().convert(str(path))
    doc = res.document
    try:
        n = len(doc.pages)
    except Exception:
        n = None
    return doc.export_to_markdown(), n


# ---------------------------------------------------------------------- OCR
def _render_page(path: Path, index: int, dpi: int = OCR_DPI):
    """PIL image of one page (pymupdf -> pypdfium2 -> pdftoppm)."""
    try:
        from PIL import Image  # type: ignore
    except ImportError:
        return None
    try:
        doc = _open_pymupdf(path)
        pix = doc[index].get_pixmap(dpi=dpi)
        img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        doc.close()
        return img
    except Exception:
        pass
    try:
        import pypdfium2 as pdfium  # type: ignore

        pdf = pdfium.PdfDocument(str(path))
        img = pdf[index].render(scale=dpi / 72.0).to_pil()
        pdf.close()
        return img
    except Exception:
        pass
    exe = shutil.which("pdftoppm")
    if exe:
        with tempfile.TemporaryDirectory() as td:
            base = Path(td) / "p"
            subprocess.run([exe, "-r", str(dpi), "-f", str(index + 1), "-l", str(index + 1),
                            "-png", str(path), str(base)], check=False, capture_output=True)
            files = sorted(Path(td).glob("p*.png"))
            if files:
                img = Image.open(files[0])
                img.load()
                return img
    return None


class _OCR:
    def __init__(self, lang: str):
        self.ok = False
        self.lang = lang
        self.reason = ""
        try:
            import pytesseract  # type: ignore

            self.pt = pytesseract
            have = set(pytesseract.get_languages(config=""))
            want = [l for l in lang.split("+") if l]
            use = [l for l in want if l in have]
            if not use:
                use = ["eng"] if "eng" in have else []
            if not use:
                self.reason = "no Tesseract language data installed"
                return
            self.lang = "+".join(use)
            self.ok = True
        except ImportError:
            self.reason = "pytesseract not installed"
        except Exception as e:  # tesseract binary missing
            self.reason = f"tesseract not available ({e.__class__.__name__})"

    def page(self, path: Path, index: int) -> str:
        img = _render_page(path, index)
        if img is None:
            return ""
        return self.pt.image_to_string(img, lang=self.lang)


# ---------------------------------------------------------- post-processing
def _norm_line(s: str) -> str:
    return re.sub(r"\d+", "#", s.strip().lower())


def _strip_running_lines(pages: List[str]) -> List[str]:
    """Remove page headers/footers that repeat on most pages."""
    if len(pages) < 4:
        return pages
    edge = Counter()
    for p in pages:
        lines = [l for l in p.splitlines() if l.strip()]
        for l in set(_norm_line(x) for x in lines[:3] + lines[-3:]):
            if len(l) < 120:
                edge[l] += 1
    limit = 0.6 * len(pages)
    rep = {l for l, n in edge.items() if n >= limit}
    if not rep:
        return pages
    out = []
    for p in pages:
        lines = p.splitlines()
        nz = [i for i, l in enumerate(lines) if l.strip()]
        edge_idx = set(nz[:3] + nz[-3:])
        out.append("\n".join(l for i, l in enumerate(lines)
                             if not (i in edge_idx and _norm_line(l) in rep)))
    return out


def _clean_page(text: str) -> str:
    text = re.sub(r"([a-zäöüß])-\n([a-zäöüß])", r"\1\2", text)   # hyphenation
    return promote_numbered_headings(text)


def _visible(text: str) -> int:
    return len(re.sub(r"\s+", "", text))


# --------------------------------------------------------------------- main
def parse(path: Path, settings=None) -> ParseResult:
    engine = (getattr(settings, "pdf_engine", "auto") or "auto").lower()
    lang = getattr(settings, "ocr_lang", "deu+eng") or "deu+eng"
    warnings: List[str] = []

    if engine == "docling":
        try:
            md, n = _docling(path)
            return ParseResult(markdown=tidy_markdown(md), title=_title(md, path), parser="docling",
                               pages=n, warnings=warnings)
        except ImportError:
            warnings.append("docling not installed: using the standard chain")
        except Exception as e:
            warnings.append(f"docling failed ({e.__class__.__name__}): using the standard chain")
        engine = "auto"

    pages: Optional[List[str]] = None
    used = ""
    for name in CHAINS.get(engine, CHAINS["auto"]):
        try:
            pages = ENGINES[name](path)
            used = name
            break
        except ImportError:
            continue
        except Exception as e:
            warnings.append(f"{name} failed ({e.__class__.__name__}: {e})")
    if pages is None:
        warnings.append("no PDF library available (install pymupdf or pdfplumber)")
        return ParseResult(parser="none", title=path.stem, warnings=warnings)

    scanned = [i for i, t in enumerate(pages) if _visible(t) < MIN_TEXT_CHARS]
    ocr_pages: List[int] = []
    if scanned:
        ocr = _OCR(lang)
        if not ocr.ok:
            warnings.append(f"{len(scanned)} page(s) without text layer, OCR skipped: {ocr.reason}")
        else:
            for k, i in enumerate(scanned, 1):
                if len(scanned) > 10 and k % 10 == 0:
                    print(f"  OCR {path.name}: {k}/{len(scanned)} pages", file=sys.stderr)
                try:
                    txt = ocr.page(path, i)
                except Exception as e:
                    warnings.append(f"OCR failed on page {i + 1} ({e.__class__.__name__})")
                    continue
                if _visible(txt) >= 3:
                    pages[i] = txt
                    ocr_pages.append(i + 1)
            if ocr_pages:
                warnings.append(f"OCR ({ocr.lang}) used on {len(ocr_pages)} page(s): "
                                + _ranges(ocr_pages) + " - check quotes against the original")

    pages = _strip_running_lines(pages)
    md = "\n\n".join(PAGE_MARK.format(i + 1) + "\n\n" + _clean_page(t) for i, t in enumerate(pages))
    parser = used + ("+tesseract" if ocr_pages else "")
    return ParseResult(markdown=tidy_markdown(md), title=_title(md, path, path_meta=_meta_title(path)),
                       parser=parser, pages=len(pages), warnings=warnings)


def _ranges(nums: List[int]) -> str:
    out, start, prev = [], None, None
    for n in nums:
        if start is None:
            start = prev = n
        elif n == prev + 1:
            prev = n
        else:
            out.append(f"{start}-{prev}" if prev != start else str(start))
            start = prev = n
    if start is not None:
        out.append(f"{start}-{prev}" if prev != start else str(start))
    return ", ".join(out)


def _meta_title(path: Path) -> str:
    try:
        from pypdf import PdfReader  # type: ignore

        meta = PdfReader(str(path)).metadata
        t = (meta.title or "").strip() if meta else ""
        return t if len(t) > 3 else ""
    except Exception:
        return ""


def _title(md: str, path: Path, path_meta: str = "") -> str:
    if path_meta:
        return path_meta
    m = re.search(r"^#{1,6}\s+(.+)$", md, flags=re.M)
    if m:
        return m.group(1).strip()[:200]
    for line in md.splitlines():
        s = line.strip()
        if s and not s.startswith("<!--") and len(s) > 3:
            return s[:200]
    return path.stem
