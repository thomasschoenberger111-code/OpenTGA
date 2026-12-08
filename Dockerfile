# Co-Planer API for a home server. Data and .env stay outside the image.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 ANONYMIZED_TELEMETRY=False \
    COPLANER_DATA_DIR=/app/data
RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-deu tesseract-ocr-eng poppler-utils \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY pyproject.toml server.py API_CONTRACT.md ./
COPY src ./src
COPY ingestion ./ingestion

RUN useradd -m -u 1000 coplaner && mkdir -p /app/data && chown -R coplaner /app/data
USER coplaner
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD python -c "import urllib.request,sys; sys.exit(urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=4).status != 200)"
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
