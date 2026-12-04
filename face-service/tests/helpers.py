from __future__ import annotations

import io
from pathlib import Path

import cv2
import numpy as np

FIXTURES = Path(__file__).parent / "fixtures"


def fixture_bytes(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()


def fixture_bgr(name: str) -> np.ndarray:
    img = cv2.imread(str(FIXTURES / name))
    assert img is not None, name
    return img


def encode(bgr: np.ndarray, ext: str = ".jpg") -> bytes:
    ok, buf = cv2.imencode(ext, bgr)
    assert ok
    return buf.tobytes()


def analyze(client, headers, data: bytes, filename: str = "foto.jpg", content_type: str = "image/jpeg"):
    return client.post("/analyze", headers=headers, files={"image": (filename, io.BytesIO(data), content_type)})


def embedding_of(client, headers, data: bytes) -> np.ndarray:
    r = analyze(client, headers, data)
    assert r.status_code == 200, r.text
    return np.asarray(r.json()["embedding"], dtype=np.float64)


def cosine(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))
