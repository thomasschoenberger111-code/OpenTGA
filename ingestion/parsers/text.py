"""Markdown and plain text."""

from __future__ import annotations

import re
from pathlib import Path

from ..common import ParseResult, promote_numbered_headings, read_text_file, tidy_markdown


def _first_heading(md: str) -> str:
    m = re.search(r"^#{1,6}\s+(.+)$", md, flags=re.M)
    return m.group(1).strip() if m else ""


def parse_markdown(path: Path, settings=None) -> ParseResult:
    md = read_text_file(path)
    md = re.sub(r"^---\n.*?\n---\n", "", md, count=1, flags=re.S)  # YAML front matter
    md = tidy_markdown(md)
    return ParseResult(markdown=md, title=_first_heading(md) or path.stem, parser="markdown")


def parse_text(path: Path, settings=None) -> ParseResult:
    txt = read_text_file(path)
    md = tidy_markdown(promote_numbered_headings(txt))
    first = next((ln.strip() for ln in txt.splitlines() if ln.strip()), "")
    return ParseResult(markdown=md, title=_first_heading(md) or first[:120] or path.stem, parser="text")
