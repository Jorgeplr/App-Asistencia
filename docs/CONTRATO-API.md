# Contrato entre componentes

Fuente de verdad para `face-service`, `api` (Rails) y `mobile` (Expo). Si cambias algo aquí, cambia los tres.

Convenciones: JSON en `snake_case`. Fechas ISO-8601 con zona (`2026-12-04T08:01:12-05:00`). Errores: `{ "error": "<codigo>", "message": "<texto en español>" }`.

---

## 1. face-service (interno, solo Rails lo llama)

Base: `FACE_SERVICE_URL` (en Docker `http://face-service:8000`). Header obligatorio `X-Internal-Key: <INTERNAL_API_KEY>` en todo salvo `/health`.

### `GET /health` → 200
```json
{ "status": "ok", "models": { "detector": "yunet", "recognizer": "sface", "antispoof": "minifasnet" } }
```

### `POST /analyze` (multipart, campo `image`: JPEG/PNG, máx 5 MB)
200:
```json
{
  "faces": 1,
  "embedding": [0.0123, "... 128 floats, normalizado L2 ..."],
  "det_score": 0.97,
  "spoof_score": 0.08,
  "box": { "x": 120, "y": 80, "w": 210, "h": 260 },
  "quality": { "blur": 143.2, "brightness": 121.5, "face_ratio": 0.31, "ok": true, "issues": [] }
}
```
- `spoof_score`: 0 = real, 1 = ataque (foto/pantalla). Rails rechaza si `>= FACE_SPOOF_THRESHOLD`.
- `quality.issues` posibles: `blurry`, `too_dark`, `too_bright`, `face_too_small`.

Errores: `401 unauthorized` · `413 image_too_large` · `415 unsupported_image` · `422 no_face` · `422 multiple_faces`.

Comparación: Rails calcula similitud coseno (los vectores vienen normalizados → producto punto). Coincide si `>= FACE_MATCH_THRESHOLD` (0.363 por defecto, SFace).

---

## 2. API móvil Rails `/api/v1`

Autenticación: `Authorization: Bearer <access_token>` (JWT HS256, 15 min, claims `sub` = employee_id, `did` = device_id, `exp`). Además header `X-Device-Id: <device_uuid>` en todas las rutas autenticadas; si no coincide con el dispositivo del token → `403 device_mismatch`.

Errores comunes: `401 unauthorized` · `401 token_expired` · `403 device_mismatch` · `403 employee_inactive` · `422 validation_failed` (con `details`) · `429 rate_limited`.

### `POST /api/v1/auth/login`
```json
{ "identifier": "EMP001 o correo", "password": "...", "device_uuid": "uuid-v4", "platform": "android|ios", "model": "Pixel 8" }
```
200:
```json
{ "access_token": "jwt", "refresh_token": "opaco", "expires_in": 900, "employee": { "...ver Employee..." } }
```
- Sin dispositivo activo → se vincula este. Con otro activo → `403 device_mismatch` (RRHH lo resetea en el panel).
- Credenciales malas → `401 invalid_credentials`.

### `POST /api/v1/auth/refresh`
`{ "refresh_token": "...", "device_uuid": "..." }` → 200 mismo formato que login (refresh rotativo: el anterior queda revocado). Inválido → `401 invalid_refresh_token`.

### `DELETE /api/v1/auth/logout`
`{ "refresh_token": "..." }` → 204.

### `GET /api/v1/me` → 200 `Employee`
```json
{
  "id": 1, "code": "EMP001", "first_name": "Ana", "last_name": "Pérez", "email": "ana@empresa.com",
  "face_status": "none|pending|approved|rejected",
  "consent_at": "2026-12-04T08:00:00-05:00",
  "site": { "id": 1, "name": "Matriz", "latitude": -2.170998, "longitude": -79.922359, "radius_m": 150, "timezone": "America/Guayaquil" },
  "last_attendance": { "...AttendanceRecord o null..." },
  "next_kind": "check_in|check_out"
}
```

### `POST /api/v1/consent`
`{ "accepted": true, "version": "2026-12" }` → 200 `Employee`.

### `POST /api/v1/face/enrollment` (multipart)
Campos `front`, `left`, `right` (JPEG). Requiere `consent_at`. Rails analiza cada foto en face-service; si alguna falla → `422 enrollment_failed` con `details: { "left": "no_face" }`. Si las 3 pasan: borra plantillas pendientes anteriores, crea 3 `face_templates` `pending`, `face_status = pending` → 201 `Employee`.
Si `face_status == approved` → `409 already_enrolled` (RRHH debe resetear).

### `POST /api/v1/attendance` (multipart)
| campo | tipo | notas |
|---|---|---|
| `photo` | JPEG | obligatorio |
| `kind` | `check_in`/`check_out` | |
| `client_uuid` | uuid-v4 | idempotencia |
| `captured_at` | ISO-8601 | hora del dispositivo |
| `latitude`, `longitude`, `accuracy_m` | número | |
| `mocked_location` | `true`/`false` | |
| `liveness` | JSON string | `{ "passed": true, "steps": ["blink","turn_left"], "duration_ms": 3400 }` |
| `offline` | `true`/`false` | `true` si salió de la cola offline |

- Si `client_uuid` ya existe para el empleado → 200 con el registro existente (no duplica).
- Requiere `face_status == approved` → si no `409 face_not_enrolled`.
- `offline=false`: verifica en línea → 201 con estado final. Si face-service no responde → 201 `pending` y se encola job.
- `offline=true`: guarda `pending`, encola `VerifyAttendanceJob` → 201 `pending`.

201/200 `AttendanceRecord`:
```json
{
  "id": 10, "client_uuid": "...", "kind": "check_in",
  "status": "pending|verified|rejected|flagged",
  "rejection_reason": null,
  "captured_at": "...", "received_at": "...",
  "within_geofence": true, "distance_m": 23.4,
  "match_score": 0.61, "spoof_score": 0.05, "offline": false
}
```

Orden de verificación (`AttendanceVerifier`) y `rejection_reason`:
1. `mocked_location == true` → `rejected` / `mocked_location`
2. `liveness.passed != true` → `rejected` / `liveness_failed`
3. fuera de geocerca (`distance_m > radius_m + min(accuracy_m, 100)`) → `rejected` / `outside_geofence`
4. face-service `no_face`/`multiple_faces` → `rejected` / igual código
5. `spoof_score >= FACE_SPOOF_THRESHOLD` → `rejected` / `spoof_detected`
6. `match_score < FACE_MATCH_THRESHOLD` → `rejected` / `face_mismatch`
7. Todo OK pero sospechoso → `flagged`: `clock_drift` (online y |captured_at − received_at| > 5 min), `offline_too_old` (offline y captured_at hace > `OFFLINE_MAX_HOURS`), `accuracy_low` (accuracy_m > 100)
8. Si no → `verified`.

RRHH puede pasar `flagged`/`rejected` a `verified` manualmente en el panel (guarda `reviewed_by`, `reviewed_at`).

### `GET /api/v1/attendance?from=2026-12-01&to=2026-12-31`
200 `{ "records": [AttendanceRecord, ...] }` ordenado desc, máx 200.

---

## 3. Panel `/admin` (Rails ERB, sesión)
Login `AdminUser`. Secciones: Dashboard, Empleados (CRUD, reset contraseña, reset dispositivo, reset rostro), Enrolamientos (aprobar/rechazar con fotos), Sedes, Marcaciones (filtros, foto, mapa, aprobar manual, export CSV/XLSX).
