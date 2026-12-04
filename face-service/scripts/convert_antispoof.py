#!/usr/bin/env python3
"""Convierte los pesos oficiales MiniFASNet (.pth) de minivision-ai/Silent-Face-Anti-Spoofing
(Apache-2.0) a ONNX.

Requiere torch + onnxruntime (ver requirements-convert.txt). Se ejecuta en una etapa
desechable del Dockerfile; torch NUNCA entra en la imagen final.

Uso:
    python scripts/convert_antispoof.py [--dest models]
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import sys
import tempfile
import urllib.request
from collections import OrderedDict
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch

# Commit fijo del repositorio oficial (licencia Apache-2.0).
REPO_COMMIT = "b6d5f04ad78778917853b25c778acef6d5626d15"
RAW = f"https://raw.githubusercontent.com/minivision-ai/Silent-Face-Anti-Spoofing/{REPO_COMMIT}"

MODEL_DEF = (f"{RAW}/src/model_lib/MiniFASNet.py",
             "e498c4ec5e1ddfaba62b941a126c19d65aa564999f3309661fe43ee8bf38acd7")

# nombre ONNX de salida -> (url .pth, sha256, constructor, alto, ancho)
WEIGHTS = {
    "minifasnet_v2_80x80_scale2.7.onnx": (
        f"{RAW}/resources/anti_spoof_models/2.7_80x80_MiniFASNetV2.pth",
        "a5eb02e1843f19b5386b953cc4c9f011c3f985d0ee2bb9819eea9a142099bec0",
        "MiniFASNetV2", 80, 80,
    ),
    "minifasnet_v1se_80x80_scale4.0.onnx": (
        f"{RAW}/resources/anti_spoof_models/4_0_0_80x80_MiniFASNetV1SE.pth",
        "84ee1d37d96894d5e82de5a57df044ef80a58be2b218b5ed7cdfd875ec2f5990",
        "MiniFASNetV1SE", 80, 80,
    ),
}


def fetch(url: str, dest: Path, expected_sha: str) -> Path:
    req = urllib.request.Request(url, headers={"User-Agent": "face-service-model-fetch/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    actual = hashlib.sha256(data).hexdigest()
    if actual != expected_sha:
        raise SystemExit(f"SHA-256 no coincide para {url}: {actual}")
    dest.write_bytes(data)
    return dest


def load_module(path: Path):
    spec = importlib.util.spec_from_file_location("minifasnet_def", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def get_kernel(h: int, w: int) -> tuple[int, int]:
    # igual que src/utility.py del repo original
    return ((h + 15) // 16, (w + 15) // 16)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dest", type=Path, default=Path(__file__).resolve().parents[1] / "models")
    args = parser.parse_args()
    args.dest.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        tmpdir = Path(tmp)
        lib = load_module(fetch(MODEL_DEF[0], tmpdir / "MiniFASNet.py", MODEL_DEF[1]))

        for out_name, (url, sha, ctor, h, w) in WEIGHTS.items():
            pth = fetch(url, tmpdir / Path(url).name, sha)
            model = getattr(lib, ctor)(conv6_kernel=get_kernel(h, w))
            state = torch.load(pth, map_location="cpu", weights_only=True)
            state = OrderedDict((k[7:] if k.startswith("module.") else k, v) for k, v in state.items())
            model.load_state_dict(state)
            model.eval()

            dummy = torch.rand(1, 3, h, w) * 255.0
            out_path = args.dest / out_name
            torch.onnx.export(
                model, dummy, str(out_path),
                input_names=["input"], output_names=["logits"],
                opset_version=13, do_constant_folding=True,
            )

            # Verificación: ONNX Runtime debe reproducir la salida de PyTorch.
            sess = ort.InferenceSession(str(out_path), providers=["CPUExecutionProvider"])
            x = (np.random.default_rng(0).random((1, 3, h, w), dtype=np.float32) * 255.0)
            with torch.no_grad():
                ref = model(torch.from_numpy(x)).numpy()
            got = sess.run(None, {"input": x})[0]
            if not np.allclose(ref, got, atol=1e-3, rtol=1e-3):
                raise SystemExit(f"{out_name}: salida ONNX difiere de PyTorch (max {np.abs(ref - got).max()})")
            print(f"[ok] {out_name} (salida {got.shape}, max diff {np.abs(ref - got).max():.2e})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
