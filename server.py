"""Co-Planer HTTP API - FastAPI wrapper around the calculation core and the knowledge base.

Run locally:
    uvicorn server:app --host 127.0.0.1 --port 8000
    # or: python server.py

All routes except GET /api/v1/health need the header  x-api-key: <COPLANER_API_KEY>.
The key is read from the environment or from .env (see .env.example).
No external LLM or other paid API is called anywhere in this server.
Contract for clients (e.g. the Co-Planer app and its connectors): API_CONTRACT.md
"""

from __future__ import annotations

import datetime as _dt
import hmac
import os
import sys
import threading
from pathlib import Path
from typing import Optional

ROOT = Path(__file__).resolve().parent
try:  # works without `pip install -e .`
    import coplaner  # noqa: F401
except ImportError:  # pragma: no cover
    sys.path.insert(0, str(ROOT / "src"))

from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Request  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402

from ingestion import tables_db  # noqa: E402
from ingestion.store import KnowledgeBase  # noqa: E402
from coplaner.api import API_VERSION  # noqa: E402
from coplaner.api import schemas as S  # noqa: E402
from coplaner.api import service  # noqa: E402
from coplaner.api.service import CalcError  # noqa: E402
from coplaner.api.settings import Settings  # noqa: E402

settings = Settings.from_env()
_kb: Optional[KnowledgeBase] = None
_kb_lock = threading.Lock()


def get_kb() -> KnowledgeBase:
    global _kb
    with _kb_lock:
        if _kb is None:
            _kb = KnowledgeBase(settings)
        return _kb


def require_api_key(x_api_key: Optional[str] = Header(default=None, alias="x-api-key")) -> None:
    expected = settings.api_key
    if not expected:
        raise HTTPException(status_code=503, detail="COPLANER_API_KEY is not configured on the server")
    if not x_api_key or not hmac.compare_digest(x_api_key.encode("utf-8"), expected.encode("utf-8")):
        raise HTTPException(status_code=401, detail="missing or invalid x-api-key")


_docs = os.environ.get("COPLANER_ENABLE_DOCS", "1").strip() not in ("0", "false", "no")
app = FastAPI(
    title="Co-Planer API",
    version=service.version(),
    description="Building-services calculations and engineering knowledge search (local, no paid APIs).",
    docs_url="/docs" if _docs else None,
    redoc_url=None,
    openapi_url="/openapi.json" if _docs else None,
)
if settings.cors_origins:
    from fastapi.middleware.cors import CORSMiddleware

    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET", "POST"],
                       allow_headers=["x-api-key", "content-type"])


@app.exception_handler(CalcError)
async def _calc_error(_: Request, exc: CalcError):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


public = APIRouter(prefix=f"/api/{API_VERSION}")
api = APIRouter(prefix=f"/api/{API_VERSION}", dependencies=[Depends(require_api_key)])


# ------------------------------------------------------------------ health
@public.get("/health", response_model=S.HealthResponse, tags=["system"])
def health() -> S.HealthResponse:
    kb = get_kb()
    st = kb.stats()
    return S.HealthResponse(
        version=service.version(), api_version=API_VERSION,
        time_utc=_dt.datetime.now(_dt.timezone.utc).isoformat(timespec="seconds"),
        knowledge=S.KnowledgeStatus(backend=kb.backend_name, **st),
    )


# -------------------------------------------------------------------- calc
@api.post("/calc/water", response_model=S.WaterResponse, tags=["calc"])
def calc_water(req: S.WaterRequest) -> S.WaterResponse:
    return service.water(req)


@api.post("/calc/pipe", response_model=S.PipeResponse, tags=["calc"])
def calc_pipe(req: S.PipeRequest) -> S.PipeResponse:
    return service.pipe(req)


@api.post("/calc/pipe-size", response_model=S.PipeSizeResponse, tags=["calc"])
def calc_pipe_size(req: S.PipeSizeRequest) -> S.PipeSizeResponse:
    return service.pipe_size(req)


@api.post("/calc/heatload", response_model=S.HeatLoadResponse, tags=["calc"])
def calc_heatload(req: S.HeatLoadRequest) -> S.HeatLoadResponse:
    return service.room_heat_load(req)


@api.post("/calc/heating-network", response_model=S.HeatingNetworkResponse, tags=["calc"])
def calc_heating_network(req: S.HeatingNetworkRequest) -> S.HeatingNetworkResponse:
    return service.heating_network(req)


@api.get("/catalog/pipes", response_model=S.CatalogResponse, tags=["calc"])
def catalog_pipes() -> S.CatalogResponse:
    return service.pipe_catalog()


# --------------------------------------------------------------- knowledge
@api.post("/knowledge/search", response_model=S.KnowledgeSearchResponse, tags=["knowledge"])
def knowledge_search(req: S.KnowledgeSearchRequest) -> S.KnowledgeSearchResponse:
    res = get_kb().search(
        req.query, top_k=req.top_k, mode=req.mode, quote_chars=req.quote_chars,
        filters={"category": req.category, "section": req.section, "file_type": req.file_type,
                 "source_file": req.source_file},
    )
    return S.KnowledgeSearchResponse.model_validate(res)


@api.get("/knowledge/sources", response_model=S.KnowledgeSourcesResponse, tags=["knowledge"])
def knowledge_sources() -> S.KnowledgeSourcesResponse:
    return S.KnowledgeSourcesResponse.model_validate({"documents": get_kb().sources()})


# ------------------------------------------------------------------ tables
@api.get("/tables", response_model=S.TablesResponse, tags=["tables"])
def tables_list() -> S.TablesResponse:
    return S.TablesResponse.model_validate({"tables": tables_db.list_tables(settings.tables_db)})


@api.post("/tables/query", response_model=S.TableQueryResponse, tags=["tables"])
def tables_query(req: S.TableQueryRequest) -> S.TableQueryResponse:
    try:
        res = tables_db.query_table(
            settings.tables_db, req.table, req.columns, [c.model_dump() for c in req.where],
            req.order_by, req.descending, req.limit, req.offset)
    except tables_db.TableNotFound:
        raise HTTPException(status_code=404, detail=f"unknown table {req.table!r}") from None
    except tables_db.TableQueryError as e:
        raise HTTPException(status_code=422, detail=str(e)) from None
    return S.TableQueryResponse.model_validate(res)


app.include_router(public)
app.include_router(api)


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run("server:app", host=os.environ.get("COPLANER_HOST", "127.0.0.1"),
                port=int(os.environ.get("COPLANER_PORT", "8000")))
