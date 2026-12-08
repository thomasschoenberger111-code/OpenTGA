"""Local vector stores (no cloud, no paid API).

COPLANER_VECTOR_BACKEND
  auto    ChromaDB if installed, else Qdrant (local file mode) if installed
          together with sentence-transformers, else none (full-text only)
  chroma  chromadb.PersistentClient(path=data/vectordb/chroma)
  qdrant  QdrantClient(path=data/vectordb/qdrant)
  sqlite  no vector store; search uses the SQLite full-text index only

Embeddings are computed on this machine:
  * COPLANER_EMBED_MODEL set -> sentence-transformers model (name or local path),
    e.g. "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    (German norms + Russian/German questions) or "intfloat/multilingual-e5-small".
    The model is downloaded once from the Hugging Face hub, then runs offline.
  * not set + chroma -> Chroma's built-in ONNX MiniLM (downloaded once, CPU,
    mostly English).
Chroma's anonymous telemetry is switched off.
"""

from __future__ import annotations

import os
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BATCH = 128
COLLECTION = "coplaner_chunks"


class VectorUnavailable(RuntimeError):
    pass


class _STEmbedder:
    def __init__(self, model: str):
        from sentence_transformers import SentenceTransformer  # type: ignore

        self.name = model
        self.model = SentenceTransformer(model)
        self.e5 = "e5" in model.lower()
        self.dim = int(self.model.get_sentence_embedding_dimension())

    def passages(self, texts: List[str]) -> List[List[float]]:
        if self.e5:
            texts = ["passage: " + t for t in texts]
        return self.model.encode(texts, normalize_embeddings=True, batch_size=32,
                                 show_progress_bar=False).tolist()

    def query(self, text: str) -> List[float]:
        t = ("query: " + text) if self.e5 else text
        return self.model.encode([t], normalize_embeddings=True, show_progress_bar=False)[0].tolist()


def _clean_meta(meta: Dict[str, Any]) -> Dict[str, Any]:
    out = {}
    for k, v in meta.items():
        if v is None:
            continue
        out[k] = v if isinstance(v, (str, int, float, bool)) else str(v)
    return out


class ChromaBackend:
    name = "chroma"

    def __init__(self, path: Path, embed_model: str = ""):
        os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
        import chromadb  # type: ignore
        from chromadb.config import Settings as ChromaSettings  # type: ignore

        path.mkdir(parents=True, exist_ok=True)
        self.client = chromadb.PersistentClient(path=str(path),
                                                settings=ChromaSettings(anonymized_telemetry=False))
        self._st = None
        if embed_model:
            self._st = _STEmbedder(embed_model)
            self.model = embed_model
        else:
            self.model = "chroma-default (all-MiniLM-L6-v2, ONNX)"
        self.col = self.client.get_or_create_collection(
            name=COLLECTION, metadata={"hnsw:space": "cosine"},
            embedding_function=None if self._st else _chroma_default_ef(),
        )

    def add(self, items: List[Tuple[str, str, Dict[str, Any]]]) -> None:
        for k in range(0, len(items), BATCH):
            part = items[k:k + BATCH]
            ids = [i for i, _, _ in part]
            docs = [t for _, t, _ in part]
            metas = [_clean_meta(m) for _, _, m in part]
            if self._st:
                self.col.upsert(ids=ids, documents=docs, metadatas=metas, embeddings=self._st.passages(docs))
            else:
                self.col.upsert(ids=ids, documents=docs, metadatas=metas)

    def delete(self, sha256_hash: str) -> None:
        self.col.delete(where={"sha256_hash": sha256_hash})

    def query(self, text: str, k: int, filters: Dict[str, str]) -> List[Tuple[str, float]]:
        conds = [{key: {"$eq": val}} for key, val in filters.items()]
        where = None if not conds else conds[0] if len(conds) == 1 else {"$and": conds}
        kw: Dict[str, Any] = {"n_results": k, "where": where}
        if self._st:
            kw["query_embeddings"] = [self._st.query(text)]
        else:
            kw["query_texts"] = [text]
        res = self.col.query(**kw)
        ids = res.get("ids", [[]])[0]
        dists = res.get("distances", [[]])[0] or [0.0] * len(ids)
        return [(i, 1.0 - float(d)) for i, d in zip(ids, dists)]

    def count(self) -> int:
        return int(self.col.count())

    def reset(self) -> None:
        self.client.delete_collection(COLLECTION)
        self.col = self.client.get_or_create_collection(
            name=COLLECTION, metadata={"hnsw:space": "cosine"},
            embedding_function=None if self._st else _chroma_default_ef(),
        )


def _chroma_default_ef():
    from chromadb.utils import embedding_functions  # type: ignore

    return embedding_functions.DefaultEmbeddingFunction()


class QdrantBackend:
    name = "qdrant"

    def __init__(self, path: Path, embed_model: str = ""):
        from qdrant_client import QdrantClient, models  # type: ignore

        model = embed_model or "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
        self.m = models
        self.st = _STEmbedder(model)
        self.model = model
        path.mkdir(parents=True, exist_ok=True)
        self.client = QdrantClient(path=str(path))
        self._ensure()

    def _ensure(self):
        exists = False
        try:
            exists = self.client.collection_exists(COLLECTION)
        except AttributeError:
            exists = COLLECTION in [c.name for c in self.client.get_collections().collections]
        if not exists:
            self.client.create_collection(
                COLLECTION, vectors_config=self.m.VectorParams(size=self.st.dim, distance=self.m.Distance.COSINE))

    @staticmethod
    def _pid(chunk_id: str) -> str:
        return str(uuid.uuid5(uuid.NAMESPACE_URL, "coplaner:" + chunk_id))

    def add(self, items: List[Tuple[str, str, Dict[str, Any]]]) -> None:
        for k in range(0, len(items), BATCH):
            part = items[k:k + BATCH]
            vecs = self.st.passages([t for _, t, _ in part])
            pts = [self.m.PointStruct(id=self._pid(i), vector=v, payload=dict(_clean_meta(m), chunk_id=i))
                   for (i, _, m), v in zip(part, vecs)]
            self.client.upsert(COLLECTION, points=pts)

    def _filter(self, filters: Dict[str, str]):
        if not filters:
            return None
        return self.m.Filter(must=[self.m.FieldCondition(key=k, match=self.m.MatchValue(value=v))
                                   for k, v in filters.items()])

    def delete(self, sha256_hash: str) -> None:
        self.client.delete(COLLECTION, points_selector=self.m.FilterSelector(
            filter=self._filter({"sha256_hash": sha256_hash})))

    def query(self, text: str, k: int, filters: Dict[str, str]) -> List[Tuple[str, float]]:
        vec = self.st.query(text)
        flt = self._filter(filters)
        try:
            pts = self.client.query_points(COLLECTION, query=vec, limit=k, query_filter=flt,
                                           with_payload=True).points
        except AttributeError:
            pts = self.client.search(COLLECTION, query_vector=vec, limit=k, query_filter=flt)
        return [(p.payload.get("chunk_id"), float(p.score)) for p in pts]

    def count(self) -> int:
        return int(self.client.count(COLLECTION).count)

    def reset(self) -> None:
        self.client.delete_collection(COLLECTION)
        self._ensure()


def open_backend(kind: str, vector_dir: Path, embed_model: str = "") -> Tuple[Optional[Any], List[str]]:
    """Return (backend or None, warnings)."""
    kind = (kind or "auto").lower()
    warnings: List[str] = []
    if kind == "sqlite":
        return None, warnings
    tries = {"auto": ["chroma", "qdrant"], "chroma": ["chroma"], "qdrant": ["qdrant"]}.get(kind)
    if tries is None:
        return None, [f"unknown COPLANER_VECTOR_BACKEND={kind!r}: full-text search only"]
    for t in tries:
        try:
            if t == "chroma":
                return ChromaBackend(vector_dir / "chroma", embed_model), warnings
            return QdrantBackend(vector_dir / "qdrant", embed_model), warnings
        except ImportError as e:
            if kind != "auto":
                warnings.append(f"{t} not installed ({e.name}): full-text search only")
        except Exception as e:
            warnings.append(f"{t} could not start ({e.__class__.__name__}: {e}): full-text search only")
    return None, warnings
