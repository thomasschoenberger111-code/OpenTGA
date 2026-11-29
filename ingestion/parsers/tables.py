"""Spreadsheets (.xlsx/.xlsm) and delimited text (.csv/.tsv) -> TableData.

The rows go unchanged into SQLite (see tables_db.py) so that calculations use
the exact numbers. A short Markdown preview is indexed for search, so a query
like "Rohrrauheit Edelstahl" finds the table and returns its SQLite name.
"""

from __future__ import annotations

import csv
import io
from pathlib import Path
from typing import Any, List

from ..common import ParseResult, TableData, md_table, read_text_file

PREVIEW_ROWS = 15
MAX_HEADER_SCAN = 10


def _is_text(v: Any) -> bool:
    if v is None:
        return False
    if isinstance(v, str):
        s = v.strip()
        if not s:
            return False
        try:
            float(s.replace(",", "."))
            return False
        except ValueError:
            return True
    return False


def _split_header(rows: List[List[Any]]):
    """Pick the header row: the first of the widest, mostly-text rows near the top."""
    rows = [r for r in rows if any(c not in (None, "") for c in r)]
    if not rows:
        return [], []
    best, best_score = 0, -1.0
    for i, r in enumerate(rows[:MAX_HEADER_SCAN]):
        filled = [c for c in r if c not in (None, "")]
        if not filled:
            continue
        text_share = sum(_is_text(c) for c in filled) / len(filled)
        score = len(filled) * (0.5 + text_share)
        if text_share >= 0.6 and score > best_score + 0.5:
            best, best_score = i, score
    header = [("" if c is None else str(c).strip()) for c in rows[best]]
    body = rows[best + 1:]
    width = max([len(header)] + [len(r) for r in body])
    # drop columns that are empty everywhere
    keep = [j for j in range(width)
            if (j < len(header) and header[j]) or any(j < len(r) and r[j] not in (None, "") for r in body)]
    header = [header[j] if j < len(header) else "" for j in keep]
    body = [[r[j] if j < len(r) else None for j in keep] for r in body]
    header = [h or f"spalte_{k + 1}" for k, h in enumerate(header)]
    return header, body


def _preview(t: TableData) -> str:
    rows = t.rows[:PREVIEW_ROWS]
    more = f"\n\n… {len(t.rows) - PREVIEW_ROWS} weitere Zeilen" if len(t.rows) > PREVIEW_ROWS else ""
    return md_table(rows, header=t.header) + more


def describe(t: TableData, table_name: str = "") -> str:
    """Markdown block for one table: header, size, SQLite name, first rows."""
    where = f"SQLite-Tabelle: `{table_name}`\n" if table_name else ""
    return (f"## Tabelle: {t.sheet}\n\n{where}Spalten: {', '.join(t.header)}\n"
            f"Zeilen: {len(t.rows)}\n\n{_preview(t)}")


def document(title: str, tables: List[TableData], names: List[str]) -> str:
    return f"# {title}\n\n" + "\n\n".join(describe(t, n) for t, n in zip(tables, names)) + "\n"


def _result(path: Path, tables: List[TableData], parser: str, warnings) -> ParseResult:
    md = document(path.stem, tables, [""] * len(tables))
    return ParseResult(markdown=md, title=path.stem, parser=parser, tables=tables, warnings=warnings)


def parse_xlsx(path: Path, settings=None) -> ParseResult:
    try:
        import openpyxl  # type: ignore
    except ImportError:
        return ParseResult(parser="none", title=path.stem, warnings=["openpyxl not installed: skipped"])
    wb = openpyxl.load_workbook(str(path), read_only=True, data_only=True)
    tables, warnings = [], []
    for ws in wb.worksheets:
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        header, body = _split_header(rows)
        if not header or not body:
            continue
        tables.append(TableData(sheet=ws.title, header=header, rows=body))
    wb.close()
    if not tables:
        warnings.append("no table with header and data rows found")
    return _result(path, tables, "openpyxl", warnings)


def parse_csv(path: Path, settings=None) -> ParseResult:
    text = read_text_file(path)
    sample = text[:20000]
    if path.suffix.lower() == ".tsv":
        delim = "\t"
    else:
        try:
            delim = csv.Sniffer().sniff(sample, delimiters=";,\t|").delimiter
        except csv.Error:
            delim = ";" if sample.count(";") > sample.count(",") else ","
    rows = [r for r in csv.reader(io.StringIO(text), delimiter=delim)]
    header, body = _split_header(rows)
    tables = [TableData(sheet=path.stem, header=header, rows=body)] if header and body else []
    warnings = [] if tables else ["no header/data rows found"]
    return _result(path, tables, f"csv({'tab' if delim == chr(9) else delim})", warnings)
