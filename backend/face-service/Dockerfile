# syntax=docker/dockerfile:1
ARG PYTHON_IMAGE=python:3.12-slim

# ---------------------------------------------------------------------------
# 1) YuNet + SFace desde OpenCV Zoo (commit fijo, SHA-256 verificado)
# ---------------------------------------------------------------------------
FROM ${PYTHON_IMAGE} AS models
WORKDIR /build
COPY scripts/download_models.py ./
RUN python download_models.py --dest /models

# ---------------------------------------------------------------------------
# 2) Etapa desechable: convierte MiniFASNet (.pth oficial, Apache-2.0) a ONNX.
#    torch solo vive aquí; nunca llega a la imagen final.
# ---------------------------------------------------------------------------
FROM ${PYTHON_IMAGE} AS antispoof-convert
WORKDIR /build
COPY requirements-convert.txt ./
RUN pip install --no-cache-dir --disable-pip-version-check \
      --index-url https://download.pytorch.org/whl/cpu \
      --extra-index-url https://pypi.org/simple \
      -r requirements-convert.txt
COPY scripts/convert_antispoof.py ./
RUN python convert_antispoof.py --dest /models

# Exportar solo los modelos:  docker build --target models-export --output type=local,dest=./models .
FROM scratch AS models-export
COPY --from=models /models/ /
COPY --from=antispoof-convert /models/ /

# ---------------------------------------------------------------------------
# 3) Runtime
# ---------------------------------------------------------------------------
FROM ${PYTHON_IMAGE} AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    MODELS_DIR=/app/models \
    ORT_DISABLE_TELEMETRY=1
RUN groupadd --system app && useradd --system --gid app --no-create-home --home-dir /app app
WORKDIR /app
COPY requirements.txt ./
RUN pip install -r requirements.txt
COPY --from=models-export / /app/models/
COPY app ./app
USER app
EXPOSE 8000

# ---------------------------------------------------------------------------
# 4) Tests:  docker build --target test -t face-service-test . && docker run --rm face-service-test
# ---------------------------------------------------------------------------
FROM runtime AS test
USER root
COPY requirements-dev.txt ./
RUN pip install -r requirements-dev.txt
COPY pytest.ini ./
COPY tests ./tests
COPY scripts ./scripts
USER app
ENV PYTHONDONTWRITEBYTECODE=1
CMD ["python", "-m", "pytest", "-q", "-p", "no:cacheprovider"]

# ---------------------------------------------------------------------------
# 5) Imagen final (target por defecto, la usa docker compose)
# ---------------------------------------------------------------------------
FROM runtime AS production
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-server-header"]
