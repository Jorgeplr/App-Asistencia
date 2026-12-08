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

**Método de marcación** (`ATTENDANCE_METHOD` en el servidor, lo informa `Employee.attendance_method`):
- `fingerprint` (por defecto): el empleado confirma con la huella/biometría fuerte de su celular vinculado (`expo-local-authentication`, sin alternativa de PIN). La huella nunca sale del teléfono: el servidor solo recibe `biometric.passed`. No hay consentimiento facial, enrolamiento ni face-service.
- `face`: reconocimiento facial en servidor (face-service), con consentimiento, enrolamiento y aprobación de RRHH.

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
  "attendance_method": "fingerprint|face",
  "face_status": "none|pending|approved|rejected",
  "consent_at": "2026-12-04T08:00:00-05:00",
  "site": { "id": 1, "name": "Matriz", "latitude": -2.170998, "longitude": -79.922359, "radius_m": 150, "shape": "circle", "polygon": null, "timezone": "America/Guayaquil" },
  "last_attendance": { "...AttendanceRecord o null..." },
  "next_kind": "check_in|lunch_out|lunch_in|check_out",
  "schedule": {
    "name": "Oficina", "tolerance_min": 5,
    "today": { "start": "08:00", "end": "17:00", "lunch_start": "13:00", "lunch_end": "14:00" }
  },
  "lunch_done_today": false,
  "today_off": null
}
```

Horario (`schedule`):

- `schedule` es el horario vigente hoy según el historial del empleado; `null` si no tiene: solo marca `check_in`/`check_out` y no hay puntualidad.
- `schedule.today` es `null` si hoy es día libre o feriado; `lunch_start`/`lunch_end` son `null` si hoy no hay almuerzo. Horas `HH:MM` en la zona de la sede.
- `today_off` explica por qué hoy no se trabaja: `null`, `{ "reason": "holiday", "label": "Feriado: Navidad" }` o `{ "reason": "absence", "label": "Vacaciones" }` (ausencia registrada por RRHH). Es informativo: no bloquea marcar.
- `next_kind` sigue el orden del día con las marcas no rechazadas de hoy: ninguna → `check_in`; `check_in` → `lunch_out` si hoy hay almuerzo y `lunch_done_today` es `false`, si no `check_out`; `lunch_out` → `lunch_in`; `lunch_in` → `check_out`; `check_out` → `check_in`. La app aplica la misma regla a su cola offline.

`site.shape` es `circle` o `polygon`:

- **`polygon`:** `site.polygon` trae los vértices como `[[lat, lng], …]`, entre 3 y 50, sin repetir el primero. Además, `latitude`/`longitude` son el centroide del área y `radius_m` es el círculo que la envuelve.
- **`circle`:** `site.polygon` es `null`.

Una app que no conozca `shape` puede usar el círculo como aviso aproximado; el servidor decide con el polígono.

### `PATCH /api/v1/me/password`
`{ "current_password": "...", "password": "..." }` → 200 mismo formato que login (tokens nuevos para este dispositivo). Revoca **todos** los refresh tokens anteriores del empleado (cierra otras sesiones).
- Contraseña actual incorrecta → `422 invalid_current_password`.
- `422 validation_failed` con `details.password`: `too_short` (< 8 caracteres) o `same_as_current`.

### `POST /api/v1/consent`
`{ "accepted": true, "version": "2026-12" }` → 200 `Employee`.

### `POST /api/v1/face/enrollment` (multipart)
Campos `front`, `left`, `right` (JPEG). Requiere `consent_at`. Rails analiza cada foto en face-service; si alguna falla → `422 enrollment_failed` con `details: { "left": "no_face" }`. Si las 3 pasan: borra plantillas pendientes anteriores, crea 3 `face_templates` `pending`, `face_status = pending` → 201 `Employee`.
Si `face_status == approved` → `409 already_enrolled` (RRHH debe resetear).

### `POST /api/v1/attendance` (multipart)
| campo | tipo | notas |
|---|---|---|
| `verification_method` | `fingerprint`/`face` | informativo: el servidor usa su `ATTENDANCE_METHOD` |
| `photo` | JPEG | obligatorio solo con `face` (con huella se ignora) |
| `kind` | `check_in`/`lunch_out`/`lunch_in`/`check_out` | entrada, salida a almuerzo, regreso de almuerzo, salida |
| `client_uuid` | uuid-v4 | idempotencia |
| `captured_at` | ISO-8601 | hora del dispositivo |
| `latitude`, `longitude`, `accuracy_m` | número | |
| `mocked_location` | `true`/`false` | |
| `liveness` | JSON string | solo `face`: `{ "passed": true, "steps": ["blink","turn_left"], "duration_ms": 3400 }` |
| `biometric` | JSON string | obligatorio con `fingerprint`: `{ "passed": true, "type": "fingerprint|face|iris", "security_level": "strong|weak" }`. `passed` debe ser booleano; se descartan otros campos |
| `offline` | `true`/`false` | `true` si salió de la cola offline |

- Si `client_uuid` ya existe para el empleado → 200 con el registro existente (no duplica).
- Con `face`: requiere `face_status == approved` → si no `409 face_not_enrolled`.
- Con `fingerprint`: sin `biometric` → `422 validation_failed` `{ biometric: "missing" }`. Se verifica al instante (también las offline) → 201 con estado final.
- Con `face`, `offline=false`: verifica en línea → 201 con estado final. Si face-service no responde → 201 `pending` y se encola job.
- Con `face`, `offline=true`: guarda `pending`, encola `VerifyAttendanceJob` → 201 `pending`.

201/200 `AttendanceRecord`:
```json
{
  "id": 10, "client_uuid": "...", "kind": "check_in", "verification_method": "fingerprint|face|manual",
  "status": "pending|verified|rejected|flagged",
  "rejection_reason": null,
  "captured_at": "...", "received_at": "...",
  "within_geofence": true, "distance_m": 23.4,
  "match_score": 0.61, "spoof_score": 0.05, "offline": false,
  "punctuality": "on_time|late|early_leave|lunch_exceeded|unscheduled",
  "punctuality_min": 12,
  "scheduled_at": "2026-12-07T08:00:00-05:00"
}
```

Puntualidad: se calcula al recibir la marcación contra el horario vigente del empleado en esa fecha (zona de la sede) y no cambia después aunque se edite el horario. No afecta `status`. `null` en los tres campos si el empleado no tenía horario. Un feriado cuenta como día libre.

`verification_method: "manual"`: la registró RRHH desde el panel (marca olvidada o falla del teléfono); llega `verified`, sin ubicación ni foto. Al crear o borrar una manual, el servidor recalcula la puntualidad de las marcas posteriores del mismo día.

| `kind` | `scheduled_at` | `punctuality` |
|---|---|---|
| `check_in` | entrada | `late` con los minutos completos si pasan `tolerance_min`; si no `on_time` |
| `lunch_out` | inicio del almuerzo | `on_time` (`unscheduled` si ese día no hay almuerzo) |
| `lunch_in` | salida a almuerzo + duración permitida (o fin del almuerzo) | `lunch_exceeded` con los minutos de más si pasan `tolerance_min` |
| `check_out` | salida | `early_leave` con los minutos que faltaban |
| cualquiera en día libre o feriado | `null` | `unscheduled` |

Orden de verificación (`AttendanceVerifier`) y `rejection_reason`. Cada marcación guarda su `verification_method`, así las offline creadas antes de cambiar `ATTENDANCE_METHOD` se verifican con el suyo.

Con huella (`fingerprint`, sin llamadas externas):
1. `mocked_location == true` → `rejected` / `mocked_location`
2. `biometric.passed != true` → `rejected` / `biometric_failed`
3. fuera de geocerca → `rejected` / `outside_geofence`
4. `flagged` por las mismas reglas que el punto 7 de rostro; si no → `verified`.

Con rostro (`face`):
1. `mocked_location == true` → `rejected` / `mocked_location`
2. `liveness.passed != true` → `rejected` / `liveness_failed`
3. fuera de geocerca (círculo: `distance_m > radius_m + min(accuracy_m, 100)`; polígono: punto fuera del polígono y a más de `min(accuracy_m, 100)` m de su borde) → `rejected` / `outside_geofence`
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
Login `AdminUser`. Secciones: Dashboard, Empleados (CRUD, reset contraseña, reset dispositivo, reset rostro, historial de horarios con "vigente desde"), Enrolamientos (aprobar/rechazar con fotos), Sedes, Marcaciones (filtros, foto, mapa, aprobar manual, marcación manual con motivo, export CSV/XLSX), Horarios y Feriados (nacionales o por sede), Ausencias (vacaciones y permisos con documento), Horas (reporte con faltas, justificadas y feriados; CSV/XLSX).
