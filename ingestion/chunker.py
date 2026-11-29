"""Split Markdown into search chunks that keep their chapter and page.

* A chunk never crosses a heading: every chunk belongs to exactly one chapter
  ("5 Bemessung > 5.2 Rohrweiten"), which is returned with search hits.
* Tables stay whole when they fit; long tables are split by rows and the
  header row is repeated in every part.
* Page markers (<!-- page: N -->) written by the PDF parser give the page.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import List, Optional

from .common import PAGE_RE

MAX_CHARS = 1400
MIN_CHARS = 200
OVERLAP_CHARS = 180

_NUM_RE = re.compile(r"^(\d{1,2}(?:\.\d{1,2})*)\.?\s")


def _num(title: str) -> str:
    m = _NUM_RE.match(title)
    return m.group(1) if m else ""


_HEAD_RE = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")


@dataclass
class Chunk:
    index: int
    text: str
    chapter: str
    page: Optional[int]
    table: Optional[str] = None


def _blocks(md: str):
    """Yield ('heading', level, text) | ('page', n) | ('para', text) | ('table', text)."""
    lines = md.splitlines()
    i, n = 0, len(lines)
    buf: List[str] = []

    def flush():
        if buf:
            t = "\n".join(buf).strip()
            buf.clear()
            if t:
                return ("para", t)
        return None

    while i < n:
        line = lines[i]
        s = line.strip()
        pm = PAGE_RE.match(s)
        hm = _HEAD_RE.match(s) if not pm else None
        if pm:
            b = flush()
            if b:
                yield b
            yield ("page", int(pm.group(1)))
        elif hm:
            b = flush()
            if b:
                yield b
            yield ("heading", len(hm.group(1)), hm.group(2).strip())
        elif s.startswith("|"):
            b = flush()
            if b:
                yield b
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append(lines[i].strip())
                i += 1
            yield ("table", "\n".join(rows))
            continue
        elif not s:
            b = flush()
            if b:
                yield b
        else:
            buf.append(line.rstrip())
        i += 1
    b = flush()
    if b:
        yield b


def _split_long(text: str, limit: int) -> List[str]:
    """Split an over-long paragraph at line ends, then sentence ends, then words."""
    if len(text) <= limit:
        return [text]
    units = text.splitlines()
    if len(units) <= 1:
        units = re.split(r"(?<=[.!?;:])\s+", text)
    if len(units) <= 1:
        units = text.split(" ")
        sep = " "
    else:
        sep = "\n" if "\n" in text else " "
    out, cur = [], ""
    for u in units:
        if len(u) > limit:
            if cur:
                out.append(cur)
                cur = ""
            out += [u[k:k + limit] for k in range(0, len(u), limit)]
            continue
        if cur and len(cur) + len(sep) + len(u) > limit:
            out.append(cur)
            cur = u
        else:
            cur = f"{cur}{sep}{u}" if cur else u
    if cur:
        out.append(cur)
    return out


def _split_table(text: str, limit: int) -> List[str]:
    if len(text) <= limit:
        return [text]
    rows = text.splitlines()
    head = rows[:2] if len(rows) > 1 and re.match(r"^\|[\s:\-|]+\|$", rows[1]) else rows[:1]
    body = rows[len(head):]
    out, cur = [], list(head)
    for r in body:
        if len("\n".join(cur + [r])) > limit and len(cur) > len(head):
            out.append("\n".join(cur))
            cur = list(head)
        cur.append(r)
    if len(cur) > len(head):
        out.append("\n".join(cur))
    return out


def _tail(text: str, n: int) -> str:
    if len(text) <= n:
        return text
    t = text[-n:]
    sp = t.find(" ")
    return t[sp + 1:] if 0 <= sp < 40 else t


def chunk_markdown(md: str, max_chars: int = MAX_CHARS, overlap: int = OVERLAP_CHARS) -> List[Chunk]:
    chunks: List[Chunk] = []
    stack: List[tuple] = []          # (level, title)
    page: Optional[int] = None
    cur: List[str] = []
    cur_page: Optional[int] = None
    prev_tail = ""

    def chapter() -> str:
        return " > ".join(t for _, t in stack)

    def emit(force_new_chapter: bool = False):
        nonlocal cur, cur_page, prev_tail
        text = "\n\n".join(cur).strip()
        if text:
            chunks.append(Chunk(len(chunks), text, chapter(), cur_page))
            prev_tail = "" if force_new_chapter else _tail(text, overlap)
        elif force_new_chapter:
            prev_tail = ""
        cur, cur_page = [], None

    for b in _blocks(md):
        kind = b[0]
        if kind == "page":
            page = b[1]
            continue
        if kind == "heading":
            emit(force_new_chapter=True)
            lvl, title = b[1], b[2]
            while stack and stack[-1][0] >= lvl:
                stack.pop()
            num = _num(title)
            if num:   # "5.2 …" never sits below "1 …", even if "5 …" was not detected
                while stack and _num(stack[-1][1]) and not num.startswith(_num(stack[-1][1]) + "."):
                    stack.pop()
            stack.append((lvl, title))
            continue
        text = b[1]
        pieces = _split_table(text, max_chars) if kind == "table" else _split_long(text, max_chars)
        for piece in pieces:
            size = sum(len(c) + 2 for c in cur)
            if cur and size + len(piece) > max_chars:
                emit()
                if prev_tail and kind != "table" and not piece.startswith("|"):
                    cur = ["… " + prev_tail]
            if not cur or (len(cur) == 1 and cur[0].startswith("… ")):
                cur_page = page
            cur.append(piece)
    emit(force_new_chapter=True)

    # merge very small chunks into the previous one of the same chapter
    merged: List[Chunk] = []
    for c in chunks:
        if (merged and len(c.text) < MIN_CHARS and merged[-1].chapter == c.chapter
                and len(merged[-1].text) + len(c.text) + 2 <= max_chars):
            merged[-1].text += "\n\n" + c.text
        else:
            merged.append(c)
    for i, c in enumerate(merged):
        c.index = i
    return merged
