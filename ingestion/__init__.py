"""Co-Planer ingestion: one pipeline for engineering knowledge files.

    data/quellen/raw/<category>/<section>/<file>   (originals, never modified)
        │  loader.py  routes by file extension
        ├─ .pdf .docx .html/.htm .md .txt  -> Markdown (+ OCR for scanned pages)
        ├─ .xlsx/.xlsm .csv/.tsv           -> SQLite tables  data/coplaner_tables.db
        └─ .ifc .json                      -> engineering properties as JSON
        │
        ├─ passport per file (source_file, file_type, category, section, sha256_hash, …)
        ├─ chunks by chapter -> SQLite full-text index   data/coplaner_knowledge.db
        └─ chunks            -> local vector store       data/vectordb/  (ChromaDB or Qdrant)

Everything runs locally with free libraries. No external LLM or embedding API
is called; optional embedding models run on this machine.

CLI:  python -m ingestion index            (all files in data/quellen/raw)
      python -m ingestion search "Mindestfließdruck Waschtisch"
"""

import sys as _sys
from pathlib import Path as _Path

try:  # the Co-Planer core lives in src/; works without `pip install -e .`
    import coplaner  # noqa: F401
except ImportError:  # pragma: no cover
    _sys.path.insert(0, str(_Path(__file__).resolve().parent.parent / "src"))

from .loader import ingest_file, ingest_path, ingest_url, route  # noqa: F401
from .store import KnowledgeBase  # noqa: F401
