"""Configuración por variables de entorno (sin dependencias extra)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

DEFAULT_MODELS_DIR = Path(__file__).resolve().parents[1] / "models"


def _float(name: str, default: float) -> float:
    raw = os.getenv(name, "").strip()
    return float(raw) if raw else default


def _int(name: str, default: int) -> int:
    raw = os.getenv(name, "").strip()
    return int(raw) if raw else default


@dataclass(frozen=True)
class Settings:
    internal_api_key: str
    models_dir: Path

    # Límites de entrada
    max_image_bytes: int          # 5 MB según contrato
    max_image_pixels: int         # protección contra "decompression bombs"
    max_side: int                 # se reduce el lado mayor antes de detectar

    # Detección
    det_min_score: float          # score mínimo para considerar un rostro
    multi_face_score: float       # score a partir del cual un 2º rostro cuenta como "multiple_faces"

    # Calidad (medida sobre el recorte del rostro)
    blur_min: float               # varianza del Laplaciano; menor => "blurry"
    brightness_min: float         # media de gris; menor => "too_dark"
    brightness_max: float         # mayor => "too_bright"
    face_ratio_min: float         # área caja / área imagen; menor => "face_too_small"
    face_min_px: int              # lado menor de la caja en px; menor => "face_too_small"


def load_settings() -> Settings:
    return Settings(
        internal_api_key=os.getenv("INTERNAL_API_KEY", "").strip(),
        models_dir=Path(os.getenv("MODELS_DIR", "").strip() or DEFAULT_MODELS_DIR),
        max_image_bytes=_int("MAX_IMAGE_BYTES", 5 * 1024 * 1024),
        max_image_pixels=_int("MAX_IMAGE_PIXELS", 40_000_000),
        max_side=_int("MAX_SIDE", 1280),
        det_min_score=_float("DET_MIN_SCORE", 0.7),
        multi_face_score=_float("MULTI_FACE_SCORE", 0.8),
        blur_min=_float("QUALITY_BLUR_MIN", 40.0),
        brightness_min=_float("QUALITY_BRIGHTNESS_MIN", 60.0),
        brightness_max=_float("QUALITY_BRIGHTNESS_MAX", 200.0),
        face_ratio_min=_float("QUALITY_FACE_RATIO_MIN", 0.03),
        face_min_px=_int("QUALITY_FACE_MIN_PX", 80),
    )
