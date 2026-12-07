"""Embedding facial con SFace (OpenCV Zoo, Apache-2.0): vector de 128 floats normalizado L2."""
from __future__ import annotations

import threading
from pathlib import Path

import cv2
import numpy as np

from .detector import Face

MODEL_FILE = "face_recognition_sface_2021dec.onnx"
EMBEDDING_SIZE = 128


class FaceRecognizer:
    name = "sface"

    def __init__(self, models_dir: Path) -> None:
        path = models_dir / MODEL_FILE
        if not path.is_file():
            raise FileNotFoundError(f"Modelo de reconocimiento no encontrado: {path}")
        self._model = cv2.FaceRecognizerSF.create(str(path), "")
        self._lock = threading.Lock()

    def embed(self, bgr: np.ndarray, face: Face) -> np.ndarray:
        """Alinea con los 5 landmarks de YuNet (alignCrop, 112x112) y extrae el embedding."""
        with self._lock:
            aligned = self._model.alignCrop(bgr, face.raw)
            feature = self._model.feature(aligned)
        vec = np.asarray(feature, dtype=np.float32).reshape(-1)
        norm = float(np.linalg.norm(vec))
        if norm == 0.0 or not np.isfinite(norm):
            raise ValueError("Embedding inválido")
        return vec / norm


def cosine(a: np.ndarray, b: np.ndarray) -> float:
    """Similitud coseno (con vectores L2-normalizados es el producto punto)."""
    a = np.asarray(a, dtype=np.float32).reshape(-1)
    b = np.asarray(b, dtype=np.float32).reshape(-1)
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))
