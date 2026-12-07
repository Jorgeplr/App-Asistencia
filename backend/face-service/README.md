# face-service

Microservicio interno (FastAPI) que analiza una foto de rostro: detecta la cara, mide la
calidad, estima si es un ataque de presentación (foto/pantalla) y devuelve un embedding
facial de 128 floats normalizado L2. **No guarda nada** (sin base de datos, sin disco, no
registra imágenes). Solo lo llama la API Rails. Contrato: `docs/api/CONTRATO-API.md` §1.

| Endpoint | Descripción |
|---|---|
| `GET /health` | Estado y modelos cargados (sin autenticación). |
| `POST /analyze` | multipart, campo `image` (JPEG/PNG, máx 5 MB). Header `X-Internal-Key`. |

Errores `{ "error", "message" }`: `401 unauthorized`, `413 image_too_large`,
`415 unsupported_image`, `422 no_face`, `422 multiple_faces`; además
`400 invalid_request` (falta el campo `image` / no es multipart) y
`503 server_misconfigured` (`INTERNAL_API_KEY` vacía).

Flujo de `/analyze`: decodifica con Pillow aplicando la orientación EXIF → reduce el lado mayor
a 1280 px → YuNet detecta → si hay más de un rostro con score ≥ 0.8 devuelve `multiple_faces`
→ SFace alinea (`alignCrop`) y extrae el embedding → calidad y anti-spoofing sobre el rostro.
La `box` se devuelve en píxeles de la imagen original ya orientada.

## Ejecutar (Docker)

Desde la raíz del repo (necesita `INTERNAL_API_KEY` en `.env`):

```bash
docker compose up -d --build face-service
curl http://localhost:8000/health
curl -H "X-Internal-Key: $INTERNAL_API_KEY" -F image=@face-service/tests/fixtures/obama_2012.jpg http://localhost:8000/analyze
```

Los modelos se descargan/convierten durante el `docker build` (con SHA-256 verificado).

## Tests (Docker)

```bash
docker build --target test -t face-service-test ./face-service
docker run --rm face-service-test
```

Calibrar umbrales con fotos reales (no las subas a git; `tests/fixtures/private/` está ignorado):

```bash
docker run --rm -v "$PWD/fotos:/data:ro" face-service-test python scripts/compare.py /data/a.jpg /data/b.jpg
```

## Desarrollo local (opcional)

```bash
cd backend/face-service
python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
python scripts/download_models.py                   # YuNet + SFace en ./models
docker build --target models-export --output type=local,dest=./models .   # + MiniFASNet (requiere torch, se hace en Docker)
INTERNAL_API_KEY=dev uvicorn app.main:app --reload
```

Sin los ONNX de MiniFASNet el servicio arranca igual, pero `spoof_score` es `null` y
`/health` muestra `"antispoof": null`.

## Umbrales (variables de entorno, calibrar con datos reales)

| Variable | Defecto | Uso |
|---|---|---|
| `DET_MIN_SCORE` | 0.7 | score mínimo de YuNet para aceptar un rostro |
| `MULTI_FACE_SCORE` | 0.8 | un 2º rostro con score ≥ este valor → `multiple_faces` |
| `MAX_SIDE` | 1280 | lado mayor tras reducir |
| `QUALITY_BLUR_MIN` | 40 | varianza del Laplaciano (recorte 160×160, contraste normalizado) → `blurry` |
| `QUALITY_BRIGHTNESS_MIN` / `MAX` | 60 / 200 | media de gris del rostro → `too_dark` / `too_bright` |
| `QUALITY_FACE_RATIO_MIN` | 0.03 | área caja / área imagen → `face_too_small` |
| `QUALITY_FACE_MIN_PX` | 80 | lado menor de la caja (px, imagen reducida) → `face_too_small` |

En Rails: `FACE_MATCH_THRESHOLD=0.363` (coseno SFace, valor de OpenCV) y
`FACE_SPOOF_THRESHOLD=0.5` (`spoof_score = 1 − P(real)`, promedio de dos modelos MiniFASNet).
Referencia con las fotos de prueba: misma persona en fotos distintas ≈ 0.77; personas
distintas ≈ 0.13–0.23.

## Modelos y licencias

| Modelo | Origen | Licencia |
|---|---|---|
| YuNet `face_detection_yunet_2023mar.onnx` | [opencv/opencv_zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) | MIT |
| SFace `face_recognition_sface_2021dec.onnx` | [opencv/opencv_zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) | Apache-2.0 |
| MiniFASNetV2 (escala 2.7) y MiniFASNetV1SE (escala 4.0), 80×80 | [minivision-ai/Silent-Face-Anti-Spoofing](https://github.com/minivision-ai/Silent-Face-Anti-Spoofing) — `.pth` oficiales convertidos a ONNX en el build | Apache-2.0 |

No se usan modelos de InsightFace (licencia no comercial). Fotos de prueba: ver
`tests/fixtures/SOURCES.md`.
