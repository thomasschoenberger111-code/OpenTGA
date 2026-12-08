"""Knowledge base: passports + chunks + full-text index (SQLite) + vector store.

SQLite (data/coplaner_knowledge.db) is the source of truth; the vector store is
derived from it and can be rebuilt any time (`python -m ingestion reindex-vectors`).

Search modes
  fulltext  SQLite FTS5 / BM25 - exact words, norm numbers ("1988-300"), table names
  vector    semantic similarity from the local vector store
  hybrid    both, merged by reciprocal-rank fusion (default)
"""

from __future__ import annotations

import datetime as _dt
import json
import re
import sqlite3
import sys
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterable, Iterator, List, Optional, Tuple

from . import tables_db
from .chunker import Chunk
from .common import Passport
from .vector import open_backend

SCHEMA = """
CREATE TABLE IF NOT EXISTS documents(
  sha256_hash TEXT PRIMARY KEY, source_file TEXT NOT NULL UNIQUE, file_type TEXT NOT NULL,
  category TEXT NOT NULL, section TEXT NOT NULL, title TEXT NOT NULL, size_bytes INTEGER NOT NULL,
  parser TEXT NOT NULL, pages INTEGER, n_chunks INTEGER NOT NULL, tables_json TEXT NOT NULL,
  outputs_json TEXT NOT NULL, ingested_at TEXT NOT NULL, warnings_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chunks(
  chunk_id TEXT PRIMARY KEY, sha256_hash TEXT NOT NULL, idx INTEGER NOT NULL,
  chapter TEXT NOT NULL, page INTEGER, text TEXT NOT NULL, table_name TEXT);
CREATE INDEX IF NOT EXISTS chunks_doc ON chunks(sha256_hash);
CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
  chunk_id UNINDEXED, title, chapter, text, tokenize = 'unicode61 remove_diacritics 2');
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""

SCHEMA_VERSION = 1
RRF_K = 60
STOPWORDS = set("""
der die das den dem des ein eine einer eines einem einen und oder nicht ist sind wird werden
mit von für fuer bei auf aus nach vor im in zu zum zur am an als auch wie was wer welche welcher
welches wo wann muss müssen kann können darf soll sollen the a an of for to in on and or is are
what which how и в во на по с со к ко от до из за для о об что как какой какая какие ли не это
""".split())


def _now() -> str:
    return _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds")


def fts_query(q: str) -> str:
    """User text -> FTS5 MATCH expression (OR of quoted terms, prefix for words)."""
    terms = []
    for tok in re.findall(r"[0-9A-Za-zÀ-ÿĀ-žЀ-ӿ]+(?:[-./][0-9A-Za-zÀ-ÿĀ-žЀ-ӿ]+)*", q):
        low = tok.lower()
        if low in STOPWORDS or (len(low) < 2 and not low.isdigit()):
            continue
        parts = re.split(r"[-./]", tok)
        phrase = " ".join(parts).replace('"', "")
        star = "*" if (len(parts) == 1 and len(tok) >= 4 and not tok.isdigit()) else ""
        terms.append(f'"{phrase}"{star}')
    seen, out = set(), []
    for t in terms:
        if t not in seen:
            seen.add(t)
            out.append(t)
    return " OR ".join(out)


def _terms(q: str) -> List[str]:
    return [t.lower() for t in re.findall(r"[0-9A-Za-zÀ-ÿĀ-žЀ-ӿ]+", q)
            if t.lower() not in STOPWORDS and len(t) >= 2]


def make_quote(text: str, query: str, limit: int) -> str:
    """Excerpt of at most `limit` characters around the densest match of the query terms."""
    t = text.strip()
    if len(t) <= limit:
        return t
    low = t.lower()
    terms = _terms(query)
    pos = []
    for term in terms:
        stem = term[:max(4, len(term) - 2)] if len(term) > 5 else term
        pos += [m.start() for m in re.finditer(re.escape(stem), low)]
    if not pos:
        start = 0
    else:
        pos.sort()
        best, best_n = pos[0], 0
        for p in pos:
            n = sum(1 for x in pos if p <= x < p + limit)
            if n > best_n:
                best, best_n = p, n
        start = max(0, best - limit // 4)
    end = min(len(t), start + limit)
    start = max(0, end - limit)
    if start > 0:
        sp = t.find(" ", start)
        start = sp + 1 if 0 <= sp < start + 30 else start
    if end < len(t):
        sp = t.rfind(" ", start, end)
        end = sp if sp > end - 30 else end
    return ("… " if start > 0 else "") + t[start:end].strip() + (" …" if end < len(t) else "")


class KnowledgeBase:
    def __init__(self, settings):
        self.settings = settings
        self.db_path: Path = settings.knowledge_db
        self.tables_path: Path = settings.tables_db
        self._vec = None
        self._vec_checked = False
        self.vector_warnings: List[str] = []
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._con() as con:
            con.executescript(SCHEMA)
            v = con.execute("SELECT value FROM meta WHERE key='schema_version'").fetchone()
            if v is None:
                con.execute("INSERT INTO meta VALUES ('schema_version', ?)", (str(SCHEMA_VERSION),))
            elif int(v[0]) != SCHEMA_VERSION:
                raise RuntimeError(f"{self.db_path} has schema {v[0]}, this version needs {SCHEMA_VERSION}: "
                                   "delete the file and run `python -m ingestion index --force`")

    # ------------------------------------------------------------ plumbing
    @contextmanager
    def _con(self) -> Iterator[sqlite3.Connection]:
        """Connection that commits on success and is always closed."""
        con = sqlite3.connect(str(self.db_path), timeout=30)
        con.row_factory = sqlite3.Row
        try:
            with con:
                yield con
        finally:
            con.close()

    @property
    def vector(self):
        if not self._vec_checked:
            self._vec_checked = True
            self._vec, self.vector_warnings = open_backend(
                self.settings.vector_backend, self.settings.vector_dir, self.settings.embed_model)
            if self._vec is not None:
                with self._con() as con:
                    old = con.execute("SELECT value FROM meta WHERE key='embed_model'").fetchone()
                    model = f"{self._vec.name}:{self._vec.model}"
                    if old and old[0] != model:
                        self.vector_warnings.append(
                            f"vector index was built with {old[0]}, now {model}: "
                            "run `python -m ingestion reindex-vectors`")
        return self._vec

    @property
    def backend_name(self) -> str:
        return self.vector.name if self.vector is not None else "sqlite"

    # ------------------------------------------------------------- reading
    def stats(self) -> Dict[str, int]:
        with self._con() as con:
            d = con.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
            c = con.execute("SELECT COUNT(*) FROM chunks").fetchone()[0]
        return {"documents": d, "chunks": c, "tables": tables_db.count_tables(self.tables_path)}

    def by_hash(self, sha: str) -> Optional[Dict[str, Any]]:
        with self._con() as con:
            r = con.execute("SELECT * FROM documents WHERE sha256_hash=?", (sha,)).fetchone()
        return self._passport(r) if r else None

    def by_source(self, source_file: str) -> Optional[Dict[str, Any]]:
        with self._con() as con:
            r = con.execute("SELECT * FROM documents WHERE source_file=?", (source_file,)).fetchone()
        return self._passport(r) if r else None

    def sources(self) -> List[Dict[str, Any]]:
        with self._con() as con:
            rows = con.execute("SELECT * FROM documents ORDER BY category, section, source_file").fetchall()
        return [self._passport(r) for r in rows]

    @staticmethod
    def _passport(r: sqlite3.Row) -> Dict[str, Any]:
        return {
            "source_file": r["source_file"], "file_type": r["file_type"], "category": r["category"],
            "section": r["section"], "sha256_hash": r["sha256_hash"], "title": r["title"],
            "size_bytes": r["size_bytes"], "parser": r["parser"], "pages": r["pages"],
            "n_chunks": r["n_chunks"], "tables": json.loads(r["tables_json"]),
            "outputs": json.loads(r["outputs_json"]), "ingested_at": r["ingested_at"],
            "warnings": json.loads(r["warnings_json"]),
        }

    # ------------------------------------------------------------- writing
    def remove(self, sha: str) -> None:
        with self._con() as con:
            ids = [r[0] for r in con.execute("SELECT chunk_id FROM chunks WHERE sha256_hash=?", (sha,))]
            con.executemany("DELETE FROM chunks_fts WHERE chunk_id=?", [(i,) for i in ids])
            con.execute("DELETE FROM chunks WHERE sha256_hash=?", (sha,))
            con.execute("DELETE FROM documents WHERE sha256_hash=?", (sha,))
        tables_db.drop_tables_for(self.tables_path, sha)
        if self.vector is not None:
            try:
                self.vector.delete(sha)
            except Exception as e:
                print(f"  warning: vector delete failed ({e})", file=sys.stderr)

    def add(self, p: Passport, chunks: List[Chunk]) -> List[str]:
        """Store a document; returns warnings (e.g. vector store unavailable)."""
        p.n_chunks = len(chunks)
        p.ingested_at = p.ingested_at or _now()
        rows = [(f"{p.sha256_hash[:16]}:{c.index:05d}", p.sha256_hash, c.index, c.chapter, c.page,
                 c.text, c.table) for c in chunks]
        with self._con() as con:
            con.execute(
                "INSERT INTO documents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (p.sha256_hash, p.source_file, p.file_type, p.category, p.section, p.title, p.size_bytes,
                 p.parser, p.pages, p.n_chunks, json.dumps(p.tables, ensure_ascii=False),
                 json.dumps(p.outputs, ensure_ascii=False), p.ingested_at,
                 json.dumps(p.warnings, ensure_ascii=False)))
            con.executemany("INSERT INTO chunks VALUES (?,?,?,?,?,?,?)", rows)
            doc_title = f"{p.title} {Path(p.source_file).stem.replace('_', ' ')}"
            con.executemany("INSERT INTO chunks_fts(chunk_id, title, chapter, text) VALUES (?,?,?,?)",
                            [(r[0], doc_title, r[3], r[5]) for r in rows])
        return self._embed(p, rows)

    def _embed(self, p: Passport, rows) -> List[str]:
        vec = self.vector
        if vec is None:
            return []
        items = [(r[0], (r[3] + "\n" + r[5]) if r[3] else r[5],
                  {"sha256_hash": p.sha256_hash, "source_file": p.source_file, "file_type": p.file_type,
                   "category": p.category, "section": p.section, "page": r[4]}) for r in rows]
        try:
            vec.add(items)
            with self._con() as con:
                con.execute("INSERT OR REPLACE INTO meta VALUES ('embed_model', ?)",
                            (f"{vec.name}:{vec.model}",))
            return []
        except Exception as e:
            return [f"vector index not updated ({e.__class__.__name__}: {e}); "
                    "full-text search works, run `python -m ingestion reindex-vectors` later"]

    def set_warnings(self, sha: str, warnings: List[str]) -> None:
        with self._con() as con:
            con.execute("UPDATE documents SET warnings_json=? WHERE sha256_hash=?",
                        (json.dumps(warnings, ensure_ascii=False), sha))

    def reindex_vectors(self) -> Tuple[int, List[str]]:
        vec = self.vector
        if vec is None:
            return 0, self.vector_warnings or ["no vector backend available"]
        vec.reset()
        n = 0
        with self._con() as con:
            docs = con.execute("SELECT * FROM documents").fetchall()
        for d in docs:
            with self._con() as con:
                rows = con.execute("SELECT chunk_id, sha256_hash, idx, chapter, page, text, table_name "
                                   "FROM chunks WHERE sha256_hash=? ORDER BY idx", (d["sha256_hash"],)).fetchall()
            p = Passport(**{k: v for k, v in self._passport(d).items()})
            w = self._embed(p, [tuple(r) for r in rows])
            if w:
                return n, w
            n += len(rows)
        return n, []

    # -------------------------------------------------------------- search
    def _filter_sql(self, f: Dict[str, Optional[str]]) -> Tuple[str, List[Any]]:
        sql, params = [], []
        for key in ("category", "section", "file_type"):
            if f.get(key):
                sql.append(f"d.{key} = ? COLLATE NOCASE")
                params.append(f[key])
        if f.get("source_file"):
            sql.append("d.source_file LIKE ? ESCAPE '\\'")
            params.append("%" + f["source_file"].replace("%", "\\%").replace("_", "\\_") + "%")
        return (" AND " + " AND ".join(sql)) if sql else "", params

    def _fulltext(self, query: str, k: int, f) -> List[Tuple[str, float]]:
        m = fts_query(query)
        if not m:
            return []
        wsql, params = self._filter_sql(f)
        sql = ("SELECT f.chunk_id AS id, bm25(chunks_fts, 0.0, 0.5, 2.0, 1.0) AS s FROM chunks_fts f "
               "JOIN chunks c ON c.chunk_id = f.chunk_id JOIN documents d ON d.sha256_hash = c.sha256_hash "
               f"WHERE chunks_fts MATCH ?{wsql} ORDER BY s LIMIT ?")
        with self._con() as con:
            try:
                rows = con.execute(sql, [m] + params + [k]).fetchall()
            except sqlite3.OperationalError:
                return []
        return [(r["id"], -float(r["s"])) for r in rows]

    def _vector(self, query: str, k: int, f) -> List[Tuple[str, float]]:
        vec = self.vector
        if vec is None:
            return []
        exact = {key: f[key].lower() for key in ("category", "section", "file_type") if f.get(key)}
        hits = vec.query(query, k * (4 if f.get("source_file") else 1), exact)
        if f.get("source_file"):
            needle = f["source_file"].lower()
            with self._con() as con:
                ok = {r[0] for r in con.execute(
                    "SELECT c.chunk_id FROM chunks c JOIN documents d ON d.sha256_hash=c.sha256_hash "
                    "WHERE lower(d.source_file) LIKE ?", ("%" + needle + "%",))}
            hits = [h for h in hits if h[0] in ok]
        return hits[:k]

    def search(self, query: str, top_k: int = 5, mode: str = "hybrid",
               filters: Optional[Dict[str, Optional[str]]] = None, quote_chars: int = 500) -> Dict[str, Any]:
        f = filters or {}
        warnings: List[str] = []
        want_vec = mode in ("hybrid", "vector")
        vec_hits: List[Tuple[str, float]] = []
        if want_vec:
            if self.vector is None:
                warnings += self.vector_warnings or ["no vector backend installed"]
                if mode == "vector":
                    warnings.append("vector search unavailable: full-text results returned")
                mode = "fulltext"
            else:
                try:
                    vec_hits = self._vector(query, top_k * 3, f)
                except Exception as e:
                    warnings.append(f"vector search failed ({e.__class__.__name__}): full-text only")
                    mode = "fulltext"
                warnings += self.vector_warnings
        ft_hits = self._fulltext(query, top_k * 3, f) if mode in ("hybrid", "fulltext") else []

        scores: Dict[str, float] = {}
        by: Dict[str, List[str]] = {}
        if mode == "hybrid":
            for lst, tag in ((ft_hits, "fulltext"), (vec_hits, "vector")):
                for rank, (cid, _) in enumerate(lst):
                    scores[cid] = scores.get(cid, 0.0) + 1.0 / (RRF_K + rank + 1)
                    by.setdefault(cid, []).append(tag)
        else:
            lst, tag = (vec_hits, "vector") if mode == "vector" else (ft_hits, "fulltext")
            for cid, s in lst:
                scores[cid] = s
                by[cid] = [tag]
        ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)[:top_k]
        hits = self._hits(ranked, by, query, quote_chars)
        return {"query": query, "mode_used": mode, "backend": self.backend_name, "hits": hits,
                "warnings": list(dict.fromkeys(warnings))}

    def _hits(self, ranked, by, query: str, quote_chars: int) -> List[Dict[str, Any]]:
        if not ranked:
            return []
        ids = [cid for cid, _ in ranked]
        with self._con() as con:
            rows = {r["chunk_id"]: r for r in con.execute(
                "SELECT c.*, d.source_file, d.file_type, d.category, d.section FROM chunks c "
                "JOIN documents d ON d.sha256_hash = c.sha256_hash "
                f"WHERE c.chunk_id IN ({','.join('?' * len(ids))})", ids)}
        out = []
        for cid, score in ranked:
            r = rows.get(cid)
            if r is None:          # stale vector entry
                continue
            out.append({
                "rank": len(out) + 1, "score": round(float(score), 6),
                "quote": make_quote(r["text"], query, quote_chars), "chapter": r["chapter"],
                "page": r["page"], "source_file": r["source_file"], "file_type": r["file_type"],
                "category": r["category"], "section": r["section"], "sha256_hash": r["sha256_hash"],
                "chunk_id": cid, "matched_by": by.get(cid, []), "table": r["table_name"],
            })
        return out


def iter_chunks(kb: KnowledgeBase, sha: str) -> Iterable[sqlite3.Row]:
    with kb._con() as con:
        yield from con.execute("SELECT * FROM chunks WHERE sha256_hash=? ORDER BY idx", (sha,))
