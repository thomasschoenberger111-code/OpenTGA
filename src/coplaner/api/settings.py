"""Configuration from environment variables (and an optional `.env` file).

Only the names below are read. Nothing here calls any external service.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional

REPO_ROOT = Path(__file__).resolve().parents[3]


def load_dotenv_file(path: Optional[Path] = None) -> None:
    """Load `.env` into os.environ without overriding variables already set.

    Uses python-dotenv when installed, otherwise a minimal KEY=VALUE parser.
    """
    path = Path(path) if path else REPO_ROOT / ".env"
    if not path.is_file():
        return
    try:
        from dotenv import load_dotenv  # type: ignore

        load_dotenv(path, override=False)
        return
    except ImportError:
        pass
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip().removeprefix("export ").strip()
        val = val.strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in "\"'":
            val = val[1:-1]
        os.environ.setdefault(key, val)


def _path(name: str, default: Path) -> Path:
    v = os.environ.get(name, "").strip()
    p = Path(v) if v else default
    return p if p.is_absolute() else (REPO_ROOT / p)


@dataclass
class Settings:
    api_key: str = ""
    data_dir: Path = field(default_factory=lambda: REPO_ROOT / "data")
    vector_backend: str = "auto"        # auto | chroma | qdrant | sqlite
    embed_model: str = ""               # sentence-transformers model name or local path
    ocr_lang: str = "deu+eng"
    pdf_engine: str = "auto"            # auto | pymupdf | docling | pdfplumber | pypdf
    cors_origins: List[str] = field(default_factory=list)

    @property
    def raw_dir(self) -> Path:
        return self.data_dir / "quellen" / "raw"

    @property
    def parsed_dir(self) -> Path:
        return self.data_dir / "quellen" / "parsed"

    @property
    def tables_db(self) -> Path:
        return self._db("tables")

    @property
    def knowledge_db(self) -> Path:
        return self._db("knowledge")

    def _db(self, kind: str) -> Path:
        new = self.data_dir / f"coplaner_{kind}.db"
        old = self.data_dir / f"opentga_{kind}.db"          # files written by OpenTGA <= 0.10
        return old if old.exists() and not new.exists() else new

    @property
    def vector_dir(self) -> Path:
        return self.data_dir / "vectordb"

    @classmethod
    def from_env(cls, dotenv: bool = True) -> "Settings":
        if dotenv:
            load_dotenv_file()
        e = os.environ.get
        return cls(
            api_key=e("COPLANER_API_KEY", "").strip(),
            data_dir=_path("COPLANER_DATA_DIR", REPO_ROOT / "data"),
            vector_backend=(e("COPLANER_VECTOR_BACKEND", "auto").strip().lower() or "auto"),
            embed_model=e("COPLANER_EMBED_MODEL", "").strip(),
            ocr_lang=e("COPLANER_OCR_LANG", "deu+eng").strip() or "deu+eng",
            pdf_engine=(e("COPLANER_PDF_ENGINE", "auto").strip().lower() or "auto"),
            cors_origins=[o.strip() for o in e("COPLANER_CORS_ORIGINS", "").split(",") if o.strip()],
        )
