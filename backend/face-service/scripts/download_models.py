#!/usr/bin/env python3
"""Descarga los modelos ONNX de OpenCV Zoo (YuNet + SFace) verificando SHA-256.

Uso:
    python scripts/download_models.py [--dest models]

Solo usa la librería estándar (se ejecuta también en el Dockerfile).
El modelo anti-spoofing (MiniFASNet) se genera aparte con
scripts/convert_antispoof.py (requiere torch); ver README.
"""
from __future__ import annotations

import argparse
import hashlib
import sys
import urllib.request
from pathlib import Path

# Commit fijo de opencv/opencv_zoo para builds reproducibles.
OPENCV_ZOO_COMMIT = "48b10fa505aeb51fbd127fc60a5c660040e823b7"
BASE = f"https://media.githubusercontent.com/media/opencv/opencv_zoo/{OPENCV_ZOO_COMMIT}/models"

MODELS = {
    # YuNet (MIT) - detector de rostros con 5 landmarks
    "face_detection_yunet_2023mar.onnx": (
        f"{BASE}/face_detection_yunet/face_detection_yunet_2023mar.onnx",
        "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
    ),
    # SFace (Apache-2.0) - embedding facial de 128 dimensiones
    "face_recognition_sface_2021dec.onnx": (
        f"{BASE}/face_recognition_sface/face_recognition_sface_2021dec.onnx",
        "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79",
    ),
}


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url: str, dest: Path, expected_sha: str) -> None:
    if dest.exists() and sha256_of(dest) == expected_sha:
        print(f"[ok] {dest.name} ya existe")
        return
    tmp = dest.with_suffix(dest.suffix + ".part")
    print(f"[..] descargando {dest.name}")
    req = urllib.request.Request(url, headers={"User-Agent": "face-service-model-fetch/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, tmp.open("wb") as out:
        while chunk := resp.read(1 << 20):
            out.write(chunk)
    actual = sha256_of(tmp)
    if actual != expected_sha:
        tmp.unlink(missing_ok=True)
        raise SystemExit(f"SHA-256 no coincide para {dest.name}: {actual} != {expected_sha}")
    tmp.replace(dest)
    print(f"[ok] {dest.name}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    default_dest = Path(__file__).resolve().parents[1] / "models"
    parser.add_argument("--dest", type=Path, default=default_dest)
    args = parser.parse_args()
    args.dest.mkdir(parents=True, exist_ok=True)
    for name, (url, sha) in MODELS.items():
        download(url, args.dest / name, sha)
    return 0


if __name__ == "__main__":
    sys.exit(main())
