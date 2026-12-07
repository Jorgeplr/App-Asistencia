# api — Backend Rails 8 (API móvil + panel RRHH)

API JSON para la app móvil de asistencia y panel de administración ERB en `/admin`.
El reconocimiento facial se hace en el servidor llamando al microservicio interno `face-service`.

**Contrato (fuente de verdad):** [`docs/api/CONTRATO-API.md`](../../docs/api/CONTRATO-API.md) — formatos, códigos de error y orden de verificación.

Stack: Ruby 3.3.6 · Rails 8.0 · PostgreSQL 16 · Puma · Solid Queue · ActiveStorage (disco local) · JWT · Faraday · rack-attack · Pagy · caxlsx.

> Todo se ejecuta en Docker; no hace falta Ruby instalado en el equipo.

## Endpoints `/api/v1`

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/auth/login` | — | `identifier` (código o correo), `password`, `device_uuid`, `platform`, `model`. Vincula el teléfono si no hay uno activo. |
| POST | `/auth/refresh` | — | `refresh_token`, `device_uuid`. Refresh rotativo. |
| DELETE | `/auth/logout` | — | `refresh_token` → 204. |
| GET | `/me` | Bearer + `X-Device-Id` | Empleado, sede, última marcación y `next_kind`. |
| POST | `/consent` | Bearer + `X-Device-Id` | `accepted`, `version`. |
| POST | `/face/enrollment` | Bearer + `X-Device-Id` | Multipart `front`, `left`, `right`. |
| POST | `/attendance` | Bearer + `X-Device-Id` | Multipart: `photo`, `kind`, `client_uuid`, `captured_at`, ubicación, `liveness`, `offline`. |
| GET | `/attendance?from=&to=` | Bearer + `X-Device-Id` | Historial (máx. 200, desc). |
| GET | `/up` | — | Healthcheck (verifica la base). |

Límites (rack-attack): login 10/min por IP y por identificador; marcaciones 20/min por empleado → `429 rate_limited`.

## Panel `/admin`

Dashboard, Marcaciones (filtros, foto, mapa, aprobación manual, export CSV/XLSX), Empleados (CRUD, reset de
contraseña, dispositivo y rostro), Enrolamientos (aprobar/rechazar con las 3 fotos) y Sedes.

Credenciales: el admin se crea con `ADMIN_EMAIL` / `ADMIN_PASSWORD` del `.env` de la raíz
(al crear la base y en cada arranque si aún no existe; nunca cambia una contraseña existente).

Las fotos de rostros **no** se exponen por las rutas públicas de ActiveStorage (`draw_routes = false`);
sólo se sirven desde `/admin/photos/...` con sesión de administrador.

Datos de ejemplo (`db/seeds.rb`, se cargan al crear la base): sede **Matriz** (-2.170998, -79.922359, 150 m,
America/Guayaquil) y empleados `EMP001` ana@empresa.com y `EMP002` luis@empresa.com, contraseña `Empleado123!`.

## Ejecutar

Desde la raíz del repo (con `.env` creado a partir de `.env.example`):

```bash
docker compose up -d --build postgres api        # API en http://localhost:3000 (y http://<IP-LAN>:3000)
docker compose logs -f api
docker compose exec api ./bin/rails console      # consola Rails (producción)
docker compose stop api
```

Si `face-service` aún no existe se puede levantar sólo la API con `docker compose up -d --no-deps api`
(las marcaciones en línea quedan `pending` y se reintentan con el job).

El contenedor ejecuta `bin/rails db:prepare` (crea/migra y, si la base es nueva, carga los seeds)
y `bin/rails admin:ensure` antes de iniciar Puma.

## Tests

```bash
docker compose --profile test run --rm api-test
```

Construye la etapa `test` del `Dockerfile` (con gemas de desarrollo/test), monta `./api` en `/rails`
y ejecuta `bin/rails db:prepare && bin/rails test` contra la base `${DATABASE_NAME}_test` del servicio `postgres`.
`face-service` se simula con WebMock. Para un archivo concreto:

```bash
docker compose --profile test run --rm api-test bash -c "bin/rails test test/services/attendance_verifier_test.rb"
```

## Jobs

`VerifyAttendanceJob` verifica marcaciones offline y las que llegaron cuando `face-service` no respondía
(reintentos con backoff polinomial, ~4 h). En producción usa **Solid Queue sobre la misma base Postgres**
(tablas `solid_queue_*` en la migración `CreateSolidQueueTables`) y el supervisor corre dentro de Puma
(`SOLID_QUEUE_IN_PUMA=true`, ya configurado en `docker-compose.yml`). En desarrollo se usa `:async` y en tests `:test`.

## Variables de entorno

| Variable | Uso |
|---|---|
| `DATABASE_HOST/PORT/NAME/USER/PASSWORD` | Postgres |
| `SECRET_KEY_BASE` | Sesiones del panel |
| `JWT_SECRET` | Firma de los access tokens (HS256, 15 min) |
| `FACE_SERVICE_URL`, `INTERNAL_API_KEY` | Llamadas a `face-service` (`X-Internal-Key`, timeout 5 s) |
| `FACE_MATCH_THRESHOLD` (0.363), `FACE_SPOOF_THRESHOLD` (0.5), `OFFLINE_MAX_HOURS` (12) | Umbrales |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin inicial |
| `ASSUME_SSL`, `FORCE_SSL` | `false` en la LAN (HTTP plano); `true` detrás de un proxy TLS |
| `ALLOWED_HOSTS` | Opcional, lista separada por comas. Vacío = acepta cualquier host/IP de la LAN |
| `SOLID_QUEUE_IN_PUMA` | `true` para correr los jobs dentro de Puma |

## Decisiones respecto al contrato

- Enrolamiento sin consentimiento → `409 consent_required`. Si `face-service` no responde → `503 face_service_unavailable`.
- En el enrolamiento, además de `no_face`/`multiple_faces`, una foto falla con `spoof_detected` o con el primer
  problema de calidad (`blurry`, `too_dark`, `too_bright`, `face_too_small`) cuando `quality.ok == false`.
- Dispositivo revocado por RRHH → el access token responde `401 unauthorized` (la app debe volver a iniciar sesión
  y así vincula el teléfono nuevo); `X-Device-Id` distinto al del token → `403 device_mismatch`.
- Reusar un refresh token ya rotado revoca todos los refresh activos de ese dispositivo.
- `flagged` guarda un solo motivo en `rejection_reason` (el primero en el orden `clock_drift`, `offline_too_old`, `accuracy_low`).
- `413`/`415` de `face-service` en una marcación → `rejected` con `image_too_large` / `unsupported_image`.
- Sin latitud/longitud la marcación se rechaza como `outside_geofence`.
