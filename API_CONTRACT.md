# Co-Planer HTTP API – contract v1

For clients such as the Co-Planer app and its connectors. Server: `server.py` (FastAPI). Live schema: `GET /openapi.json`, UI: `/docs`.

| | |
|---|---|
| Base URL | `http://127.0.0.1:8000` (later e.g. `http://<home-server>:8000`) |
| Prefix | `/api/v1` |
| Auth | header `x-api-key: <COPLANER_API_KEY>` on every route except `GET /api/v1/health` |
| Body | `content-type: application/json`, UTF-8 |
| Strict input | numbers as JSON numbers (`20`, not `"20"`), booleans as `true/false`, unknown fields rejected |
| Units | in the field name: `_mm _m _m2 _m3 _c _k _w _pa _kg_s _l_h _m_s` |
| Cost | no external or paid API is called; everything is computed locally |

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | liveness, version, knowledge-base counts (no key) |
| POST | `/api/v1/calc/water` | water properties at a temperature |
| POST | `/api/v1/calc/pipe` | pressure drop of one pipe (Darcy–Weisbach, Colebrook–White) |
| POST | `/api/v1/calc/pipe-size` | smallest catalog size meeting v_max and R_max |
| POST | `/api/v1/calc/heatload` | room heat load (simplified, **not** DIN EN 12831 compliant) |
| POST | `/api/v1/calc/heating-network` | branched heating network: sizes, Δp, index circuit, pump, balancing |
| GET | `/api/v1/catalog/pipes` | pipe series and sizes known to the calculator |
| POST | `/api/v1/knowledge/search` | search norms/guidelines/catalogs: quote + chapter + page + file |
| GET | `/api/v1/knowledge/sources` | passports of all indexed files |
| GET | `/api/v1/tables` | SQLite tables imported from .xlsx/.csv (exact values) |
| POST | `/api/v1/tables/query` | filtered rows of one table (no SQL from the client) |

### Errors

| Status | Body | When |
|---|---|---|
| 401 | `{"detail": "missing or invalid x-api-key"}` | key missing/wrong |
| 422 | `{"detail": [{"type": "float_type", "loc": ["body","temp_c"], "msg": "...", ...}]}` | schema violation |
| 422 | `{"detail": "unknown material 'gold'; known: ['copper', 'mlcp', 'steel']"}` | input valid but not computable |
| 404 | `{"detail": "unknown table 'x'"}` | tables/query |
| 503 | `{"detail": "COPLANER_API_KEY is not configured on the server"}` | server misconfigured |

---

## GET /api/v1/health

```json
{"status": "ok", "service": "coplaner", "version": "0.11.0", "api_version": "v1",
 "time_utc": "2026-11-29T20:42:03+00:00",
 "knowledge": {"backend": "chroma", "documents": 9, "chunks": 32, "tables": 3}}
```
`backend`: `chroma` | `qdrant` | `sqlite` (full-text only).

## POST /api/v1/calc/water

Request `{"temp_c": 62.5}` (0…100)

```json
{"temp_c": 62.5, "rho_kg_m3": 981.895, "mu_pa_s": 0.0004459, "nu_m2_s": 4.542e-07, "cp_j_kgk": 4185.638}
```

## POST /api/v1/calc/pipe

Flow: exactly one of `m_dot_kg_s` | `flow_l_h` | `heat_w` + `delta_t_k`.
Pipe: `material` + `size` (catalog) **or** `d_inner_mm` + (`roughness_mm` or `material`).
Optional: `temp_c` (60), `length_m` (1), `zeta_sum` (0), `v_max`, `r_max` (only produce warnings).

```json
{"heat_w": 3900, "delta_t_k": 15, "temp_c": 62.5, "material": "copper", "size": "18x1",
 "length_m": 10, "zeta_sum": 2, "v_max": 0.7}
```
```json
{"material": "copper", "size": "18x1", "d_inner_mm": 16.0, "roughness_mm": 0.0015, "temp_c": 62.5,
 "m_dot_kg_s": 0.0621, "flow_l_h": 227.745, "length_m": 10.0, "velocity_m_s": 0.315,
 "reynolds": 11084.5, "regime": "turbulent", "friction_factor": 0.0302, "r_pa_per_m": 91.767,
 "zeta_sum": 2.0, "dp_friction_pa": 917.668, "dp_local_pa": 97.207, "dp_total_pa": 1014.875,
 "warnings": []}
```

## POST /api/v1/calc/pipe-size

Same flow fields; `material` required; `v_max` (0.7 m/s), `r_max` (150 Pa/m), `min_d_inner_mm` (12), `length_m`, `zeta_sum`.

```json
{"heat_w": 3900, "delta_t_k": 15, "temp_c": 62.5, "material": "copper"}
```
```json
{"material": "copper", "m_dot_kg_s": 0.0621, "flow_l_h": 227.745,
 "chosen": {"size": "18x1", "d_inner_mm": 16.0, "velocity_m_s": 0.315, "r_pa_per_m": 91.767,
            "dp_total_pa": 91.767, "meets_criteria": true},
 "candidates": [{"size": "15x1", "d_inner_mm": 13.0, "velocity_m_s": 0.477, "r_pa_per_m": 246.148,
                 "dp_total_pa": 246.148, "meets_criteria": false}, "…all larger sizes…"],
 "warnings": []}
```
`chosen` is `null` (plus a warning) if no size meets the criteria.

## POST /api/v1/calc/heatload

```json
{"room": {"name": "Wohnen", "volume_m3": 62.5, "theta_int_c": 20, "n_air_change": 0.5,
          "components": [{"name": "Außenwand", "area_m2": 12, "u_value": 0.24},
                         {"name": "Fenster", "area_m2": 4, "u_value": 1.1, "f": 1.0}]},
 "theta_e_c": -12, "delta_u_tb": 0.05}
```
```json
{"room": "Wohnen", "theta_int_c": 20.0, "theta_e_c": -12.0, "phi_transmission_w": 258.56,
 "phi_ventilation_w": 340.0, "phi_total_w": 598.56,
 "components": [{"name": "Außenwand", "h_t_w_k": 3.48, "phi_w": 111.36},
                {"name": "Fenster", "h_t_w_k": 4.6, "phi_w": 147.2}],
 "norm_compliant": false, "note": "Simplified method (…). Not norm-compliant: …"}
```

## POST /api/v1/calc/heating-network

Tree network with one `source`; coordinates in **mm** (length = distance of the nodes). `size: null` = size it.
Node fields: `id, x, y, z, kind (source|junction|terminal), name, demand_w, dp_fixed_pa, source_dp_pa`.
Segment fields: `id, a, b, material, size, zeta_extra, system`.
Options: `project.criteria` `{v_max, r_max, min_d_inner_mm, zeta: {elbow_90, elbow_45, tee_through, tee_branch}}`,
`apply_sizes` (true), `return_factor` (2.0 = supply + return).

```json
{"project": {"name": "Mini", "supply_temp_c": 55, "return_temp_c": 45, "network": {
  "nodes": [{"id": "WE", "x": 0, "y": 0, "kind": "source", "source_dp_pa": 5000},
            {"id": "J1", "x": 4000, "y": 0},
            {"id": "HK1", "x": 4000, "y": 3000, "kind": "terminal", "demand_w": 1200, "dp_fixed_pa": 3000},
            {"id": "HK2", "x": 9000, "y": 0, "kind": "terminal", "demand_w": 900, "dp_fixed_pa": 3000}],
  "segments": [{"id": "P1", "a": "WE", "b": "J1", "material": "copper"},
               {"id": "P2", "a": "J1", "b": "HK1", "material": "copper"},
               {"id": "P3", "a": "J1", "b": "HK2", "material": "copper"}]}}}
```
```json
{"name": "Mini", "supply_temp_c": 55.0, "return_temp_c": 45.0, "total_flow_kg_s": 0.0502,
 "total_flow_l_h": 182.97, "pump_dp_pa": 8999.072, "pump_head_m": 0.929, "index_terminal": "HK1",
 "segments": [{"id": "P1", "material": "copper", "size": "18x1", "d_inner_mm": 16.0, "length_m": 4.0,
               "m_dot_kg_s": 0.0502, "flow_l_h": 182.97, "velocity_m_s": 0.253, "reynolds": 7343.7,
               "r_pa_per_m": 66.467, "zeta_sum": 0.0, "dp_friction_pa": 265.869, "dp_local_pa": 0.0,
               "dp_total_pa": 265.869, "warnings": []}, "…P2, P3…"],
 "terminals": [{"node_id": "HK1", "demand_w": 1200.0, "m_dot_kg_s": 0.029, "flow_l_h": 104.554,
                "path": ["P1", "P2"], "path_dp_pa": 3999.072, "excess_pa": 0.0},
               {"node_id": "HK2", "demand_w": 900.0, "m_dot_kg_s": 0.0218, "flow_l_h": 78.416,
                "path": ["P1", "P3"], "path_dp_pa": 3955.879, "excess_pa": 43.193}],
 "sizes": {"P1": "18x1", "P2": "15x1", "P3": "15x1"}, "warnings": []}
```
`excess_pa` = pressure to throttle at that terminal's valve. Loops, several sources or unknown nodes → 422.

## GET /api/v1/catalog/pipes

```json
{"series": [{"material": "copper", "description": "Copper tube EN 1057 R250 (generic)", "roughness_mm": 0.0015,
             "sizes": [{"label": "12x1", "d_outer_mm": 12.0, "wall_mm": 1.0, "d_inner_mm": 10.0}, "…"]},
            "…steel, mlcp…"],
 "note": "Generic standard dimensions (no manufacturer data); verify against the current standard."}
```

## POST /api/v1/knowledge/search

| field | default | |
|---|---|---|
| `query` | – | 2…1000 chars, any language (semantic match across languages needs a multilingual model) |
| `top_k` | 5 | 1…50 |
| `mode` | `hybrid` | `hybrid` (full-text + vector, RRF) · `vector` · `fulltext` |
| `category`, `section`, `file_type` | – | exact filter, e.g. `norm`, `trinkwasser`, `pdf` |
| `source_file` | – | substring of the file path |
| `quote_chars` | 500 | 80…4000, length of `quote` |

```json
{"query": "Mindestfließdruck Waschtisch", "top_k": 3, "section": "trinkwasser"}
```
```json
{"query": "Mindestfließdruck Waschtisch", "mode_used": "hybrid", "backend": "chroma",
 "hits": [{"rank": 1, "score": 0.0328,
           "quote": "Der Mindestfließdruck an der Entnahmestelle Waschtisch beträgt 1000 hPa (1,0 bar) nach Tabelle 2.",
           "chapter": "5 Bemessung > 5.2 Mindestfließdruck", "page": 2,
           "source_file": "norm/trinkwasser/DIN_1988-300.pdf", "file_type": "pdf",
           "category": "norm", "section": "trinkwasser", "sha256_hash": "61665a82…b097",
           "chunk_id": "61665a82f54b9491:00001", "matched_by": ["fulltext", "vector"], "table": null}],
 "warnings": []}
```
* `quote` is verbatim text of the source (OCR pages are marked in the passport `warnings`).
* `chapter` = heading path inside the document, `page` = PDF page (null for other types).
* `section` / `category` = the file's passport values (Fachbereich / document kind).
* `table` ≠ null → the hit is a table preview; get exact values via `/tables/query`.
* `score`: hybrid = fused rank score, fulltext = BM25 (higher is better), vector = cosine similarity.
* `mode_used` is `fulltext` (with a warning) if no vector store is available.

## GET /api/v1/knowledge/sources

```json
{"documents": [{"source_file": "richtlinie/brandschutz/MLAR_2016.docx", "file_type": "docx",
                "category": "richtlinie", "section": "brandschutz", "sha256_hash": "e24a9f4f…b6e9",
                "title": "MLAR", "size_bytes": 36755, "parser": "python-docx", "pages": null,
                "n_chunks": 2, "tables": [],
                "outputs": ["data/quellen/parsed/richtlinie/brandschutz/MLAR_2016.docx.md"],
                "ingested_at": "2026-11-29T20:39:16+00:00", "warnings": []}]}
```

## GET /api/v1/tables

```json
{"tables": [{"table": "t_katalog_rohre_kupfer_cbc56a", "source_file": "katalog/Katalog_Rohre.xlsx",
             "sheet": "Kupfer", "sha256_hash": "cbc56a5c…c336", "n_rows": 4,
             "columns": [{"name": "dn", "original": "DN", "type": "INTEGER"},
                         {"name": "innendurchmesser_mm", "original": "Innendurchmesser [mm]", "type": "INTEGER"}]}]}
```

## POST /api/v1/tables/query

`where`: list of `{"column", "op", "value"}`, combined with AND; `op` ∈ `= != < <= > >= like in`
(`like` uses `%`, `in` takes a list). `columns` (all), `order_by`, `descending` (false), `limit` (100, ≤1000), `offset`.

```json
{"table": "t_katalog_rohre_kupfer_cbc56a", "columns": ["dn", "innendurchmesser_mm"],
 "where": [{"column": "innendurchmesser_mm", "op": ">=", "value": 13}], "order_by": "dn", "limit": 2}
```
```json
{"table": "t_katalog_rohre_kupfer_cbc56a", "columns": ["dn", "innendurchmesser_mm"],
 "rows": [{"dn": 12, "innendurchmesser_mm": 13}, {"dn": 15, "innendurchmesser_mm": 16}], "n_matching": 3}
```

---

## curl

```bash
KEY=…   # from .env
curl -s http://127.0.0.1:8000/api/v1/health
curl -s -X POST http://127.0.0.1:8000/api/v1/calc/pipe-size -H "x-api-key: $KEY" \
     -H "content-type: application/json" -d '{"flow_l_h": 400, "material": "copper"}'
curl -s -X POST http://127.0.0.1:8000/api/v1/knowledge/search -H "x-api-key: $KEY" \
     -H "content-type: application/json" -d '{"query": "Abschottung Rohrleitung notwendiger Flur", "section": "brandschutz"}'
```

## Run

```bash
pip install -r requirements.txt            # + optional: requirements-optional.txt
cp .env.example .env                       # set COPLANER_API_KEY:
python -c "import secrets; print(secrets.token_urlsafe(32))"
uvicorn server:app --host 127.0.0.1 --port 8000      # or: python server.py

# originals -> data/quellen/raw/<category>/<section>/…  then:
python -m ingestion index                  # all new/changed files (sha256 dedupe)
python -m ingestion index ~/Downloads/MLAR.pdf --category richtlinie --section brandschutz
python -m ingestion search "Mindestfließdruck Waschtisch"
python -m ingestion list | stats | reindex-vectors
```
Full-text hits are visible to the running server at once; restart the server after indexing to load new
vectors (Qdrant local mode locks its folder: stop the server while indexing).

Docker (home server): `docker compose up -d --build` (see `Dockerfile`, `docker-compose.yml`;
data and `.env` stay outside the image).
