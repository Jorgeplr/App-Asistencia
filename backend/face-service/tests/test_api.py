from __future__ import annotations

import dataclasses
import io

import cv2
import numpy as np
import pytest
from PIL import Image

from app.main import app

from .helpers import analyze, cosine, embedding_of, encode, fixture_bgr, fixture_bytes

MATCH_THRESHOLD = 0.363  # FACE_MATCH_THRESHOLD por defecto (SFace)


# ---------- /health ----------

def test_health_no_requiere_clave(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {
        "status": "ok",
        "models": {"detector": "yunet", "recognizer": "sface", "antispoof": "minifasnet"},
    }


# ---------- autenticación ----------

def test_sin_clave_401(client):
    r = analyze(client, {}, fixture_bytes("obama_2012.jpg"))
    assert r.status_code == 401
    assert r.json()["error"] == "unauthorized"
    assert r.json()["message"]


def test_clave_invalida_401(client):
    r = analyze(client, {"X-Internal-Key": "otra-clave"}, fixture_bytes("obama_2012.jpg"))
    assert r.status_code == 401
    assert r.json()["error"] == "unauthorized"


def test_clave_no_configurada_503(client, auth):
    original = app.state.settings
    app.state.settings = dataclasses.replace(original, internal_api_key="")
    try:
        r = analyze(client, auth, fixture_bytes("obama_2012.jpg"))
    finally:
        app.state.settings = original
    assert r.status_code == 503
    assert r.json()["error"] == "server_misconfigured"


# ---------- validación de entrada ----------

def test_no_imagen_415(client, auth):
    r = analyze(client, auth, b"esto no es una imagen", "nota.txt", "text/plain")
    assert r.status_code == 415
    assert r.json()["error"] == "unsupported_image"


def test_imagen_truncada_415(client, auth):
    data = fixture_bytes("obama_2012.jpg")
    r = analyze(client, auth, data[: len(data) // 3])
    assert r.status_code == 415


def test_formato_no_permitido_415(client, auth):
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), "white").save(buf, "GIF")
    r = analyze(client, auth, buf.getvalue(), "a.gif", "image/gif")
    assert r.status_code == 415


def test_imagen_mayor_5mb_413(client, auth):
    r = analyze(client, auth, b"\xff\xd8" + b"0" * (5 * 1024 * 1024 + 10))
    assert r.status_code == 413
    assert r.json()["error"] == "image_too_large"


def test_falta_campo_image_400(client, auth):
    r = client.post("/analyze", headers=auth, files={"otro": ("a.jpg", b"x", "image/jpeg")})
    assert r.status_code == 400
    assert r.json()["error"] == "invalid_request"


# ---------- detección ----------

def test_imagen_vacia_no_face(client, auth):
    blank = np.full((480, 640, 3), 200, dtype=np.uint8)
    r = analyze(client, auth, encode(blank, ".png"), "blank.png", "image/png")
    assert r.status_code == 422
    assert r.json()["error"] == "no_face"


def test_dos_rostros_multiple_faces(client, auth):
    a, b = fixture_bgr("obama_2012.jpg"), fixture_bgr("biden_2021.jpg")
    h = max(a.shape[0], b.shape[0])
    pad = lambda im: cv2.copyMakeBorder(im, 0, h - im.shape[0], 0, 0, cv2.BORDER_CONSTANT)  # noqa: E731
    both = np.hstack([pad(a), pad(b)])
    r = analyze(client, auth, encode(both))
    assert r.status_code == 422
    assert r.json()["error"] == "multiple_faces"


# ---------- respuesta OK ----------

def test_analyze_ok_forma_del_contrato(client, auth):
    r = analyze(client, auth, fixture_bytes("obama_2009.jpg"))
    assert r.status_code == 200, r.text
    body = r.json()
    assert set(body) == {"faces", "embedding", "det_score", "spoof_score", "box", "quality"}
    assert body["faces"] == 1
    assert 0.0 <= body["det_score"] <= 1.0
    assert set(body["box"]) == {"x", "y", "w", "h"}
    assert all(isinstance(v, int) for v in body["box"].values())
    assert body["box"]["w"] > 0 and body["box"]["h"] > 0
    q = body["quality"]
    assert set(q) == {"blur", "brightness", "face_ratio", "ok", "issues"}
    assert q["ok"] is True and q["issues"] == []
    assert 0 < q["face_ratio"] < 1


def test_png_aceptado(client, auth):
    data = encode(fixture_bgr("obama_2012.jpg"), ".png")
    r = analyze(client, auth, data, "foto.png", "image/png")
    assert r.status_code == 200, r.text


def test_embedding_128_normalizado(client, auth):
    emb = embedding_of(client, auth, fixture_bytes("obama_2012.jpg"))
    assert emb.shape == (128,)
    assert np.linalg.norm(emb) == pytest.approx(1.0, abs=1e-3)


def test_spoof_score_en_rango(client, auth):
    body = analyze(client, auth, fixture_bytes("obama_2012.jpg")).json()
    assert body["spoof_score"] is not None
    assert 0.0 <= body["spoof_score"] <= 1.0


# ---------- reconocimiento ----------

def test_misma_cara_copia_modificada(client, auth):
    original = fixture_bgr("obama_2012.jpg")
    modified = cv2.convertScaleAbs(original, alpha=1.1, beta=20)
    modified = cv2.resize(modified, None, fx=0.8, fy=0.8, interpolation=cv2.INTER_AREA)
    a = embedding_of(client, auth, encode(original))
    b = embedding_of(client, auth, encode(modified))
    assert cosine(a, b) > MATCH_THRESHOLD
    assert float(np.dot(a, b)) > 0.8


def test_misma_persona_fotos_distintas(client, auth):
    a = embedding_of(client, auth, fixture_bytes("obama_2012.jpg"))
    b = embedding_of(client, auth, fixture_bytes("obama_2009.jpg"))
    assert cosine(a, b) > MATCH_THRESHOLD


@pytest.mark.parametrize("other", ["biden_2021.jpg"])
def test_personas_distintas(client, auth, other):
    for ref in ("obama_2012.jpg", "obama_2009.jpg"):
        a = embedding_of(client, auth, fixture_bytes(ref))
        b = embedding_of(client, auth, fixture_bytes(other))
        assert cosine(a, b) < MATCH_THRESHOLD


# ---------- EXIF y tamaño ----------

def test_respeta_orientacion_exif(client, auth):
    upright = Image.open(io.BytesIO(fixture_bytes("obama_2012.jpg"))).convert("RGB")
    stored = upright.transpose(Image.Transpose.ROTATE_90)  # como lo guarda un teléfono
    exif = Image.Exif()
    exif[0x0112] = 6  # Orientation: rotar 90° horario para mostrar
    buf = io.BytesIO()
    stored.save(buf, "JPEG", quality=92, exif=exif)

    r = analyze(client, auth, buf.getvalue())
    assert r.status_code == 200, r.text
    body = r.json()
    ref = embedding_of(client, auth, fixture_bytes("obama_2012.jpg"))
    assert float(np.dot(ref, np.asarray(body["embedding"]))) > 0.8
    # la caja está en coordenadas de la imagen ya orientada (480 de ancho)
    assert body["box"]["x"] + body["box"]["w"] <= upright.width


def test_imagen_grande_se_reduce_y_caja_en_coordenadas_originales(client, auth):
    small = fixture_bgr("obama_2009.jpg")
    big = cv2.resize(small, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC)  # 1920x2616
    rs = analyze(client, auth, encode(small)).json()
    rb = analyze(client, auth, encode(big)).json()
    assert rb["box"]["w"] == pytest.approx(rs["box"]["w"] * 4, rel=0.1)
    assert rb["box"]["x"] == pytest.approx(rs["box"]["x"] * 4, rel=0.1)
    assert float(np.dot(rs["embedding"], rb["embedding"])) > 0.8


# ---------- calidad ----------

def test_calidad_borrosa(client, auth):
    blurred = cv2.GaussianBlur(fixture_bgr("obama_2012.jpg"), (0, 0), 4)
    q = analyze(client, auth, encode(blurred)).json()["quality"]
    assert "blurry" in q["issues"] and q["ok"] is False


def test_calidad_oscura(client, auth):
    dark = cv2.convertScaleAbs(fixture_bgr("obama_2012.jpg"), alpha=0.25)
    q = analyze(client, auth, encode(dark)).json()["quality"]
    assert "too_dark" in q["issues"]


def test_calidad_muy_clara(client, auth):
    bright = cv2.convertScaleAbs(fixture_bgr("obama_2009.jpg"), alpha=1.0, beta=150)
    q = analyze(client, auth, encode(bright)).json()["quality"]
    assert "too_bright" in q["issues"]


def test_calidad_rostro_pequeno(client, auth):
    im = fixture_bgr("obama_2009.jpg")
    tiny = cv2.resize(im, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    canvas = cv2.copyMakeBorder(tiny, 450, 450, 360, 360, cv2.BORDER_CONSTANT, value=(128, 128, 128))
    q = analyze(client, auth, encode(canvas)).json()["quality"]
    assert "face_too_small" in q["issues"]
