"""HTTP layer (FastAPI). Skipped when fastapi/httpx are not installed (pip install -r requirements-dev.txt)."""

import importlib

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")
from fastapi.testclient import TestClient  # noqa: E402

KEY = "test-key-not-secret"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("COPLANER_API_KEY", KEY)
    monkeypatch.setenv("COPLANER_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("COPLANER_VECTOR_BACKEND", "sqlite")
    import server

    server = importlib.reload(server)
    raw = tmp_path / "data" / "quellen" / "raw" / "norm" / "trinkwasser"
    raw.mkdir(parents=True)
    (raw / "hinweis.txt").write_text("5.2 Mindestfließdruck\nWaschtisch 1000 hPa.\n", encoding="utf-8")
    (raw / "rohre.csv").write_text("Größe;di [mm]\n15x1;13\n22x1;20\n", encoding="utf-8")
    from ingestion import ingest_path

    ingest_path(None, server.settings, server.get_kb())
    return TestClient(server.app)


H = {"x-api-key": KEY}


def test_health_is_public(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    j = r.json()
    assert j["status"] == "ok" and j["api_version"] == "v1" and j["knowledge"]["documents"] == 2


@pytest.mark.parametrize("headers", [{}, {"x-api-key": "wrong"}])
def test_auth_required(client, headers):
    assert client.post("/api/v1/calc/water", json={"temp_c": 20}, headers=headers).status_code == 401


def test_calc_endpoints(client):
    r = client.post("/api/v1/calc/water", json={"temp_c": 20}, headers=H)
    assert r.status_code == 200 and 997 < r.json()["rho_kg_m3"] < 999
    r = client.post("/api/v1/calc/pipe", json={"heat_w": 3900, "delta_t_k": 15, "temp_c": 62.5,
                                               "material": "copper", "size": "18x1", "length_m": 10}, headers=H)
    assert r.status_code == 200 and r.json()["d_inner_mm"] == 16.0
    r = client.post("/api/v1/calc/pipe-size", json={"flow_l_h": 400, "material": "copper"}, headers=H)
    assert r.status_code == 200 and r.json()["chosen"]["meets_criteria"]
    r = client.post("/api/v1/calc/heatload", json={"room": {"name": "Bad", "volume_m3": 20, "components": [
        {"name": "AW", "area_m2": 8, "u_value": 0.24}]}, "theta_e_c": -12}, headers=H)
    assert r.status_code == 200 and r.json()["norm_compliant"] is False
    from coplaner.io import demo_project
    r = client.post("/api/v1/calc/heating-network", json={"project": demo_project().to_dict()}, headers=H)
    assert r.status_code == 200 and r.json()["index_terminal"] == "R2"
    assert client.get("/api/v1/catalog/pipes", headers=H).status_code == 200


def test_validation_and_calc_errors(client):
    assert client.post("/api/v1/calc/water", json={"temp_c": "20"}, headers=H).status_code == 422
    assert client.post("/api/v1/calc/water", json={"temp_c": 20, "x": 1}, headers=H).status_code == 422
    r = client.post("/api/v1/calc/pipe", json={"m_dot_kg_s": 0.1, "material": "gold", "size": "1"}, headers=H)
    assert r.status_code == 422 and "gold" in r.json()["detail"]


def test_knowledge_and_tables(client):
    r = client.post("/api/v1/knowledge/search", json={"query": "Mindestfließdruck Waschtisch"}, headers=H)
    assert r.status_code == 200
    hit = r.json()["hits"][0]
    assert hit["source_file"] == "norm/trinkwasser/hinweis.txt" and hit["chapter"] == "5.2 Mindestfließdruck"
    docs = client.get("/api/v1/knowledge/sources", headers=H).json()["documents"]
    assert {d["file_type"] for d in docs} == {"txt", "csv"}
    tables = client.get("/api/v1/tables", headers=H).json()["tables"]
    name = tables[0]["table"]
    r = client.post("/api/v1/tables/query", json={"table": name, "where": [
        {"column": "groesse", "op": "=", "value": "22x1"}]}, headers=H)
    assert r.status_code == 200 and r.json()["rows"] == [{"groesse": "22x1", "di_mm": 20}]
    assert client.post("/api/v1/tables/query", json={"table": "nope"}, headers=H).status_code == 404
    r = client.post("/api/v1/tables/query", json={"table": name, "where": [{"column": "x", "value": 1}]},
                    headers=H)
    assert r.status_code == 422
