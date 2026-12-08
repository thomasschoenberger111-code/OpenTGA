"""Exact tables in SQLite (data/coplaner_tables.db).

Every sheet / CSV becomes one table `t_<file>_<sheet>_<hash6>` with sanitized
column names; the original header text and the column type are kept in
`_columns`, the origin in `_tables`. Values are stored as numbers where every
filled cell of a column is numeric (German decimal comma understood), so a
lookup returns exactly what the source says.

Queries go through `query_table()` only: identifiers are checked against the
registry and all values are bound parameters - no SQL from the client.
"""

from __future__ import annotations

import datetime as _dt
import re
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .common import TableData, slug

_NUM_DE = re.compile(r"^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$")    # 1.234,5
_NUM_COMMA = re.compile(r"^[-+]?\d+,\d+$")                  # 1,5
_DEC_COMMA = re.compile(r"^[-+]?[\d.]*\d,\d+$")
_NUM = re.compile(r"^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$")

REGISTRY = """
CREATE TABLE IF NOT EXISTS _tables(
  table_name TEXT PRIMARY KEY, source_file TEXT NOT NULL, sheet TEXT NOT NULL,
  sha256_hash TEXT NOT NULL, n_rows INTEGER NOT NULL, imported_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS _columns(
  table_name TEXT NOT NULL, position INTEGER NOT NULL, name TEXT NOT NULL,
  original TEXT NOT NULL, type TEXT NOT NULL, PRIMARY KEY(table_name, position));
CREATE INDEX IF NOT EXISTS _tables_hash ON _tables(sha256_hash);
"""


def _german(values: Sequence[Any]) -> bool:
    """A column is in German number format when one of its cells uses a decimal comma."""
    return any(isinstance(v, str) and _DEC_COMMA.match(v.strip().replace(" ", "")) for v in values)


def _to_number(v: Any, german: bool = False) -> Tuple[bool, Any]:
    if v is None:
        return True, None
    if isinstance(v, bool):
        return True, int(v)
    if isinstance(v, (int, float)):
        return True, v
    if isinstance(v, (_dt.date, _dt.datetime, _dt.time)):
        return False, v.isoformat()
    s = str(v).strip().replace(" ", "").replace(" ", "")
    if s == "":
        return True, None
    if german and (_NUM_DE.match(s) or _NUM_COMMA.match(s) or re.fullmatch(r"[-+]?\d{1,3}(\.\d{3})+", s)):
        s = s.replace(".", "").replace(",", ".")
    if _NUM.match(s):
        f = float(s)
        return True, int(f) if re.fullmatch(r"[-+]?\d+", s) else f
    return False, v


def _text(v: Any) -> Optional[str]:
    if v is None:
        return None
    if isinstance(v, (_dt.date, _dt.datetime, _dt.time)):
        return v.isoformat()
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    s = str(v).strip()
    return s if s else None


def _q(ident: str) -> str:
    return '"' + ident.replace('"', '""') + '"'


def connect(path: Path, readonly: bool = False) -> sqlite3.Connection:
    if readonly:
        if not Path(path).is_file():
            raise FileNotFoundError(str(path))
        con = sqlite3.connect(f"file:{Path(path).as_posix()}?mode=ro", uri=True)
    else:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(str(path))
        con.executescript(REGISTRY)
    con.row_factory = sqlite3.Row
    return con


def column_names(header: Sequence[str]) -> List[str]:
    names, seen = [], set()
    for k, h in enumerate(header):
        n = slug(h, 50) or f"spalte_{k + 1}"
        if n[0].isdigit():
            n = "c_" + n
        base, j = n, 2
        while n in seen or n in ("rowid", "_row"):
            n = f"{base}_{j}"
            j += 1
        seen.add(n)
        names.append(n)
    return names


def import_tables(db_path: Path, source_file: str, sha256_hash: str, tables: List[TableData]) -> List[str]:
    con = connect(db_path)
    created = []
    stem = slug(Path(source_file).stem, 24) or "datei"
    try:
        with con:
            for t in tables:
                name = f"t_{stem}_{slug(t.sheet, 20) or 'tab'}_{sha256_hash[:6]}"
                base, j = name, 2
                while con.execute("SELECT 1 FROM _tables WHERE table_name=?", (name,)).fetchone():
                    name = f"{base}_{j}"
                    j += 1
                cols = column_names(t.header)
                width = len(cols)
                rows = [list(r[:width]) + [None] * (width - len(r)) for r in t.rows]
                types = []
                # German number format if any cell of the table uses a decimal comma:
                # then "1.200" is 1200 (thousands separator), otherwise 1.2
                de = _german([v for r in rows for v in r])
                for c in range(width):
                    vals = [r[c] for r in rows]
                    conv = [_to_number(v, de) for v in vals]
                    if all(ok for ok, _ in conv) and any(x is not None for _, x in conv):
                        is_int = all(x is None or isinstance(x, int) for _, x in conv)
                        types.append("INTEGER" if is_int else "REAL")
                        for r, (_, x) in zip(rows, conv):
                            r[c] = x
                    else:
                        types.append("TEXT")
                        for r in rows:
                            r[c] = _text(r[c])
                ddl = ", ".join(f"{_q(n)} {ty}" for n, ty in zip(cols, types))
                con.execute(f"CREATE TABLE {_q(name)} (_row INTEGER PRIMARY KEY, {ddl})")
                ph = ", ".join("?" * (width + 1))
                con.executemany(f"INSERT INTO {_q(name)} VALUES ({ph})",
                                [[i + 1] + r for i, r in enumerate(rows)])
                con.execute("INSERT INTO _tables VALUES (?,?,?,?,?,?)",
                            (name, source_file, t.sheet, sha256_hash, len(rows),
                             _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds")))
                con.executemany("INSERT INTO _columns VALUES (?,?,?,?,?)",
                                [(name, k, n, str(o), ty) for k, (n, o, ty)
                                 in enumerate(zip(cols, t.header, types))])
                created.append(name)
    finally:
        con.close()
    return created


def drop_tables_for(db_path: Path, sha256_hash: str) -> int:
    if not Path(db_path).is_file():
        return 0
    con = connect(db_path)
    try:
        with con:
            names = [r[0] for r in con.execute("SELECT table_name FROM _tables WHERE sha256_hash=?",
                                               (sha256_hash,))]
            for n in names:
                con.execute(f"DROP TABLE IF EXISTS {_q(n)}")
                con.execute("DELETE FROM _columns WHERE table_name=?", (n,))
                con.execute("DELETE FROM _tables WHERE table_name=?", (n,))
    finally:
        con.close()
    return len(names)


def list_tables(db_path: Path) -> List[Dict[str, Any]]:
    try:
        con = connect(db_path, readonly=True)
    except FileNotFoundError:
        return []
    try:
        out = []
        for t in con.execute("SELECT * FROM _tables ORDER BY source_file, sheet"):
            cols = [{"name": c["name"], "original": c["original"], "type": c["type"]}
                    for c in con.execute("SELECT * FROM _columns WHERE table_name=? ORDER BY position",
                                         (t["table_name"],))]
            out.append({"table": t["table_name"], "source_file": t["source_file"], "sheet": t["sheet"],
                        "sha256_hash": t["sha256_hash"], "n_rows": t["n_rows"], "columns": cols})
        return out
    except sqlite3.OperationalError:
        return []
    finally:
        con.close()


def count_tables(db_path: Path) -> int:
    try:
        con = connect(db_path, readonly=True)
    except FileNotFoundError:
        return 0
    try:
        return con.execute("SELECT COUNT(*) FROM _tables").fetchone()[0]
    except sqlite3.OperationalError:
        return 0
    finally:
        con.close()


class TableQueryError(ValueError):
    pass


class TableNotFound(KeyError):
    pass


_OPS = {"=": "=", "!=": "!=", "<": "<", "<=": "<=", ">": ">", ">=": ">=", "like": "LIKE"}


def query_table(db_path: Path, table: str, columns: Optional[List[str]] = None,
                where: Optional[List[Dict[str, Any]]] = None, order_by: Optional[str] = None,
                descending: bool = False, limit: int = 100, offset: int = 0) -> Dict[str, Any]:
    try:
        con = connect(db_path, readonly=True)
    except FileNotFoundError:
        raise TableNotFound(table) from None
    try:
        if not con.execute("SELECT 1 FROM _tables WHERE table_name=?", (table,)).fetchone():
            raise TableNotFound(table)
        meta = {r["name"]: r["type"] for r in
                con.execute("SELECT name, type FROM _columns WHERE table_name=? ORDER BY position", (table,))}
        order = list(meta)
        sel = columns or order
        bad = [c for c in sel if c not in meta]
        if bad:
            raise TableQueryError(f"unknown column(s) {bad}; known: {order}")
        clauses, params = [], []
        for w in where or []:
            col, op, val = w["column"], w.get("op", "="), w["value"]
            if col not in meta:
                raise TableQueryError(f"unknown column {col!r}; known: {order}")
            if op == "in":
                vals = val if isinstance(val, list) else [val]
                if not vals:
                    raise TableQueryError("'in' needs a non-empty list")
                clauses.append(f"{_q(col)} IN ({', '.join('?' * len(vals))})")
                params += [_coerce(v, meta[col]) for v in vals]
            elif op in _OPS:
                if isinstance(val, list):
                    raise TableQueryError(f"operator {op!r} needs a single value")
                if op == "like":
                    clauses.append(f"{_q(col)} LIKE ? ESCAPE '\\'")
                    params.append(str(val))
                else:
                    clauses.append(f"{_q(col)} {_OPS[op]} ?")
                    params.append(_coerce(val, meta[col]))
            else:
                raise TableQueryError(f"unknown operator {op!r}")
        wsql = (" WHERE " + " AND ".join(clauses)) if clauses else ""
        if order_by is not None and order_by not in meta:
            raise TableQueryError(f"unknown order_by column {order_by!r}")
        osql = f" ORDER BY {_q(order_by)} {'DESC' if descending else 'ASC'}" if order_by else " ORDER BY _row"
        n = con.execute(f"SELECT COUNT(*) FROM {_q(table)}{wsql}", params).fetchone()[0]
        cols_sql = ", ".join(_q(c) for c in sel)
        rows = [dict(r) for r in con.execute(
            f"SELECT {cols_sql} FROM {_q(table)}{wsql}{osql} LIMIT ? OFFSET ?", params + [limit, offset])]
        return {"table": table, "columns": sel, "rows": rows, "n_matching": n}
    finally:
        con.close()


def _coerce(v: Any, coltype: str) -> Any:
    if coltype in ("REAL", "INTEGER") and isinstance(v, str):
        ok, x = _to_number(v, _german([v]))
        if ok and x is not None:
            return x
    return v
