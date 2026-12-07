#!/usr/bin/env python3
"""Compara dos fotos y muestra similitud coseno, spoof_score y calidad (para calibrar umbrales).

Uso (local, con modelos en backend/face-service/models):
    python scripts/compare.py a.jpg b.jpg [--match 0.363]

Uso en Docker (imagen de test, montando las fotos en /data):
    docker run --rm -v "$PWD/fotos:/data:ro" face-service-test python scripts/compare.py /data/a.jpg /data/b.jpg
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import errors  # noqa: E402
from app.antispoof import AntiSpoof  # noqa: E402
from app.config import load_settings  # noqa: E402
from app.detector import FaceDetector  # noqa: E402
from app.imaging import decode  # noqa: E402
from app.quality import assess  # noqa: E402
from app.recognizer import FaceRecognizer, cosine  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("a", type=Path)
    parser.add_argument("b", type=Path)
    parser.add_argument("--match", type=float, default=0.363, help="umbral FACE_MATCH_THRESHOLD")
    args = parser.parse_args()

    s = load_settings()
    detector = FaceDetector(s.models_dir, score_threshold=s.det_min_score)
    recognizer = FaceRecognizer(s.models_dir)
    antispoof = AntiSpoof(s.models_dir)

    embeddings = []
    for path in (args.a, args.b):
        try:
            img = decode(path.read_bytes(), s.max_side, s.max_image_pixels)
        except errors.ServiceError as exc:
            print(f"{path}: {exc.code} - {exc.message}")
            return 2
        faces = detector.detect(img.bgr)
        strong = [f for f in faces if f.score >= s.multi_face_score]
        if not faces:
            print(f"{path}: no_face")
            return 2
        face = faces[0]
        q = assess(img.bgr, face.box, s)
        spoof = antispoof.score(img.bgr, face.box)
        print(f"{path}: rostros={len(faces)} (fuertes={len(strong)}) det_score={face.score:.3f} "
              f"spoof_score={'null' if spoof is None else f'{spoof:.3f}'} calidad={q.to_dict()}")
        embeddings.append(recognizer.embed(img.bgr, face))

    sim = cosine(*embeddings)
    verdict = "COINCIDE" if sim >= args.match else "NO coincide"
    print(f"similitud coseno = {sim:.4f}  (umbral {args.match}) -> {verdict}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
