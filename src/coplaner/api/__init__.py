"""HTTP API layer of Co-Planer.

    server.py (FastAPI, repo root)  ->  api.service  ->  calc / catalog / core
                                    ->  ingestion (knowledge base, repo root)

* schemas  - strict Pydantic v2 request/response models (the API contract).
* service  - plain functions: schema in, schema out. No web framework here,
             so the same code runs in tests, the CLI and the server.
* settings - configuration from environment variables / .env.

Requires `pydantic>=2`. The calculation core itself stays dependency-free.
"""

API_VERSION = "v1"
