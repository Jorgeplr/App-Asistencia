"""Métricas de calidad sobre el recorte del rostro."""
from __future__ import annotations

from dataclasses import dataclass, field

import cv2
import numpy as np

from .config import Settings

# El recorte se normaliza a este tamaño (y en contraste) antes de medir nitidez, para que
# la varianza del Laplaciano no dependa de la resolución ni de la iluminación de la foto.
BLUR_SIZE = 160


@dataclass
class Quality:
    blur: float
    brightness: float
    face_ratio: float
    issues: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.issues

    def to_dict(self) -> dict:
        return {
            "blur": round(self.blur, 1),
            "brightness": round(self.brightness, 1),
            "face_ratio": round(self.face_ratio, 4),
            "ok": self.ok,
            "issues": list(self.issues),
        }


def face_crop(bgr: np.ndarray, box: tuple[float, float, float, float]) -> np.ndarray:
    h, w = bgr.shape[:2]
    x, y, bw, bh = box
    x1, y1 = max(int(round(x)), 0), max(int(round(y)), 0)
    x2, y2 = min(int(round(x + bw)), w), min(int(round(y + bh)), h)
    return bgr[y1:y2, x1:x2]


def assess(bgr: np.ndarray, box: tuple[float, float, float, float], settings: Settings) -> Quality:
    img_h, img_w = bgr.shape[:2]
    _, _, bw, bh = box
    face_ratio = float(max(bw, 0) * max(bh, 0)) / float(img_w * img_h)

    crop = face_crop(bgr, box)
    if crop.size == 0:
        return Quality(0.0, 0.0, face_ratio, ["face_too_small"])
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    brightness = float(gray.mean())
    norm = cv2.resize(gray, (BLUR_SIZE, BLUR_SIZE), interpolation=cv2.INTER_AREA)
    # Estirar contraste (percentiles 1-99) para que la nitidez no dependa de la iluminación.
    lo, hi = np.percentile(norm, (1, 99))
    if hi - lo >= 1:
        norm = np.clip((norm.astype(np.float32) - lo) * (255.0 / (hi - lo)), 0, 255)
    blur = float(cv2.Laplacian(norm, cv2.CV_64F).var())

    issues: list[str] = []
    if blur < settings.blur_min:
        issues.append("blurry")
    if brightness < settings.brightness_min:
        issues.append("too_dark")
    elif brightness > settings.brightness_max:
        issues.append("too_bright")
    if face_ratio < settings.face_ratio_min or min(bw, bh) < settings.face_min_px:
        issues.append("face_too_small")
    return Quality(blur, brightness, face_ratio, issues)
