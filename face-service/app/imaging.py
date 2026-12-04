"""Decodificación segura de imágenes (JPEG/PNG) con orientación EXIF y reducción de tamaño."""
from __future__ import annotations

import io
from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from . import errors

ALLOWED_FORMATS = {"JPEG", "PNG", "MPO"}  # MPO = JPEG multi-imagen de algunas cámaras


@dataclass
class DecodedImage:
    bgr: np.ndarray        # imagen de trabajo (posiblemente reducida), BGR uint8
    scale: float           # tamaño_trabajo / tamaño_original (<= 1)
    orig_width: int        # dimensiones tras aplicar la orientación EXIF
    orig_height: int


def decode(data: bytes, max_side: int, max_pixels: int) -> DecodedImage:
    try:
        img = Image.open(io.BytesIO(data))
        if img.format not in ALLOWED_FORMATS:
            raise errors.unsupported_image()
        w, h = img.size
        if w <= 0 or h <= 0:
            raise errors.unsupported_image()
        if w * h > max_pixels:
            raise errors.ServiceError(413, "image_too_large",
                                      "La imagen tiene demasiados píxeles para ser procesada.")
        img.load()
        # Los teléfonos guardan la foto "girada" y marcan la orientación en EXIF.
        img = ImageOps.exif_transpose(img)
        rgb = np.asarray(img.convert("RGB"))
    except errors.ServiceError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise errors.unsupported_image() from None

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    oh, ow = bgr.shape[:2]
    scale = 1.0
    longest = max(oh, ow)
    if longest > max_side:
        scale = max_side / float(longest)
        bgr = cv2.resize(bgr, (max(1, round(ow * scale)), max(1, round(oh * scale))),
                         interpolation=cv2.INTER_AREA)
    return DecodedImage(bgr=np.ascontiguousarray(bgr), scale=scale, orig_width=ow, orig_height=oh)
