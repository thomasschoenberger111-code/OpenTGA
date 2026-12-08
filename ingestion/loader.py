"""Single ingestion pipeline: file -> parser (by extension) -> passport -> stores.

    python -m ingestion index                       # everything in data/quellen/raw
    python -m ingestion index ~/Downloads/MLAR.pdf --category richtlinie --section brandschutz
    python -m ingestion url https://www.example.org/merkblatt.html --section lueftung
    python -m ingestion search "Mindestabstand Brandschutzklappe" --top-k 3
    python -m ingestion list | stats | remove <source_file> | reindex-vectors

Folder convention for originals:  data/quellen/raw/<category>/<section>/<file>
  e.g. raw/norm/trinkwasser/DIN_1988-300.pdf, raw/richtlinie/brandschutz/MLAR_2016.pdf,
       raw/katalog/heizung/Vaillant_aroTHERM.pdf.
Files placed directly in raw/ get category/section guessed from the file name.
A sidecar <file>.meta.json {"category": ..., "section": ..., "title": ...} overrides both.

Duplicates are detected by SHA-256 of the file content: the same bytes are
indexed once, a changed file at the same path replaces its old version.
"""

from __future__ import annotations

import argparse
import datetime as _dt
import json
import re
import shutil
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from coplaner.api.settings import Settings

from . import tables_db
from .chunker import chunk_markdown
from .common import ParseResult, Passport, guess_category, guess_section, sha256_file, slug
from .parsers import bim, pdf, tables, text, web, word
from .store import KnowledgeBase

Parser = Callable[[Path, Any], ParseResult]

# extension -> (target, parser)
#   target "markdown": text + tables as Markdown, indexed for search
#   target "sqlite":   rows into data/coplaner_tables.db, preview indexed
#   target "json":     engineering properties to data/quellen/parsed/*.json, summary indexed
ROUTES: Dict[str, Tuple[str, Parser]] = {
    ".pdf": ("markdown", pdf.parse),
    ".docx": ("markdown", word.parse),
    ".html": ("markdown", web.parse),
    ".htm": ("markdown", web.parse),
    ".md": ("markdown", text.parse_markdown),
    ".markdown": ("markdown", text.parse_markdown),
    ".txt": ("markdown", text.parse_text),
    ".xlsx": ("sqlite", tables.parse_xlsx),
    ".xlsm": ("sqlite", tables.parse_xlsx),
    ".csv": ("sqlite", tables.parse_csv),
    ".tsv": ("sqlite", tables.parse_csv),
    ".ifc": ("json", bim.parse_ifc),
    ".json": ("json", bim.parse_json),
}
SIDECAR = ".meta.json"


class UnsupportedFile(ValueError):
    pass


def route(path: Path) -> Tuple[str, Parser]:
    p = Path(path)
    if p.name.endswith(SIDECAR):
        raise UnsupportedFile(f"{p.name} is a metadata sidecar")
    ext = p.suffix.lower()
    if ext not in ROUTES:
        raise UnsupportedFile(f"unsupported file type {ext or '(none)'}; supported: {' '.join(sorted(ROUTES))}")
    return ROUTES[ext]


def _skip(p: Path) -> bool:
    return p.name.startswith((".", "_", "~$")) or p.name.endswith(SIDECAR)


def _inside(p: Path, root: Path) -> bool:
    try:
        p.resolve().relative_to(root.resolve())
        return True
    except ValueError:
        return False


def _sidecar(p: Path) -> Dict[str, str]:
    sc = p.with_name(p.name + SIDECAR)
    if sc.is_file():
        try:
            d = json.loads(sc.read_text(encoding="utf-8"))
            return {k: str(v) for k, v in d.items() if isinstance(v, (str, int, float))}
        except (ValueError, OSError):
            return {}
    return {}


def _classify(rel: str, ext: str, meta: Dict[str, str], category: Optional[str], section: Optional[str]):
    parts = Path(rel).parts
    folder_cat = parts[0] if len(parts) >= 2 else ""
    folder_sec = parts[1] if len(parts) >= 3 else ""
    name = Path(rel).name
    cat = category or meta.get("category") or folder_cat or guess_category(name, ext)
    sec = section or meta.get("section") or folder_sec or guess_section(name)
    return slug(cat, 40) or "allgemein", slug(sec, 40) or "allgemein"


def _copy_in(src: Path, raw: Path, category: Optional[str], section: Optional[str]) -> Path:
    ext = src.suffix.lower().lstrip(".")
    cat = slug(category or guess_category(src.name, ext)) or "allgemein"
    dest_dir = raw / cat
    if section:
        dest_dir = dest_dir / (slug(section) or "allgemein")
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / src.name
    if dest.exists():
        if sha256_file(dest) == sha256_file(src):
            return dest
        k = 2
        while (dest_dir / f"{src.stem}_{k}{src.suffix}").exists():
            k += 1
        dest = dest_dir / f"{src.stem}_{k}{src.suffix}"
    shutil.copy2(src, dest)
    for sc in (src.with_name(src.name + SIDECAR),):
        if sc.is_file():
            shutil.copy2(sc, dest.with_name(dest.name + SIDECAR))
    return dest


def ingest_file(path, settings: Optional[Settings] = None, kb: Optional[KnowledgeBase] = None,
                category: Optional[str] = None, section: Optional[str] = None,
                force: bool = False, copy: bool = True) -> Dict[str, Any]:
    settings = settings or Settings.from_env()
    kb = kb or KnowledgeBase(settings)
    path = Path(path).expanduser()
    raw = settings.raw_dir
    try:
        target, parser = route(path)
    except UnsupportedFile as e:
        return {"status": "unsupported", "source_file": str(path), "message": str(e)}
    if not path.is_file():
        return {"status": "error", "source_file": str(path), "message": "file not found"}

    if not _inside(path, raw) and copy:
        path = _copy_in(path, raw, category, section)
    rel = path.resolve().relative_to(raw.resolve()).as_posix() if _inside(path, raw) else str(path.resolve())
    sha = sha256_file(path)
    ext = path.suffix.lower().lstrip(".")
    meta = _sidecar(path)
    cat, sec = _classify(rel, ext, meta, category, section)

    same = kb.by_hash(sha)
    if same and not force:
        if same["source_file"] == rel:
            return {"status": "unchanged", "source_file": rel, "passport": same,
                    "message": "already indexed (same SHA-256)"}
        return {"status": "duplicate", "source_file": rel, "passport": same,
                "message": f"same content as {same['source_file']} - not indexed twice"}
    old = kb.by_source(rel)
    status = "updated" if old else "new"
    if old:
        kb.remove(old["sha256_hash"])
    if same:                       # --force on identical content
        kb.remove(sha)

    try:
        res = parser(path, settings)
    except Exception as e:
        return {"status": "error", "source_file": rel, "message": f"{e.__class__.__name__}: {e}"}

    passport = Passport(source_file=rel, file_type=ext, category=cat, section=sec, sha256_hash=sha,
                        title=(meta.get("title") or res.title or path.stem)[:300],
                        size_bytes=path.stat().st_size, parser=res.parser, pages=res.pages,
                        warnings=list(res.warnings))
    parsed_base = settings.parsed_dir / (rel if not Path(rel).is_absolute() else Path(rel).name)
    parsed_base.parent.mkdir(parents=True, exist_ok=True)

    markdown = res.markdown
    if target == "sqlite" and res.tables:
        names = tables_db.import_tables(settings.tables_db, rel, sha, res.tables)
        passport.tables = names
        markdown = tables.document(passport.title, res.tables, names)
        chunks = []
        for t, name in zip(res.tables, names):
            for c in chunk_markdown(f"# {passport.title}\n\n" + tables.describe(t, name)):
                c.table = name
                chunks.append(c)
        for i, c in enumerate(chunks):
            c.index = i
    else:
        chunks = chunk_markdown(markdown) if markdown.strip() else []
    if res.properties is not None:
        out_json = parsed_base.with_name(parsed_base.name + ".json")
        out_json.write_text(json.dumps(res.properties, ensure_ascii=False, indent=1, default=str),
                            encoding="utf-8")
        passport.outputs.append(_relpath(out_json, settings))
    if markdown.strip():
        out_md = parsed_base.with_name(parsed_base.name + ".md")
        out_md.write_text(markdown, encoding="utf-8")
        passport.outputs.append(_relpath(out_md, settings))
    if not chunks:
        passport.warnings.append("no text extracted - nothing to search in this file")

    more = kb.add(passport, chunks)
    if more:
        passport.warnings += more
        kb.set_warnings(sha, passport.warnings)
    return {"status": status, "source_file": rel, "passport": passport.to_dict(),
            "message": f"{res.parser}, {len(chunks)} chunks"
                       + (f", {res.pages} pages" if res.pages else "")
                       + (f", tables {', '.join(passport.tables)}" if passport.tables else "")}


def _relpath(p: Path, settings: Settings) -> str:
    try:
        return p.resolve().relative_to(settings.data_dir.resolve().parent).as_posix()
    except ValueError:
        return str(p)


def ingest_path(path=None, settings: Optional[Settings] = None, kb: Optional[KnowledgeBase] = None,
                recursive: bool = True, **kw) -> List[Dict[str, Any]]:
    settings = settings or Settings.from_env()
    kb = kb or KnowledgeBase(settings)
    root = Path(path).expanduser() if path else settings.raw_dir
    if root.is_file():
        return [ingest_file(root, settings, kb, **kw)]
    files = sorted(p for p in (root.rglob("*") if recursive else root.glob("*"))
                   if p.is_file() and not _skip(p)
                   and not any(part.startswith(".") for part in p.relative_to(root).parts[:-1]))
    return [ingest_file(p, settings, kb, **kw) for p in files]


def prune(settings: Settings, kb: KnowledgeBase) -> List[str]:
    """Forget documents whose original no longer exists in raw/."""
    gone = []
    for d in kb.sources():
        p = Path(d["source_file"])
        p = p if p.is_absolute() else settings.raw_dir / p
        if not p.is_file():
            kb.remove(d["sha256_hash"])
            gone.append(d["source_file"])
    return gone


def ingest_url(url: str, settings: Optional[Settings] = None, kb: Optional[KnowledgeBase] = None,
               category: Optional[str] = None, section: Optional[str] = None,
               timeout: float = 60.0) -> Dict[str, Any]:
    """Download a web page or PDF into raw/web/ and ingest it (plain HTTP GET, no API)."""
    settings = settings or Settings.from_env()
    u = urllib.parse.urlparse(url)
    if u.scheme not in ("http", "https"):
        return {"status": "error", "source_file": url, "message": "only http(s) URLs"}
    req = urllib.request.Request(url, headers={"User-Agent": "Co-Planer-ingestion/0.9 (+local indexer)"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        ctype = r.headers.get_content_type()
        data = r.read()
    ext = ".pdf" if ctype == "application/pdf" or u.path.lower().endswith(".pdf") else ".html"
    name = slug(f"{u.netloc}_{u.path}", 90) or "seite"
    cat = slug(category or "web") or "web"
    dest_dir = settings.raw_dir / cat / (slug(section) if section else "")
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{name}{ext}"
    dest.write_bytes(data)
    side = {"url": url, "fetched_at": _dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds")}
    if category:
        side["category"] = category
    if section:
        side["section"] = section
    dest.with_name(dest.name + SIDECAR).write_text(json.dumps(side, ensure_ascii=False, indent=1),
                                                   encoding="utf-8")
    return ingest_file(dest, settings, kb, category=category, section=section)


# ------------------------------------------------------------------- CLI
def _print_report(r: Dict[str, Any]) -> None:
    print(f"[{r['status']:<11}] {r['source_file']}  {r.get('message', '')}")
    for w in (r.get("passport") or {}).get("warnings", []) if r["status"] in ("new", "updated") else []:
        print(f"              ! {w}")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="python -m ingestion", description="Co-Planer knowledge indexer (local, free)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("index", help="index files or folders (default: data/quellen/raw)")
    a.add_argument("paths", nargs="*")
    a.add_argument("--category")
    a.add_argument("--section")
    a.add_argument("--force", action="store_true", help="re-parse even if unchanged")
    a.add_argument("--no-copy", action="store_true", help="do not copy outside files into raw/")
    a.add_argument("--prune", action="store_true", help="forget documents whose file was deleted")
    u = sub.add_parser("url", help="download a web page / PDF and index it")
    u.add_argument("url")
    u.add_argument("--category")
    u.add_argument("--section")
    s = sub.add_parser("search", help="search the knowledge base")
    s.add_argument("query")
    s.add_argument("--top-k", type=int, default=5)
    s.add_argument("--mode", choices=["hybrid", "vector", "fulltext"], default="hybrid")
    s.add_argument("--category")
    s.add_argument("--section")
    s.add_argument("--json", action="store_true")
    sub.add_parser("list", help="list indexed documents (passports)")
    sub.add_parser("stats", help="counts and vector backend")
    r = sub.add_parser("remove", help="remove a document by source_file")
    r.add_argument("source_file")
    sub.add_parser("reindex-vectors", help="rebuild the vector store from SQLite")
    args = ap.parse_args(argv)

    settings = Settings.from_env()
    settings.raw_dir.mkdir(parents=True, exist_ok=True)
    kb = KnowledgeBase(settings)

    if args.cmd == "index":
        reports = []
        kw = dict(category=args.category, section=args.section, force=args.force, copy=not args.no_copy)
        for p in (args.paths or [None]):
            reports += ingest_path(p, settings, kb, **kw)
        for rep in reports:
            _print_report(rep)
        if args.prune:
            for g in prune(settings, kb):
                print(f"[removed    ] {g}")
        n_err = sum(r["status"] == "error" for r in reports)
        st = kb.stats()
        print(f"\n{len(reports)} file(s); knowledge base: {st['documents']} documents, {st['chunks']} chunks, "
              f"{st['tables']} tables; vector backend: {kb.backend_name}")
        for w in kb.vector_warnings:
            print(f"! {w}")
        return 1 if n_err else 0
    if args.cmd == "url":
        rep = ingest_url(args.url, settings, kb, args.category, args.section)
        _print_report(rep)
        return 0 if rep["status"] in ("new", "updated", "unchanged", "duplicate") else 1
    if args.cmd == "search":
        res = kb.search(args.query, args.top_k, args.mode,
                        {"category": args.category, "section": args.section}, 400)
        if args.json:
            print(json.dumps(res, ensure_ascii=False, indent=1))
            return 0
        print(f"mode {res['mode_used']}, backend {res['backend']}")
        for w in res["warnings"]:
            print(f"! {w}")
        for h in res["hits"]:
            pg = f", S. {h['page']}" if h["page"] else ""
            print(f"\n#{h['rank']}  {h['source_file']}{pg}  [{h['category']}/{h['section']}]  {h['chapter']}")
            if h["table"]:
                print(f"    SQLite: {h['table']}")
            print("    " + re.sub(r"\s+", " ", h["quote"])[:400])
        return 0
    if args.cmd == "list":
        for d in kb.sources():
            print(f"{d['category']:<12} {d['section']:<12} {d['file_type']:<5} {d['n_chunks']:>5} chunks  "
                  f"{d['sha256_hash'][:12]}  {d['source_file']}")
        return 0
    if args.cmd == "stats":
        st = kb.stats()
        print(json.dumps(dict(st, backend=kb.backend_name, warnings=kb.vector_warnings), ensure_ascii=False))
        return 0
    if args.cmd == "remove":
        d = kb.by_source(args.source_file)
        if not d:
            print("not found")
            return 1
        kb.remove(d["sha256_hash"])
        print(f"removed {args.source_file} (original file kept)")
        return 0
    if args.cmd == "reindex-vectors":
        n, w = kb.reindex_vectors()
        print(f"{n} chunks embedded with {kb.backend_name}")
        for x in w:
            print(f"! {x}")
        return 1 if w else 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
