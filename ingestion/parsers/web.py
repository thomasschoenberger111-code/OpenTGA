"""HTML files and saved web pages -> Markdown (BeautifulSoup + markdownify)."""

from __future__ import annotations

import re
from pathlib import Path

from ..common import ParseResult, md_table, read_text_file, tidy_markdown

DROP_TAGS = ("script", "style", "noscript", "nav", "footer", "header", "aside", "form",
             "iframe", "svg", "button", "template")


def html_to_markdown(html: str):
    """Return (markdown, title, parser_name, warnings)."""
    warnings = []
    try:
        from bs4 import BeautifulSoup  # type: ignore
    except ImportError:
        text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
        text = re.sub(r"<[^>]+>", " ", text)
        return tidy_markdown(re.sub(r"[ \t]+", " ", text)), "", "regex", ["beautifulsoup4 missing: crude text"]

    try:
        soup = BeautifulSoup(html, "lxml")
    except Exception:
        soup = BeautifulSoup(html, "html.parser")
    title = ""
    if soup.title and soup.title.get_text(strip=True):
        title = soup.title.get_text(strip=True)
    for t in soup(DROP_TAGS):
        t.decompose()
    main = soup.find("main") or soup.find("article") or soup.body or soup
    h1 = main.find("h1") if hasattr(main, "find") else None
    if h1 and h1.get_text(strip=True):
        title = h1.get_text(strip=True)

    try:
        from markdownify import markdownify  # type: ignore

        md = markdownify(str(main), heading_style="ATX", bullets="-", strip=["img", "a"])
        parser = "markdownify"
    except ImportError:
        warnings.append("markdownify missing: headings/lists/tables converted by a simple fallback")
        parser = "bs4"
        parts = []
        for el in main.find_all(["h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "table", "pre"]):
            if el.find_parent("table") is not None and el.name != "table":
                continue
            if el.name == "table":
                rows = [[c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])]
                        for tr in el.find_all("tr")]
                parts.append(md_table(rows))
            elif el.name.startswith("h"):
                parts.append("#" * int(el.name[1]) + " " + el.get_text(" ", strip=True))
            elif el.name == "li":
                parts.append("- " + el.get_text(" ", strip=True))
            else:
                parts.append(el.get_text(" ", strip=True))
        md = "\n\n".join(p for p in parts if p)
    return tidy_markdown(md), title, parser, warnings


def parse(path: Path, settings=None) -> ParseResult:
    md, title, parser, warnings = html_to_markdown(read_text_file(path))
    return ParseResult(markdown=md, title=title or path.stem, parser=parser, warnings=warnings)
