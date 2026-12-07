"""Detección de rostros con YuNet (OpenCV Zoo, MIT)."""
from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

MODEL_FILE = "face_detection_yunet_2023mar.onnx"


@dataclass(frozen=True)
class Face:
    """Un rostro detectado. `raw` es la fila de YuNet (15 floats) que SFace usa para alinear."""

    raw: np.ndarray

    @property
    def score(self) -> float:
        return float(self.raw[14])

    @property
    def box(self) -> tuple[float, float, float, float]:
        x, y, w, h = (float(v) for v in self.raw[:4])
        return x, y, w, h

    @property
    def area(self) -> float:
        return max(self.raw[2], 0.0) * max(self.raw[3], 0.0)


class FaceDetector:
    name = "yunet"

    def __init__(self, models_dir: Path, score_threshold: float = 0.7,
                 nms_threshold: float = 0.3, top_k: int = 50) -> None:
        path = models_dir / MODEL_FILE
        if not path.is_file():
            raise FileNotFoundError(f"Modelo de detección no encontrado: {path}")
        self._model = cv2.FaceDetectorYN.create(str(path), "", (320, 320),
                                                score_threshold, nms_threshold, top_k)
        # FaceDetectorYN guarda estado (tamaño de entrada): no es thread-safe.
        self._lock = threading.Lock()

    def detect(self, bgr: np.ndarray) -> list[Face]:
        """Devuelve los rostros ordenados por score descendente."""
        h, w = bgr.shape[:2]
        with self._lock:
            self._model.setInputSize((w, h))
            _, faces = self._model.detect(bgr)
        if faces is None:
            return []
        result = [Face(raw=row.astype(np.float32).copy()) for row in faces]
        result.sort(key=lambda f: f.score, reverse=True)
        return result
