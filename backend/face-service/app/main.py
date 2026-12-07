"""face-service: detección, calidad, anti-spoofing y embedding facial. Sin estado, no guarda imágenes."""
from __future__ import annotations

import hmac
import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from . import errors
from .antispoof import AntiSpoof
from .config import Settings, load_settings
from .detector import FaceDetector
from .imaging import decode
from .quality import assess
from .recognizer import FaceRecognizer

log = logging.getLogger("face_service")

# Margen para cabeceras/límites multipart por encima del tamaño máximo de la imagen.
MULTIPART_OVERHEAD = 64 * 1024

try:  # Mantener la subida en memoria (no escribir la imagen a disco temporal).
    from starlette.formparsers import MultiPartParser

    MultiPartParser.spool_max_size = 8 * 1024 * 1024
except Exception:  # pragma: no cover
    pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = load_settings()
    if not settings.internal_api_key:
        log.warning("INTERNAL_API_KEY vacía: /analyze responderá 503 server_misconfigured")
    app.state.settings = settings
    app.state.detector = FaceDetector(settings.models_dir, score_threshold=settings.det_min_score)
    app.state.recognizer = FaceRecognizer(settings.models_dir)
    app.state.antispoof = AntiSpoof(settings.models_dir)
    log.info("Modelos cargados (antispoof=%s)", app.state.antispoof.available)
    yield


app = FastAPI(title="face-service", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
errors.register_error_handlers(app)


def require_internal_key(request: Request) -> None:
    expected = request.app.state.settings.internal_api_key
    if not expected:
        raise errors.server_misconfigured()
    provided = request.headers.get("x-internal-key", "")
    if not hmac.compare_digest(provided.encode("utf-8"), expected.encode("utf-8")):
        raise errors.unauthorized()


@app.get("/health")
def health(request: Request) -> dict:
    antispoof: AntiSpoof = request.app.state.antispoof
    return {
        "status": "ok",
        "models": {
            "detector": request.app.state.detector.name,
            "recognizer": request.app.state.recognizer.name,
            "antispoof": antispoof.name if antispoof.available else None,
        },
    }


async def _read_image(request: Request, settings: Settings) -> bytes:
    limit = settings.max_image_bytes
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > limit + MULTIPART_OVERHEAD:
        raise errors.image_too_large(limit)

    if not request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
        raise errors.invalid_request("Se esperaba multipart/form-data con el campo 'image'.")
    try:
        form = await request.form(max_files=1, max_fields=10)
    except Exception:
        raise errors.invalid_request("Cuerpo multipart inválido.") from None
    try:
        upload = form.get("image")
        if not isinstance(upload, UploadFile):
            raise errors.invalid_request("Falta el archivo en el campo 'image'.")
        data = await upload.read(limit + 1)
    finally:
        await form.close()
    if len(data) > limit:
        raise errors.image_too_large(limit)
    if not data:
        raise errors.unsupported_image()
    return data


def _analyze(app_state, data: bytes) -> dict:
    settings: Settings = app_state.settings
    img = decode(data, settings.max_side, settings.max_image_pixels)

    faces = app_state.detector.detect(img.bgr)
    if not faces:
        raise errors.no_face()
    strong = [f for f in faces if f.score >= settings.multi_face_score]
    if len(strong) > 1:
        raise errors.multiple_faces()
    face = faces[0]  # el de mayor score

    embedding = app_state.recognizer.embed(img.bgr, face)
    quality = assess(img.bgr, face.box, settings)
    spoof = app_state.antispoof.score(img.bgr, face.box)

    # Caja en coordenadas de la imagen original (ya orientada según EXIF).
    x, y, w, h = face.box
    inv = 1.0 / img.scale
    x1 = min(max(round(x * inv), 0), img.orig_width)
    y1 = min(max(round(y * inv), 0), img.orig_height)
    x2 = min(max(round((x + w) * inv), 0), img.orig_width)
    y2 = min(max(round((y + h) * inv), 0), img.orig_height)

    return {
        "faces": 1,
        "embedding": [round(float(v), 6) for v in embedding],
        "det_score": round(face.score, 4),
        "spoof_score": None if spoof is None else round(spoof, 4),
        "box": {"x": x1, "y": y1, "w": x2 - x1, "h": y2 - y1},
        "quality": quality.to_dict(),
    }


@app.post("/analyze", dependencies=[Depends(require_internal_key)])
async def analyze(request: Request) -> dict:
    data = await _read_image(request, request.app.state.settings)
    return await run_in_threadpool(_analyze, request.app.state, data)
