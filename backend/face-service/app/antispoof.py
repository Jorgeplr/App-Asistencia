"""Anti-spoofing pasivo con MiniFASNet (minivision-ai/Silent-Face-Anti-Spoofing, Apache-2.0).

Los .pth oficiales se convierten a ONNX en una etapa desechable del Dockerfile
(scripts/convert_antispoof.py). Aquí solo se usa onnxruntime.

Preprocesado idéntico al repo original:
  * recorte centrado en la caja del rostro, ampliada `scale` veces (2.7 para MiniFASNetV2,
    4.0 para MiniFASNetV1SE) y desplazada para no salir de la imagen;
  * redimensionado a 80x80, BGR, float32 en rango 0..255 (sin normalizar), NCHW;
  * salida de 3 clases -> softmax; la clase 1 es "rostro real".

spoof_score = 1 - P(real) promediado entre los modelos disponibles (0 = real, 1 = ataque).
Si no hay modelos, `available` es False y `score()` devuelve None.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

log = logging.getLogger(__name__)

# archivo ONNX -> factor de escala del recorte
MODEL_SPECS: dict[str, float] = {
    "minifasnet_v2_80x80_scale2.7.onnx": 2.7,
    "minifasnet_v1se_80x80_scale4.0.onnx": 4.0,
}
REAL_CLASS = 1


@dataclass
class _Model:
    name: str
    session: object
    input_name: str
    scale: float
    width: int
    height: int


def crop_box(src_w: int, src_h: int, box: tuple[float, float, float, float],
             scale: float) -> tuple[int, int, int, int]:
    """Port de CropImage._get_new_box: devuelve (x1, y1, x2, y2) inclusivos."""
    x, y, box_w, box_h = box
    box_w = max(box_w, 1.0)
    box_h = max(box_h, 1.0)
    scale = min((src_h - 1) / box_h, min((src_w - 1) / box_w, scale))
    new_w, new_h = box_w * scale, box_h * scale
    cx, cy = box_w / 2 + x, box_h / 2 + y
    x1, y1 = cx - new_w / 2, cy - new_h / 2
    x2, y2 = cx + new_w / 2, cy + new_h / 2
    if x1 < 0:
        x2 -= x1
        x1 = 0
    if y1 < 0:
        y2 -= y1
        y1 = 0
    if x2 > src_w - 1:
        x1 -= x2 - src_w + 1
        x2 = src_w - 1
    if y2 > src_h - 1:
        y1 -= y2 - src_h + 1
        y2 = src_h - 1
    return max(int(x1), 0), max(int(y1), 0), int(x2), int(y2)


class AntiSpoof:
    """Interfaz enchufable: cualquier implementación debe exponer `name`, `available` y `score()`."""

    name = "minifasnet"

    def __init__(self, models_dir: Path, specs: dict[str, float] | None = None) -> None:
        self._models: list[_Model] = []
        specs = MODEL_SPECS if specs is None else specs
        try:
            import onnxruntime as ort
        except ImportError:  # pragma: no cover
            log.warning("onnxruntime no disponible: anti-spoofing desactivado")
            return
        opts = ort.SessionOptions()
        opts.log_severity_level = 3
        for filename, scale in specs.items():
            path = models_dir / filename
            if not path.is_file():
                log.warning("Modelo anti-spoofing no encontrado: %s", path)
                continue
            sess = ort.InferenceSession(str(path), sess_options=opts, providers=["CPUExecutionProvider"])
            inp = sess.get_inputs()[0]
            _, _, h, w = inp.shape
            self._models.append(_Model(filename, sess, inp.name, scale, int(w), int(h)))
        if not self._models:
            log.warning("Sin modelos anti-spoofing: spoof_score será null")

    @property
    def available(self) -> bool:
        return bool(self._models)

    def score(self, bgr: np.ndarray, box: tuple[float, float, float, float]) -> float | None:
        if not self._models:
            return None
        src_h, src_w = bgr.shape[:2]
        p_real = []
        for m in self._models:
            x1, y1, x2, y2 = crop_box(src_w, src_h, box, m.scale)
            patch = bgr[y1:y2 + 1, x1:x2 + 1]
            if patch.size == 0:
                continue
            patch = cv2.resize(patch, (m.width, m.height))
            tensor = patch.astype(np.float32).transpose(2, 0, 1)[None]  # 1x3xHxW, 0..255
            logits = m.session.run(None, {m.input_name: tensor})[0][0].astype(np.float64)
            exp = np.exp(logits - logits.max())
            probs = exp / exp.sum()
            p_real.append(float(probs[REAL_CLASS]))
        if not p_real:
            return None
        return float(np.clip(1.0 - float(np.mean(p_real)), 0.0, 1.0))
